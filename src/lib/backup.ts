import type { BackupFileV1, BackupPayload, VaultEntry } from '../types/vault';
import {
  PBKDF2_ITERATIONS,
  decryptJson,
  deriveKeyFromPin,
  encryptJson,
  generateSalt,
} from './crypto';
import { detectCardNetwork, stripCardDigits } from './cards';
import {
  generateDummyCardData,
  generateDummyNoteContent,
  generateDummyPassword,
  generateDummyUsername,
} from './disguise';

/**
 * ============================================================================
 * VAULT ENCRYPTED BACKUP FORMAT SPECIFICATION (v1) — Cross-platform Web/Android
 * ============================================================================
 * File extension: .vault (UTF-8 JSON container — ZERO plaintext user data)
 * Filename convention: vault-backup-YYYY-MM-DD.vault
 *
 * Outer JSON structure (BackupFileV1):
 * {
 *   "format": "vault-backup",
 *   "version": 1,
 *   "kdf": "PBKDF2-SHA256",
 *   "iterations": 600000,
 *   "cipher": "AES-256-GCM",
 *   "salt": "<Base64 16-byte random salt>",
 *   "iv": "<Base64 12-byte random IV>",
 *   "ciphertext": "<Base64 AES-256-GCM ciphertext with 16-byte auth tag appended>"
 * }
 *
 * Key derivation:
 *   key = PBKDF2-HMAC-SHA256(password = UTF8(MasterPIN), salt = Base64Decode(salt),
 *                            iterations = iterations, keyLength = 256 bits)
 *
 * Decrypted inner JSON payload (BackupPayload):
 * {
 *   "exportedAt": "2026-12-04T12:00:00.000Z",
 *   "appVersion": 1,
 *   "entries": [ LoginEntry | CardEntry, ... ]
 * }
 * ============================================================================
 */

export async function createEncryptedBackupFile(
  entries: VaultEntry[],
  masterPin: string
): Promise<{ filename: string; content: string; blob: Blob }> {
  const salt = generateSalt();
  const backupKey = await deriveKeyFromPin(masterPin, salt, PBKDF2_ITERATIONS);

  const payload: BackupPayload = {
    exportedAt: new Date().toISOString(),
    appVersion: 1,
    entries,
  };

  const encrypted = await encryptJson(backupKey, payload);

  const container: BackupFileV1 = {
    format: 'vault-backup',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt,
    iv: encrypted.iv,
    ciphertext: encrypted.ct,
  };

  const content = JSON.stringify(container, null, 2);
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const filename = `vault-backup-${yyyy}-${mm}-${dd}.vault`;
  const blob = new Blob([content], { type: 'application/octet-stream' });

  return { filename, content, blob };
}

/** Shares via iOS/Android native Share sheet when supported, else downloads directly. */
export async function saveOrShareBackupFile(
  filename: string,
  blob: Blob
): Promise<'shared' | 'downloaded'> {
  try {
    const file = new File([blob], filename, { type: 'application/octet-stream' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: 'Vault Encrypted Backup',
        files: [file],
      });
      return 'shared';
    }
  } catch (err) {
    // If user cancelled the share sheet, treat gracefully; if share unsupported, fall back to download
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Share cancelled.');
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
  return 'downloaded';
}

/** Parses and decrypts a .vault backup file using the backup's Master PIN. */
export async function decryptBackupFile(
  rawText: string,
  pin: string
): Promise<BackupPayload> {
  let parsed: BackupFileV1;
  try {
    parsed = JSON.parse(rawText) as BackupFileV1;
  } catch {
    throw new Error('Invalid .vault backup file.');
  }

  if (
    !parsed ||
    parsed.format !== 'vault-backup' ||
    parsed.version !== 1 ||
    !parsed.salt ||
    !parsed.iv ||
    !parsed.ciphertext
  ) {
    throw new Error('Unsupported or corrupted backup format.');
  }

  const iterations =
    typeof parsed.iterations === 'number' && parsed.iterations >= 100_000
      ? parsed.iterations
      : PBKDF2_ITERATIONS;

  const key = await deriveKeyFromPin(pin, parsed.salt, iterations);

  let payload: BackupPayload;
  try {
    payload = await decryptJson<BackupPayload>(key, {
      iv: parsed.iv,
      ct: parsed.ciphertext,
    });
  } catch {
    throw new Error('Incorrect PIN or corrupted backup file.');
  }

  if (!payload || !Array.isArray(payload.entries)) {
    throw new Error('Backup data could not be read.');
  }

  // Normalize entries so missing optional/dummy fields from future/Android exports remain safe
  const normalized: VaultEntry[] = payload.entries
    .filter((item): item is VaultEntry =>
      Boolean(item && item.id && (item.kind === 'login' || item.kind === 'card' || item.kind === 'note'))
    )
    .map((item) => {
      if (item.kind === 'login') {
        return {
          ...item,
          remark: item.remark ?? '',
          dummyUsername: item.dummyUsername || generateDummyUsername(item.username),
          dummyPassword: item.dummyPassword || generateDummyPassword(item.password),
          createdAt: item.createdAt || Date.now(),
          updatedAt: item.updatedAt || Date.now(),
        };
      }
      if (item.kind === 'note') {
        return {
          ...item,
          name: item.name ?? '',
          content: item.content ?? '',
          dummyContent: item.dummyContent || generateDummyNoteContent(item.content),
          createdAt: item.createdAt || Date.now(),
          updatedAt: item.updatedAt || Date.now(),
        };
      }
      const digits = stripCardDigits(item.cardNumber);
      const network = item.network || detectCardNetwork(digits);
      const dummy =
        item.dummyNumber && item.dummyExpiry && item.dummyCvv
          ? {
              dummyNumber: item.dummyNumber,
              dummyExpiry: item.dummyExpiry,
              dummyCvv: item.dummyCvv,
              dummyPin: item.dummyPin || '0000',
            }
          : generateDummyCardData(network, digits);
      return {
        ...item,
        cardNumber: digits,
        network,
        cardPin: item.cardPin ?? '',
        remark: item.remark ?? '',
        ...dummy,
        createdAt: item.createdAt || Date.now(),
        updatedAt: item.updatedAt || Date.now(),
      };
    });

  return {
    exportedAt: payload.exportedAt || new Date().toISOString(),
    appVersion: 1,
    entries: normalized,
  };
}

function entryFingerprint(entry: VaultEntry): string {
  if (entry.kind === 'login') {
    return `login:${entry.site.trim().toLowerCase()}|${entry.username.trim().toLowerCase()}|${entry.password}`;
  }
  if (entry.kind === 'note') {
    return `note:${entry.name.trim().toLowerCase()}|${entry.content}`;
  }
  return `card:${entry.cardType}|${stripCardDigits(entry.cardNumber)}|${entry.expiry.trim()}`;
}

/**
 * Merges imported entries into existing entries, skipping duplicates by ID or exact content fingerprint.
 */
export function mergeVaultEntries(
  existing: VaultEntry[],
  imported: VaultEntry[]
): { merged: VaultEntry[]; addedCount: number; skippedCount: number } {
  const seenIds = new Set(existing.map((e) => e.id));
  const seenFingerprints = new Set(existing.map(entryFingerprint));

  const merged = [...existing];
  let addedCount = 0;
  let skippedCount = 0;

  for (const item of imported) {
    const fp = entryFingerprint(item);
    if (seenIds.has(item.id) || seenFingerprints.has(fp)) {
      skippedCount++;
      continue;
    }
    seenIds.add(item.id);
    seenFingerprints.add(fp);
    merged.push(item);
    addedCount++;
  }

  merged.sort((a, b) => b.updatedAt - a.updatedAt);
  return { merged, addedCount, skippedCount };
}
