import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  FileText,
  KeyRound,
  Lock,
  Plus,
  Search,
  Settings,
  WalletCards,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  CardEntry,
  LoginEntry,
  NoteEntry,
  VaultEntry,
  VaultMeta,
  VaultTab,
} from './types/vault';
import {
  PBKDF2_ITERATIONS,
  createVerificationBlob,
  deriveKeyFromPin,
  generateDataKey,
  generateSalt,
  getLockoutDelayMs,
  unwrapDataKey,
  verifyDataKey,
  wrapDataKey,
} from './lib/crypto';
import {
  deleteEncryptedEntry,
  getVaultMeta,
  loadDecryptedEntries,
  replaceAllEncryptedEntries,
  saveEncryptedEntry,
  saveVaultMeta,
} from './lib/db';
import {
  authenticateWithBiometrics,
  enrollBiometrics,
  rewrapBiometricsForNewDek,
} from './lib/webauthn';
import { NETWORK_ORDER, NETWORK_STYLES } from './lib/cards';
import { mergeVaultEntries } from './lib/backup';
import { cancelPendingClipboardClear, copySecretToClipboard } from './lib/clipboard';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { LockScreen } from './components/LockScreen';
import { LoginRow } from './components/LoginRow';
import { CardVisual } from './components/CardVisual';
import { NoteCard } from './components/NoteCard';
import { AddEditLoginSheet } from './components/AddEditLoginSheet';
import { AddEditCardSheet } from './components/AddEditCardSheet';
import { AddEditNoteSheet } from './components/AddEditNoteSheet';
import { SettingsSheet } from './components/SettingsSheet';
import { PrivacyCurtain } from './components/PrivacyCurtain';
import { EmptyShieldLineArt } from './components/VaultIcons';

const TAB_ITEMS: Array<{
  id: VaultTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'logins', label: 'Logins', icon: KeyRound },
  { id: 'credit', label: 'Credit', icon: CreditCard },
  { id: 'debit', label: 'Debit', icon: WalletCards },
  { id: 'notes', label: 'Notes', icon: FileText },
];

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [meta, setMeta] = useState<VaultMeta | null>(null);

  const dekRef = useRef<CryptoKey | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [unlockingAnim, setUnlockingAnim] = useState(false);

  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [activeTab, setActiveTab] = useState<VaultTab>('logins');
  const [searchQuery, setSearchQuery] = useState('');

  const [lockBusy, setLockBusy] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockInfo, setLockInfo] = useState<string | null>(null);
  const [shakeNonce, setShakeNonce] = useState(0);

  const [loginSheetOpen, setLoginSheetOpen] = useState(false);
  const [editingLogin, setEditingLogin] = useState<LoginEntry | null>(null);
  const [cardSheetOpen, setCardSheetOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CardEntry | null>(null);
  const [noteSheetOpen, setNoteSheetOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteEntry | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const isOnline = useOnlineStatus();

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 1500);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const storedMeta = await getVaultMeta();
        if (active) {
          setMeta(storedMeta);
          setBooting(false);
        }
      } catch (err) {
        if (active) {
          setBootError(err instanceof Error ? err.message : 'Unable to initialize Vault.');
          setBooting(false);
        }
      }
    })();

    return () => {
      active = false;
      cancelPendingClipboardClear();
    };
  }, []);

  const finishUnlockWithKey = useCallback(async (dek: CryptoKey, currentMeta: VaultMeta) => {
    const valid = await verifyDataKey(dek, currentMeta.verifyBlob);
    if (!valid) {
      throw new Error('Encryption key verification failed.');
    }

    const decrypted = await loadDecryptedEntries(dek);
    dekRef.current = dek;
    setEntries(decrypted);

    if (currentMeta.failedAttempts > 0 || currentMeta.lockoutUntil > 0) {
      const resetMeta: VaultMeta = {
        ...currentMeta,
        failedAttempts: 0,
        lockoutUntil: 0,
        updatedAt: Date.now(),
      };
      await saveVaultMeta(resetMeta);
      setMeta(resetMeta);
    }

    setUnlockingAnim(true);
    window.setTimeout(() => {
      setUnlocked(true);
      setUnlockingAnim(false);
      setLockError(null);
      setLockInfo(null);
    }, 280);
  }, []);

  const handleSetupComplete = useCallback(async (pin: string) => {
    setLockBusy(true);
    setLockError(null);
    try {
      const salt = generateSalt();
      const pinKek = await deriveKeyFromPin(pin, salt, PBKDF2_ITERATIONS);
      const { key: dek, raw } = await generateDataKey();
      const wrappedDekByPin = await wrapDataKey(pinKek, raw);
      raw.fill(0);
      const verifyBlob = await createVerificationBlob(dek);

      const now = Date.now();
      const newMeta: VaultMeta = {
        id: 'primary',
        version: 1,
        salt,
        iterations: PBKDF2_ITERATIONS,
        wrappedDekByPin,
        verifyBlob,
        failedAttempts: 0,
        lockoutUntil: 0,
        biometric: null,
        lastBackupAt: null,
        createdAt: now,
        updatedAt: now,
      };

      await saveVaultMeta(newMeta);
      setMeta(newMeta);
      dekRef.current = dek;
      setEntries([]);

      setUnlockingAnim(true);
      window.setTimeout(() => {
        setUnlocked(true);
        setUnlockingAnim(false);
      }, 280);
    } catch (err) {
      setLockError(err instanceof Error ? err.message : 'Vault setup failed.');
    } finally {
      setLockBusy(false);
    }
  }, []);

  const handleUnlockWithPin = useCallback(
    async (pin: string) => {
      if (!meta) return;
      if (meta.lockoutUntil > Date.now()) return;

      setLockBusy(true);
      setLockError(null);
      try {
        const pinKek = await deriveKeyFromPin(pin, meta.salt, meta.iterations);
        const dek = await unwrapDataKey(pinKek, meta.wrappedDekByPin);
        await finishUnlockWithKey(dek, meta);
      } catch {
        const nextFailed = meta.failedAttempts + 1;
        const delayMs = getLockoutDelayMs(nextFailed);
        const nextMeta: VaultMeta = {
          ...meta,
          failedAttempts: nextFailed,
          lockoutUntil: delayMs > 0 ? Date.now() + delayMs : 0,
          updatedAt: Date.now(),
        };
        await saveVaultMeta(nextMeta);
        setMeta(nextMeta);
        setShakeNonce((n) => n + 1);
        setLockError(
          delayMs > 0
            ? `Incorrect PIN. Try again in ${Math.round(delayMs / 1000)}s.`
            : 'Incorrect PIN. Please try again.'
        );
      } finally {
        setLockBusy(false);
      }
    },
    [meta, finishUnlockWithKey]
  );

  const handleTriggerBiometrics = useCallback(async () => {
    if (!meta?.biometric?.enabled) return;
    if (meta.lockoutUntil > Date.now()) return;

    setLockBusy(true);
    setLockError(null);
    setLockInfo(null);
    try {
      const result = await authenticateWithBiometrics(meta.biometric);
      if (result.status === 'unlocked') {
        await finishUnlockWithKey(result.dek, meta);
      } else if (result.status === 'gate-passed') {
        setLockInfo('Biometrics verified. Enter your Master PIN to decrypt Vault.');
      } else {
        setLockError(result.message);
      }
    } catch {
      setLockError('Biometric unlock failed. Enter your Master PIN.');
    } finally {
      setLockBusy(false);
    }
  }, [meta, finishUnlockWithKey]);

  const handleLockNow = useCallback(() => {
    dekRef.current = null;
    setEntries([]);
    setUnlocked(false);
    setSearchQuery('');
    setLoginSheetOpen(false);
    setCardSheetOpen(false);
    setNoteSheetOpen(false);
    setSettingsOpen(false);
    setEditingLogin(null);
    setEditingCard(null);
    setEditingNote(null);
    setLockError(null);
    setLockInfo(null);
  }, []);

  const handleVerifyPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!meta) return false;
      try {
        const pinKek = await deriveKeyFromPin(pin, meta.salt, meta.iterations);
        const testDek = await unwrapDataKey(pinKek, meta.wrappedDekByPin);
        return await verifyDataKey(testDek, meta.verifyBlob);
      } catch {
        return false;
      }
    },
    [meta]
  );

  const handleSaveEntry = useCallback(
    async (entry: VaultEntry) => {
      const dek = dekRef.current;
      if (!dek) throw new Error('Vault is locked.');
      await saveEncryptedEntry(dek, entry);
      setEntries((prev) => {
        const filtered = prev.filter((e) => e.id !== entry.id);
        return [entry, ...filtered].sort((a, b) => b.updatedAt - a.updatedAt);
      });
      showToast(
        entry.kind === 'login'
          ? 'Login saved'
          : entry.kind === 'note'
          ? 'Note saved'
          : 'Card saved'
      );
    },
    [showToast]
  );

  const handleDeleteEntry = useCallback(
    async (id: string) => {
      await deleteEncryptedEntry(id);
      setEntries((prev) => prev.filter((e) => e.id !== id));
      showToast('Entry deleted');
    },
    [showToast]
  );

  const handleCopy = useCallback(
    async (value: string, label: string) => {
      const ok = await copySecretToClipboard(value);
      if (ok) {
        showToast(`${label} copied · Clears in 30s`);
      } else {
        showToast('Unable to copy to clipboard');
      }
    },
    [showToast]
  );

  const handleToggleBiometrics = useCallback(
    async (enable: boolean) => {
      if (!meta || !dekRef.current) return;
      if (!enable) {
        const updated: VaultMeta = {
          ...meta,
          biometric: null,
          updatedAt: Date.now(),
        };
        await saveVaultMeta(updated);
        setMeta(updated);
        showToast('Biometrics disabled');
        return;
      }

      const bioConfig = await enrollBiometrics(dekRef.current);
      const updated: VaultMeta = {
        ...meta,
        biometric: bioConfig,
        updatedAt: Date.now(),
      };
      await saveVaultMeta(updated);
      setMeta(updated);
      showToast(
        bioConfig.mode === 'prf'
          ? 'Biometrics enabled (Cryptographic PRF)'
          : 'Biometrics enabled (Gate mode · PIN required)'
      );
    },
    [meta, showToast]
  );

  const handleChangeMasterPin = useCallback(
    async (currentPin: string, newPin: string) => {
      if (!meta) throw new Error('Vault metadata missing.');
      const valid = await handleVerifyPin(currentPin);
      if (!valid) {
        throw new Error('Current Master PIN is incorrect.');
      }

      const newSalt = generateSalt();
      const newPinKek = await deriveKeyFromPin(newPin, newSalt, PBKDF2_ITERATIONS);
      const { key: newDek, raw } = await generateDataKey();
      const newWrappedDek = await wrapDataKey(newPinKek, raw);
      raw.fill(0);
      const newVerifyBlob = await createVerificationBlob(newDek);

      await replaceAllEncryptedEntries(newDek, entries);

      let updatedBio = meta.biometric;
      if (updatedBio?.enabled && updatedBio.mode === 'prf') {
        try {
          updatedBio = await rewrapBiometricsForNewDek(updatedBio, newDek);
        } catch {
          updatedBio = {
            enabled: true,
            credentialId: updatedBio.credentialId,
            mode: 'gate',
            enrolledAt: updatedBio.enrolledAt,
          };
        }
      }

      const nextMeta: VaultMeta = {
        ...meta,
        salt: newSalt,
        iterations: PBKDF2_ITERATIONS,
        wrappedDekByPin: newWrappedDek,
        verifyBlob: newVerifyBlob,
        biometric: updatedBio,
        failedAttempts: 0,
        lockoutUntil: 0,
        updatedAt: Date.now(),
      };

      await saveVaultMeta(nextMeta);
      dekRef.current = newDek;
      setMeta(nextMeta);
    },
    [meta, entries, handleVerifyPin]
  );

  const handleBackupCompleted = useCallback(async () => {
    if (!meta) return;
    const nextMeta: VaultMeta = {
      ...meta,
      lastBackupAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveVaultMeta(nextMeta);
    setMeta(nextMeta);
  }, [meta]);

  const handleImportEntries = useCallback(
    async (imported: VaultEntry[], mode: 'merge' | 'replace') => {
      const dek = dekRef.current;
      if (!dek) throw new Error('Vault is locked.');

      if (mode === 'replace') {
        await replaceAllEncryptedEntries(dek, imported);
        const sorted = [...imported].sort((a, b) => b.updatedAt - a.updatedAt);
        setEntries(sorted);
        return { addedCount: sorted.length, skippedCount: 0 };
      }

      const { merged, addedCount, skippedCount } = mergeVaultEntries(entries, imported);
      await replaceAllEncryptedEntries(dek, merged);
      setEntries(merged);
      return { addedCount, skippedCount };
    },
    [entries]
  );

  const query = searchQuery.trim().toLowerCase();

  const filteredLogins = useMemo(() => {
    const logins = entries.filter((e): e is LoginEntry => e.kind === 'login');
    if (!query) return logins;
    return logins.filter(
      (l) =>
        l.site.toLowerCase().includes(query) ||
        l.dummyUsername.toLowerCase().includes(query) ||
        l.remark.toLowerCase().includes(query)
    );
  }, [entries, query]);

  const filteredNotes = useMemo(() => {
    const notes = entries.filter((e): e is NoteEntry => e.kind === 'note');
    if (!query) return notes;
    return notes.filter((n) => n.name.toLowerCase().includes(query));
  }, [entries, query]);

  const groupedCards = useMemo(() => {
    const targetType = activeTab === 'credit' ? 'credit' : 'debit';
    const cards = entries.filter(
      (e): e is CardEntry => e.kind === 'card' && e.cardType === targetType
    );
    const filtered = !query
      ? cards
      : cards.filter(
          (c) =>
            c.bankName.toLowerCase().includes(query) ||
            c.holderName.toLowerCase().includes(query) ||
            c.network.toLowerCase().includes(query) ||
            c.remark.toLowerCase().includes(query)
        );

    return NETWORK_ORDER.map((network) => ({
      network,
      items: filtered.filter((c) => c.network === network),
    })).filter((group) => group.items.length > 0);
  }, [entries, activeTab, query]);

  const openAddForCurrentTab = () => {
    if (activeTab === 'logins') {
      setEditingLogin(null);
      setLoginSheetOpen(true);
    } else if (activeTab === 'notes') {
      setEditingNote(null);
      setNoteSheetOpen(true);
    } else {
      setEditingCard(null);
      setCardSheetOpen(true);
    }
  };

  const activeTabIndex = TAB_ITEMS.findIndex((t) => t.id === activeTab);
  const anySheetOpen = loginSheetOpen || cardSheetOpen || noteSheetOpen || settingsOpen;

  useEffect(() => {
    if (!anySheetOpen) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLoginSheetOpen(false);
        setEditingLogin(null);
        setCardSheetOpen(false);
        setEditingCard(null);
        setNoteSheetOpen(false);
        setEditingNote(null);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [anySheetOpen]);

  if (booting) {
    return (
      <div className="relative flex min-h-[100dvh] items-center justify-center bg-[#07080B]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#3DFFB5] border-t-transparent" />
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#07080B] px-6 text-center">
        <p className="text-base font-semibold text-[#FF4D6A]">{bootError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 min-h-[44px] rounded-xl bg-white/10 px-5 text-sm font-medium text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#07080B] text-white">
      <div className="vault-ambient fixed inset-0 z-0" aria-hidden="true" />
      <div className="vault-grain fixed inset-0 z-0" aria-hidden="true" />

      <PrivacyCurtain active={unlocked} />

      <div className="relative z-10 min-h-[100dvh]">
        {!unlocked ? (
          <LockScreen
            mode={meta ? 'unlock' : 'setup'}
            biometricConfig={meta?.biometric ?? null}
            lockoutUntil={meta?.lockoutUntil ?? 0}
            failedAttempts={meta?.failedAttempts ?? 0}
            busy={lockBusy}
            unlockingAnim={unlockingAnim}
            errorMsg={lockError}
            infoMsg={lockInfo}
            shakeNonce={shakeNonce}
            onSubmitPin={handleUnlockWithPin}
            onSetupComplete={handleSetupComplete}
            onTriggerBiometrics={handleTriggerBiometrics}
          />
        ) : (
          <div className="flex min-h-[100dvh] flex-col">
            {/* Translucent Blurred Top Bar — sticky to true document viewport */}
            <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#07080B]/85 backdrop-blur-xl pt-safe">
              <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="text-xl font-bold tracking-tight text-white">Vault</span>
                  {!isOnline && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3DFFB5]/80">
                      <WifiOff className="h-3.5 w-3.5" />
                      <span>Offline</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Settings"
                    className="flex h-11 w-11 items-center justify-center rounded-full text-white/75 transition hover:bg-white/[0.08] hover:text-white active:scale-90"
                  >
                    <Settings className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleLockNow}
                    aria-label="Lock now"
                    className="flex h-11 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3.5 text-xs font-semibold text-white transition hover:border-[#3DFFB5]/40 hover:text-[#3DFFB5] active:scale-95"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Lock</span>
                  </button>
                </div>
              </div>
            </header>

            {/* Main Content */}
            <main className="animate-home-enter mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-40 sm:px-6">
              {/* Search Bar + Desktop Add New Button */}
              <div className="flex items-center gap-3">
                <div className="relative flex flex-1 items-center">
                  <Search className="pointer-events-none absolute left-4 h-4 w-4 text-white/40" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      activeTab === 'logins'
                        ? 'Search logins...'
                        : activeTab === 'notes'
                        ? 'Search notes...'
                        : 'Search cards by bank, holder, or network...'
                    }
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className="h-12 w-full rounded-full border border-white/[0.08] bg-white/[0.04] pl-11 pr-10 text-base text-white placeholder-white/35 backdrop-blur-md outline-none transition focus:border-[#3DFFB5]/55 focus:bg-white/[0.06]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-full text-white/50 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={openAddForCurrentTab}
                  className="hidden h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[#3DFFB5] px-5 text-sm font-bold text-[#07080B] shadow-[0_0_24px_rgba(61,255,181,0.28)] transition hover:brightness-105 active:scale-[0.97] whitespace-nowrap sm:flex"
                >
                  <Plus className="h-4 w-4 stroke-[2.8]" />
                  <span>Add New</span>
                </button>
              </div>

              {/* Tab Content (zero hint text about long-press or disguise) */}
              <div className="mt-5">
                {activeTab === 'logins' ? (
                  filteredLogins.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                      <EmptyShieldLineArt />
                      <p className="mt-4 text-sm font-medium text-white/55">
                        {searchQuery
                          ? 'No matching logins found.'
                          : 'Nothing saved yet. Tap + to add.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {filteredLogins.map((item) => (
                        <LoginRow
                          key={item.id}
                          entry={item}
                          onCopy={handleCopy}
                          onOpenDetails={(entry) => {
                            setEditingLogin(entry);
                            setLoginSheetOpen(true);
                          }}
                        />
                      ))}
                    </div>
                  )
                ) : activeTab === 'notes' ? (
                  filteredNotes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                      <EmptyShieldLineArt />
                      <p className="mt-4 text-sm font-medium text-white/55">
                        {searchQuery
                          ? 'No matching notes found.'
                          : 'Nothing saved yet. Tap + to add.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                      {filteredNotes.map((item) => (
                        <NoteCard
                          key={item.id}
                          note={item}
                          onCopy={handleCopy}
                          onOpenDetails={(note) => {
                            setEditingNote(note);
                            setNoteSheetOpen(true);
                          }}
                        />
                      ))}
                    </div>
                  )
                ) : groupedCards.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <EmptyShieldLineArt />
                    <p className="mt-4 text-sm font-medium text-white/55">
                      {searchQuery
                        ? 'No matching cards found.'
                        : 'Nothing saved yet. Tap + to add.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {groupedCards.map((section) => {
                      const netStyle = NETWORK_STYLES[section.network];
                      return (
                        <section key={section.network} className="space-y-3">
                          <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-20 -mx-1 flex items-center justify-between bg-[#07080B]/92 px-1 py-2 backdrop-blur-md">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{
                                  backgroundColor: netStyle.dotColor,
                                  boxShadow: `0 0 10px ${netStyle.dotColor}`,
                                }}
                                aria-hidden="true"
                              />
                              <h2 className="text-sm font-bold tracking-tight text-white">
                                {section.network}
                              </h2>
                              <span className="font-vault-mono text-xs text-white/45">
                                {section.items.length}
                              </span>
                            </div>

                            {section.items.length > 1 && (
                              <span className="text-[11px] text-white/35 md:hidden">
                                Swipe →
                              </span>
                            )}
                          </div>

                          <div className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-2 md:overflow-visible lg:grid-cols-3">
                            {section.items.map((card) => (
                              <div
                                key={card.id}
                                className="w-[88vw] max-w-[380px] shrink-0 snap-center md:w-full md:max-w-none"
                              >
                                <CardVisual
                                  card={card}
                                  onCopy={handleCopy}
                                  onOpenDetails={(c) => {
                                    setEditingCard(c);
                                    setCardSheetOpen(true);
                                  }}
                                />
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>
            </main>
          </div>
        )}
      </div>

      {/* Fixed Viewport Overlays — rendered outside any transformed container so they ALWAYS stay pinned */}
      {unlocked && (
        <>
          {/* Floating Round Glowing "+" Button + Floating Pill Bottom Dock */}
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex w-full max-w-md flex-col items-end gap-3">
              <button
                type="button"
                onClick={openAddForCurrentTab}
                aria-label="Add new item"
                className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#3DFFB5] text-[#07080B] shadow-[0_0_28px_rgba(61,255,181,0.5)] transition duration-150 hover:scale-105 active:scale-90"
              >
                <Plus className="h-7 w-7 stroke-[2.6]" />
              </button>

              <nav
                aria-label="Vault sections"
                className="pointer-events-auto relative grid w-full grid-cols-4 items-center rounded-full border border-white/10 bg-[#10141C]/92 p-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.75)] backdrop-blur-xl"
              >
                <div
                  className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-12px)/4)] rounded-full bg-white/[0.06] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
                  aria-hidden="true"
                >
                  <span className="absolute bottom-0.5 left-1/2 h-[3px] w-8 -translate-x-1/2 rounded-full bg-[#3DFFB5] shadow-[0_0_12px_#3DFFB5]" />
                </div>

                {TAB_ITEMS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setSearchQuery('');
                        window.scrollTo(0, 0);
                      }}
                      className={`relative z-10 flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-semibold transition-colors whitespace-nowrap sm:flex-row sm:gap-1.5 sm:text-xs ${
                        isActive ? 'text-[#3DFFB5]' : 'text-white/55 hover:text-white/85'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          {/* Bottom Sheets */}
          <AddEditLoginSheet
            open={loginSheetOpen}
            entry={editingLogin}
            onVerifyPin={handleVerifyPin}
            onSave={handleSaveEntry}
            onDelete={handleDeleteEntry}
            onClose={() => {
              setLoginSheetOpen(false);
              setEditingLogin(null);
            }}
          />

          <AddEditCardSheet
            open={cardSheetOpen}
            card={editingCard}
            defaultCardType={activeTab === 'debit' ? 'debit' : 'credit'}
            onVerifyPin={handleVerifyPin}
            onSave={handleSaveEntry}
            onDelete={handleDeleteEntry}
            onClose={() => {
              setCardSheetOpen(false);
              setEditingCard(null);
            }}
          />

          <AddEditNoteSheet
            open={noteSheetOpen}
            note={editingNote}
            onVerifyPin={handleVerifyPin}
            onSave={handleSaveEntry}
            onDelete={handleDeleteEntry}
            onClose={() => {
              setNoteSheetOpen(false);
              setEditingNote(null);
            }}
          />

          {meta && (
            <SettingsSheet
              open={settingsOpen}
              meta={meta}
              entries={entries}
              onClose={() => setSettingsOpen(false)}
              onLockNow={handleLockNow}
              onToggleBiometrics={handleToggleBiometrics}
              onChangeMasterPin={handleChangeMasterPin}
              onVerifyPin={handleVerifyPin}
              onBackupCompleted={handleBackupCompleted}
              onImportEntries={handleImportEntries}
              onToast={showToast}
            />
          )}
        </>
      )}

      {/* Bottom Glass Toast */}
      {toastMsg && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] z-[70] flex justify-center px-4">
          <div
            role="status"
            aria-live="polite"
            className="animate-toast-pop max-w-[90vw] rounded-full border border-[#3DFFB5]/35 bg-[#0F151D]/92 px-4 py-2.5 text-center text-xs font-medium text-white shadow-[0_8px_30px_rgba(0,0,0,0.65)] backdrop-blur-xl"
          >
            {toastMsg}
          </div>
        </div>
      )}
    </div>
  );
}
