export type VaultTab = 'logins' | 'credit' | 'debit' | 'notes';

export type CardType = 'credit' | 'debit';

export type CardNetwork =
  | 'Visa'
  | 'Mastercard'
  | 'RuPay'
  | 'American Express'
  | 'Diners Club'
  | 'Discover'
  | 'Maestro'
  | 'Other';

export interface LoginEntry {
  id: string;
  kind: 'login';
  site: string;
  username: string;
  password: string;
  remark: string;
  /** Randomly picked dummy username stored with the entry (never derived from real username). */
  dummyUsername: string;
  /** Randomly picked dummy password stored with the entry (never derived from real password). */
  dummyPassword: string;
  createdAt: number;
  updatedAt: number;
}

export interface CardEntry {
  id: string;
  kind: 'card';
  cardType: CardType;
  holderName: string;
  bankName: string;
  cardNumber: string; // digits only
  expiry: string; // MM/YY
  cvv: string;
  cardPin: string;
  remark: string;
  network: CardNetwork;
  /** Randomly generated dummy values stored with the entry (encrypted too). */
  dummyNumber: string; // digits only
  dummyExpiry: string; // MM/YY
  dummyCvv: string;
  dummyPin: string;
  createdAt: number;
  updatedAt: number;
}

export interface NoteEntry {
  id: string;
  kind: 'note';
  name: string;
  content: string;
  /** Randomly picked mundane dummy note text stored encrypted with the entry. */
  dummyContent: string;
  createdAt: number;
  updatedAt: number;
}

export type VaultEntry = LoginEntry | CardEntry | NoteEntry;

export interface EncryptedBlob {
  iv: string; // base64 12-byte random IV
  ct: string; // base64 AES-256-GCM ciphertext + 16-byte tag
}

export interface EncryptedRecord {
  id: string;
  iv: string;
  ct: string;
}

export type BiometricMode = 'prf' | 'gate';

export interface BiometricConfig {
  enabled: boolean;
  credentialId: string; // base64url / base64
  mode: BiometricMode;
  prfSalt?: string; // base64 32-byte salt when mode === 'prf'
  wrappedDekByPrf?: EncryptedBlob; // AES-256-GCM wrapped raw DEK when mode === 'prf'
  enrolledAt: number;
}

export interface VaultMeta {
  id: 'primary';
  version: 1;
  salt: string; // base64 16-byte random salt for PBKDF2
  iterations: number; // >= 600,000
  wrappedDekByPin: EncryptedBlob; // raw 32-byte DEK encrypted by PIN KEK
  verifyBlob: EncryptedBlob; // verification payload encrypted by DEK
  failedAttempts: number;
  lockoutUntil: number; // epoch ms
  biometric: BiometricConfig | null;
  lastBackupAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface BackupFileV1 {
  format: 'vault-backup';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface BackupPayload {
  exportedAt: string;
  appVersion: 1;
  entries: VaultEntry[];
}
