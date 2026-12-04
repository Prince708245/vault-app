import type { CardNetwork } from '../types/vault';
import { randomBytes } from './crypto';

const DUMMY_PASSWORDS = [
  '123456',
  'password1',
  'qwerty123',
  'admin@123',
  'welcome12',
  'abc12345',
  'pass@2025',
  'india@123',
  'hello1234',
  'user@9900',
  'qwerty@1',
  'test12345',
  'login2026',
  'myPass123',
  'default99',
  '00001111',
];

function randomInt(maxExclusive: number): number {
  const b = randomBytes(4);
  const val = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
  return val % maxExclusive;
}

/**
 * Picks a random fixed dummy password for a login entry.
 * NEVER derived from the real password. Ensures it doesn't accidentally equal the real password.
 */
export function generateDummyPassword(realPassword?: string): string {
  const candidates = DUMMY_PASSWORDS.filter((p) => p !== realPassword);
  return candidates[randomInt(candidates.length)] || 'qwerty123';
}

const NETWORK_DUMMY_PREFIXES: Record<CardNetwork, { prefix: string; length: number; cvvLen: number }> = {
  Visa: { prefix: '4000', length: 16, cvvLen: 3 },
  Mastercard: { prefix: '5100', length: 16, cvvLen: 3 },
  RuPay: { prefix: '6070', length: 16, cvvLen: 3 },
  'American Express': { prefix: '3700', length: 15, cvvLen: 4 },
  'Diners Club': { prefix: '3600', length: 14, cvvLen: 3 },
  Discover: { prefix: '6011', length: 16, cvvLen: 3 },
  Maestro: { prefix: '5018', length: 16, cvvLen: 3 },
  Other: { prefix: '9000', length: 16, cvvLen: 3 },
};

function randomDigits(count: number): string {
  let out = '';
  for (let i = 0; i < count; i++) {
    out += String(randomInt(10));
  }
  return out;
}

/**
 * Generates random fixed dummy card fields (number, expiry, CVV, PIN) that look authentic
 * for the card's network without ever deriving from or exposing real card digits.
 */
export function generateDummyCardData(
  network: CardNetwork,
  realCardNumber?: string
): {
  dummyNumber: string;
  dummyExpiry: string;
  dummyCvv: string;
  dummyPin: string;
} {
  const spec = NETWORK_DUMMY_PREFIXES[network] || NETWORK_DUMMY_PREFIXES.Other;
  let dummyNumber = spec.prefix + randomDigits(spec.length - spec.prefix.length);
  if (realCardNumber && dummyNumber === realCardNumber) {
    dummyNumber = spec.prefix + randomDigits(spec.length - spec.prefix.length);
  }

  const mm = String(randomInt(12) + 1).padStart(2, '0');
  const yy = String(27 + randomInt(6)); // 27..32
  const dummyExpiry = `${mm}/${yy}`;
  const dummyCvv = randomDigits(spec.cvvLen);
  const dummyPin = randomDigits(4);

  return { dummyNumber, dummyExpiry, dummyCvv, dummyPin };
}

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #0EA5E9 0%, #2563EB 100%)',
  'linear-gradient(135deg, #10B981 0%, #0F766E 100%)',
  'linear-gradient(135deg, #F59E0B 0%, #EA580C 100%)',
  'linear-gradient(135deg, #EC4899 0%, #9333EA 100%)',
  'linear-gradient(135deg, #6366F1 0%, #1D4ED8 100%)',
  'linear-gradient(135deg, #14B8A6 0%, #047857 100%)',
  'linear-gradient(135deg, #F43F5E 0%, #BE123C 100%)',
  'linear-gradient(135deg, #8B5CF6 0%, #4338CA 100%)',
];

/** Deterministic soft gradient for a site's circular avatar based on site name hash. */
export function getAvatarGradient(siteName: string): string {
  let hash = 0;
  const clean = siteName.trim().toLowerCase();
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % AVATAR_GRADIENTS.length;
  return AVATAR_GRADIENTS[idx];
}
