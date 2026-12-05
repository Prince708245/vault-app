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

const DUMMY_EMAILS = [
  'alex.morgan84@mail.com',
  'sam.carter29@inbox.org',
  'jordan.lee19@outlook.net',
  'chris.patel63@mail.io',
  'taylor.reed52@postbox.org',
  'devon.shah71@webmail.net',
  'robin.das44@mailhub.com',
  'casey.nair90@fastmail.org',
  'morgan.roy35@cloudmail.net',
  'riley.khan18@mymail.io',
];

const DUMMY_HANDLES = [
  'alex_m84',
  'sam.carter29',
  'jordan_k42',
  'chris.dev91',
  'taylor_r55',
  'devon_07',
  'robin.user14',
  'casey_id68',
  'morgan_902',
  'riley.acc33',
];

/**
 * Generates a random fixed dummy username/email/phone for a login entry.
 * NEVER derived from the real username. Matches the general look (email, phone, or handle).
 */
export function generateDummyUsername(realUsername?: string): string {
  const trimmed = (realUsername || '').trim();
  if (trimmed.includes('@')) {
    const candidates = DUMMY_EMAILS.filter((e) => e.toLowerCase() !== trimmed.toLowerCase());
    return candidates[randomInt(candidates.length)] || 'alex.morgan84@mail.com';
  }
  if (/^\+?[\d\s\-()]{7,}$/.test(trimmed)) {
    const prefixes = ['98', '97', '96', '88', '79'];
    let phone = prefixes[randomInt(prefixes.length)] + randomDigits(8);
    if (phone === trimmed.replace(/\D/g, '')) {
      phone = '98' + randomDigits(8);
    }
    return phone;
  }
  const candidates = DUMMY_HANDLES.filter((h) => h.toLowerCase() !== trimmed.toLowerCase());
  return candidates[randomInt(candidates.length)] || 'alex_m84';
}

const DUMMY_NOTES = [
  'Grocery list:\n- Milk, eggs, whole wheat bread\n- Coffee beans & green tea\n- Olive oil, almonds',
  'Weekly checklist:\n- Renew gym membership\n- Service bike before weekend\n- Call internet provider',
  'Reading list:\n- Atomic Habits\n- Deep Work\n- The Psychology of Money',
  'Travel packing:\n- Charger & power bank\n- Earbuds, jacket, sunscreen\n- ID copy & boarding pass',
  'Meeting reminders:\n- Review monthly budget sheet\n- Follow up on invoice #402\n- Confirm Friday schedule',
  'Home maintenance:\n- Replace kitchen LED bulb\n- Order water filter cartridge\n- Check tire pressure',
  'Weekend plan:\n- Morning run at 7:00 AM\n- Pick up laundry by 4 PM\n- Dinner reservation at 8 PM',
  'Study notes:\n- Chapter 4 summary due Monday\n- Practice sample questions\n- Organize project folders',
];

/**
 * Picks random mundane dummy note text for a secret note entry.
 * NEVER derived from the real note content.
 */
export function generateDummyNoteContent(realContent?: string): string {
  const candidates = DUMMY_NOTES.filter((n) => n !== realContent);
  return candidates[randomInt(candidates.length)] || DUMMY_NOTES[0];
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
