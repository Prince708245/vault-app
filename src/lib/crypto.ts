import type { EncryptedBlob } from '../types/vault';

export const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const DEK_BYTES = 32;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function getCrypto(): Crypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser (HTTPS required).');
  }
  return globalThis.crypto;
}

export function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  getCrypto().getRandomValues(buf);
  return buf;
}

export function randomId(): string {
  const c = getCrypto();
  if (typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Copies into a clean ArrayBuffer (avoids SharedArrayBuffer typing issues with SubtleCrypto). */
export function toBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function generateSalt(): string {
  return toBase64(randomBytes(SALT_BYTES));
}

/**
 * Derive an AES-256-GCM key encryption key (KEK) from a Master PIN using
 * PBKDF2-SHA256 with at least 600,000 iterations.
 */
export async function deriveKeyFromPin(
  pin: string,
  saltBase64: string,
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const subtle = getCrypto().subtle;
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toBuffer(fromBase64(saltBase64)),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Derive an AES-256-GCM wrapping key from WebAuthn PRF 32-byte output using HKDF-SHA256.
 */
export async function deriveKeyFromPrfOutput(
  prfOutput: ArrayBuffer,
  saltBase64: string
): Promise<CryptoKey> {
  const subtle = getCrypto().subtle;
  const hkdfKey = await subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey']);

  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toBuffer(fromBase64(saltBase64)),
      info: encoder.encode('vault-webauthn-prf-dek-wrap-v1'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** Generate a fresh 256-bit Data Encryption Key (DEK) and its raw bytes (for immediate wrapping). */
export async function generateDataKey(): Promise<{ key: CryptoKey; raw: Uint8Array }> {
  const raw = randomBytes(DEK_BYTES);
  const key = await importDataKey(raw);
  return { key, raw };
}

export async function importDataKey(rawBytes: Uint8Array): Promise<CryptoKey> {
  const subtle = getCrypto().subtle;
  return subtle.importKey(
    'raw',
    toBuffer(rawBytes),
    { name: 'AES-GCM', length: 256 },
    true, // extractable only in memory when user re-wraps for biometrics PRF
    ['encrypt', 'decrypt']
  );
}

export async function exportDataKeyRaw(key: CryptoKey): Promise<Uint8Array> {
  const subtle = getCrypto().subtle;
  const raw = await subtle.exportKey('raw', key);
  return new Uint8Array(raw);
}

/** Encrypt arbitrary bytes with AES-256-GCM using a fresh random 12-byte IV. */
export async function encryptBytes(key: CryptoKey, plaintext: Uint8Array): Promise<EncryptedBlob> {
  const subtle = getCrypto().subtle;
  const iv = randomBytes(IV_BYTES);
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv: toBuffer(iv) },
    key,
    toBuffer(plaintext)
  );
  return {
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(ciphertext)),
  };
}

/** Decrypt AES-256-GCM bytes. Throws OperationError on wrong key or tampering. */
export async function decryptBytes(key: CryptoKey, blob: EncryptedBlob): Promise<Uint8Array> {
  const subtle = getCrypto().subtle;
  const iv = fromBase64(blob.iv);
  const ct = fromBase64(blob.ct);
  const plaintext = await subtle.decrypt(
    { name: 'AES-GCM', iv: toBuffer(iv) },
    key,
    toBuffer(ct)
  );
  return new Uint8Array(plaintext);
}

/** Encrypt any JSON-serializable value with AES-256-GCM and a fresh random IV. */
export async function encryptJson<T>(key: CryptoKey, data: T): Promise<EncryptedBlob> {
  const jsonBytes = encoder.encode(JSON.stringify(data));
  return encryptBytes(key, jsonBytes);
}

/** Decrypt JSON from an AES-256-GCM blob. */
export async function decryptJson<T>(key: CryptoKey, blob: EncryptedBlob): Promise<T> {
  const bytes = await decryptBytes(key, blob);
  return JSON.parse(decoder.decode(bytes)) as T;
}

/** Wrap raw 32-byte DEK using a KEK (derived from Master PIN or WebAuthn PRF). */
export async function wrapDataKey(kek: CryptoKey, rawDek: Uint8Array): Promise<EncryptedBlob> {
  return encryptBytes(kek, rawDek);
}

/** Unwrap DEK using a KEK. Throws on wrong PIN/PRF key. */
export async function unwrapDataKey(kek: CryptoKey, wrapped: EncryptedBlob): Promise<CryptoKey> {
  const raw = await decryptBytes(kek, wrapped);
  if (raw.byteLength !== DEK_BYTES) {
    throw new Error('Invalid decrypted key length');
  }
  const key = await importDataKey(raw);
  // Zero out temporary buffer
  raw.fill(0);
  return key;
}

export interface VerifyPayload {
  v: 1;
  check: 'VAULT_VERIFIED';
  createdAt: number;
}

export async function createVerificationBlob(dek: CryptoKey): Promise<EncryptedBlob> {
  const payload: VerifyPayload = {
    v: 1,
    check: 'VAULT_VERIFIED',
    createdAt: Date.now(),
  };
  return encryptJson(dek, payload);
}

export async function verifyDataKey(dek: CryptoKey, verifyBlob: EncryptedBlob): Promise<boolean> {
  try {
    const payload = await decryptJson<VerifyPayload>(dek, verifyBlob);
    return payload?.v === 1 && payload?.check === 'VAULT_VERIFIED';
  } catch {
    return false;
  }
}

/**
 * Progressive delay after 5 failed PIN attempts (never wipes data).
 * Returns delay in milliseconds for the given failed attempt count.
 */
export function getLockoutDelayMs(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  const step = failedAttempts - 5; // 0 -> 15s, 1 -> 30s, 2 -> 60s, 3 -> 120s, 4+ -> 300s
  const seconds = Math.min(300, 15 * Math.pow(2, step));
  return seconds * 1000;
}
