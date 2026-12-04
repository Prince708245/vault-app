import type { CardNetwork } from '../types/vault';

export const NETWORK_ORDER: CardNetwork[] = [
  'Visa',
  'Mastercard',
  'RuPay',
  'American Express',
  'Diners Club',
  'Discover',
  'Maestro',
  'Other',
];

export interface NetworkStyle {
  network: CardNetwork;
  shortLabel: string;
  dotColor: string;
  gradient: string;
  edgeGlow: string;
  cvvLength: number;
}

export const NETWORK_STYLES: Record<CardNetwork, NetworkStyle> = {
  Visa: {
    network: 'Visa',
    shortLabel: 'VISA',
    dotColor: '#4F8BFF',
    gradient: 'linear-gradient(135deg, #0C1E5B 0%, #1C3FA8 52%, #0B153A 100%)',
    edgeGlow: 'rgba(96, 165, 250, 0.35)',
    cvvLength: 3,
  },
  Mastercard: {
    network: 'Mastercard',
    shortLabel: 'MASTERCARD',
    dotColor: '#FF6B2C',
    gradient: 'linear-gradient(135deg, #17171B 0%, #3E1808 54%, #B53D10 100%)',
    edgeGlow: 'rgba(251, 146, 60, 0.35)',
    cvvLength: 3,
  },
  RuPay: {
    network: 'RuPay',
    shortLabel: 'RuPay',
    dotColor: '#3DFFB5',
    gradient: 'linear-gradient(135deg, #063D30 0%, #0D6B68 54%, #042829 100%)',
    edgeGlow: 'rgba(61, 255, 181, 0.35)',
    cvvLength: 3,
  },
  'American Express': {
    network: 'American Express',
    shortLabel: 'AMEX',
    dotColor: '#CBD5E1',
    gradient: 'linear-gradient(135deg, #273242 0%, #5B6B80 50%, #1C2533 100%)',
    edgeGlow: 'rgba(203, 213, 225, 0.4)',
    cvvLength: 4,
  },
  'Diners Club': {
    network: 'Diners Club',
    shortLabel: 'DINERS',
    dotColor: '#7DD3FC',
    gradient: 'linear-gradient(135deg, #0D1729 0%, #1E3A5F 52%, #0A1525 100%)',
    edgeGlow: 'rgba(125, 211, 252, 0.35)',
    cvvLength: 3,
  },
  Discover: {
    network: 'Discover',
    shortLabel: 'DISCOVER',
    dotColor: '#F59E0B',
    gradient: 'linear-gradient(135deg, #1C1917 0%, #6D3B09 55%, #231810 100%)',
    edgeGlow: 'rgba(245, 158, 11, 0.35)',
    cvvLength: 3,
  },
  Maestro: {
    network: 'Maestro',
    shortLabel: 'MAESTRO',
    dotColor: '#F43F5E',
    gradient: 'linear-gradient(135deg, #172554 0%, #4C1D5F 52%, #7F1D1D 100%)',
    edgeGlow: 'rgba(244, 63, 94, 0.35)',
    cvvLength: 3,
  },
  Other: {
    network: 'Other',
    shortLabel: 'CARD',
    dotColor: '#94A3B8',
    gradient: 'linear-gradient(135deg, #15171C 0%, #272B35 52%, #0D0F13 100%)',
    edgeGlow: 'rgba(148, 163, 184, 0.25)',
    cvvLength: 3,
  },
};

export function stripCardDigits(input: string): string {
  return input.replace(/\D/g, '').slice(0, 19);
}

/**
 * Auto-detect card network from BIN ranges:
 * - Visa: 4
 * - Mastercard: 51-55, 2221-2720
 * - RuPay: 60, 65 (RuPay ranges), 81, 82, 508, 353, 356
 * - American Express: 34, 37
 * - Diners Club: 36, 38, 300-305
 * - Discover: 6011, 644-649, 65 (where not RuPay, e.g. 650-651)
 * - Maestro: 50 (non-508), 56-69 (remaining ranges)
 * - Other: unknown
 */
export function detectCardNetwork(rawNumber: string): CardNetwork {
  const digits = stripCardDigits(rawNumber);
  if (!digits) return 'Other';

  const d1 = digits.slice(0, 1);
  const d2 = digits.length >= 2 ? Number(digits.slice(0, 2)) : -1;
  const d3 = digits.length >= 3 ? Number(digits.slice(0, 3)) : -1;
  const d4 = digits.length >= 4 ? Number(digits.slice(0, 4)) : -1;

  // 1. Visa
  if (d1 === '4') return 'Visa';

  // 2. American Express (34, 37)
  if (d2 === 34 || d2 === 37) return 'American Express';

  // 3. Diners Club (36, 38, 300-305)
  if (d2 === 36 || d2 === 38 || (d3 >= 300 && d3 <= 305)) {
    return 'Diners Club';
  }

  // 4. RuPay JCB/Global co-badged prefixes (353, 356)
  if (d3 === 353 || d3 === 356) return 'RuPay';

  // 5. Mastercard (51-55, 2221-2720)
  if ((d2 >= 51 && d2 <= 55) || (d4 >= 2221 && d4 <= 2720)) {
    return 'Mastercard';
  }

  // 6. Discover specific BINs before general 60/65 RuPay ranges
  if (d4 === 6011 || (d3 >= 644 && d3 <= 649)) {
    return 'Discover';
  }
  // Discover 65 where not RuPay (Indian RuPay 65 BINs are 6521-6531; 650-651 are Discover)
  if (d3 === 650 || d3 === 651) {
    return 'Discover';
  }

  // 7. RuPay (508, 60, 65, 81, 82)
  if (d3 === 508 || d2 === 60 || d2 === 65 || d2 === 81 || d2 === 82) {
    return 'RuPay';
  }

  // 8. Maestro (50, 56-69 where not already matched above)
  if (d2 === 50 || (d2 >= 56 && d2 <= 69)) {
    return 'Maestro';
  }

  return 'Other';
}

/** Formats card digits into visual groups: Amex 4-6-5, Diners 4-6-4 (if <=14), others 4-4-4-4(-3). */
export function formatCardNumber(rawNumber: string, networkOverride?: CardNetwork): string {
  const digits = stripCardDigits(rawNumber);
  if (!digits) return '';
  const network = networkOverride ?? detectCardNetwork(digits);

  if (network === 'American Express') {
    const p1 = digits.slice(0, 4);
    const p2 = digits.slice(4, 10);
    const p3 = digits.slice(10, 15);
    return [p1, p2, p3].filter(Boolean).join(' ');
  }

  if (network === 'Diners Club' && digits.length <= 14) {
    const p1 = digits.slice(0, 4);
    const p2 = digits.slice(4, 10);
    const p3 = digits.slice(10, 14);
    return [p1, p2, p3].filter(Boolean).join(' ');
  }

  const groups: string[] = [];
  for (let i = 0; i < digits.length; i += 4) {
    groups.push(digits.slice(i, i + 4));
  }
  return groups.join(' ');
}

/** Standard Luhn (mod 10) checksum validation. Returns true if valid. */
export function isValidLuhn(rawNumber: string): boolean {
  const digits = stripCardDigits(rawNumber);
  if (digits.length < 12) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

/** Formats expiry input cleanly as MM/YY. */
export function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}
