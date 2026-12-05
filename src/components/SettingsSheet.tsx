import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Fingerprint,
  Info,
  KeyRound,
  Lock,
  Share,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import type { BackupPayload, VaultEntry, VaultMeta } from '../types/vault';
import { isPlatformBiometricsAvailable } from '../lib/webauthn';
import {
  createEncryptedBackupFile,
  decryptBackupFile,
  saveOrShareBackupFile,
} from '../lib/backup';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface SettingsSheetProps {
  open: boolean;
  meta: VaultMeta;
  entries: VaultEntry[];
  onClose: () => void;
  onLockNow: () => void;
  onToggleBiometrics: (enable: boolean) => Promise<void>;
  onChangeMasterPin: (currentPin: string, newPin: string) => Promise<void>;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onBackupCompleted: () => Promise<void>;
  onImportEntries: (imported: VaultEntry[], mode: 'merge' | 'replace') => Promise<{
    addedCount: number;
    skippedCount: number;
  }>;
  onToast: (msg: string) => void;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  meta,
  entries,
  onClose,
  onLockNow,
  onToggleBiometrics,
  onChangeMasterPin,
  onVerifyPin,
  onBackupCompleted,
  onImportEntries,
  onToast,
}) => {
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);

  const [showPinForm, setShowPinForm] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinStatus, setPinStatus] = useState<string | null>(null);

  const [showExportPin, setShowExportPin] = useState(false);
  const [exportPin, setExportPin] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFileText, setImportFileText] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState<string>('');
  const [importPin, setImportPin] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [decryptedImport, setDecryptedImport] = useState<BackupPayload | null>(null);

  const [showAbout, setShowAbout] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    if (open) {
      isPlatformBiometricsAvailable().then(setBioAvailable);
    } else {
      setShowPinForm(false);
      setOldPin('');
      setNewPin('');
      setConfirmNewPin('');
      setPinStatus(null);
      setShowExportPin(false);
      setExportPin('');
      setExportError(null);
      setImportFileText(null);
      setImportFileName('');
      setImportPin('');
      setImportError(null);
      setDecryptedImport(null);
      setShowIOSGuide(false);
    }
  }, [open]);

  if (!open) return null;

  const needsBackupReminder =
    entries.length > 0 &&
    (!meta.lastBackupAt || Date.now() - meta.lastBackupAt > THIRTY_DAYS_MS);

  const lastBackupLabel = meta.lastBackupAt
    ? new Date(meta.lastBackupAt).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Never';

  const handleBioToggle = async () => {
    setBioBusy(true);
    try {
      await onToggleBiometrics(!meta.biometric?.enabled);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update biometrics.');
    } finally {
      setBioBusy(false);
    }
  };

  const handlePinChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinStatus(null);
    if (oldPin.length < 6) {
      setPinStatus('Enter your current Master PIN.');
      return;
    }
    if (newPin.length < 6) {
      setPinStatus('New PIN must be at least 6 digits.');
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinStatus('New PIN and confirmation do not match.');
      return;
    }
    setPinBusy(true);
    try {
      await onChangeMasterPin(oldPin, newPin);
      setOldPin('');
      setNewPin('');
      setConfirmNewPin('');
      setShowPinForm(false);
      onToast('Master PIN updated · Vault re-encrypted');
    } catch (err) {
      setPinStatus(err instanceof Error ? err.message : 'Failed to update PIN.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleExportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExportError(null);
    if (exportPin.length < 6) {
      setExportError('Enter your current Master PIN.');
      return;
    }
    setExportBusy(true);
    try {
      const ok = await onVerifyPin(exportPin);
      if (!ok) {
        setExportError('Incorrect Master PIN.');
        return;
      }
      const { filename, blob } = await createEncryptedBackupFile(entries, exportPin);
      const action = await saveOrShareBackupFile(filename, blob);
      await onBackupCompleted();
      setExportPin('');
      setShowExportPin(false);
      onToast(action === 'shared' ? 'Encrypted backup shared' : `Downloaded ${filename}`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Backup export failed.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setImportFileText(text);
      setImportFileName(file.name);
      setImportPin('');
      setImportError(null);
      setDecryptedImport(null);
    } catch {
      onToast('Unable to read file.');
    }
  };

  const handleDecryptImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFileText) return;
    if (importPin.length < 6) {
      setImportError('Enter the Master PIN used for this backup.');
      return;
    }
    setImportBusy(true);
    setImportError(null);
    try {
      const payload = await decryptBackupFile(importFileText, importPin);
      setDecryptedImport(payload);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to decrypt backup.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleApplyImport = async (mode: 'merge' | 'replace') => {
    if (!decryptedImport) return;
    setImportBusy(true);
    try {
      const result = await onImportEntries(decryptedImport.entries, mode);
      setImportFileText(null);
      setImportFileName('');
      setImportPin('');
      setDecryptedImport(null);
      if (mode === 'merge') {
        onToast(`Merged · ${result.addedCount} added, ${result.skippedCount} duplicates skipped`);
      } else {
        onToast(`Restored ${result.addedCount} entries`);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportBusy(false);
    }
  };

  const importedLoginsCount =
    decryptedImport?.entries.filter((e) => e.kind === 'login').length ?? 0;
  const importedCardsCount =
    decryptedImport?.entries.filter((e) => e.kind === 'card').length ?? 0;
  const importedNotesCount =
    decryptedImport?.entries.filter((e) => e.kind === 'note').length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-black/70 backdrop-blur-md overscroll-none sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0D1016] shadow-2xl sm:rounded-3xl"
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1.5 w-11 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <h2 className="text-lg font-bold tracking-tight text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          {/* Lock Now */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onLockNow();
            }}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-[#3DFFB5]/40 bg-[#3DFFB5]/12 text-sm font-bold text-[#3DFFB5] transition hover:bg-[#3DFFB5]/20 active:scale-[0.98]"
          >
            <Lock className="h-4 w-4" />
            <span>Lock Vault Now</span>
          </button>

          {/* Universal In-App PWA Install (Android, iOS & Desktop; hides when already standalone) */}
          {!isInstalled && (
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Smartphone className="h-5 w-5 shrink-0 text-[#3DFFB5]" />
                  <div>
                    <p className="text-sm font-semibold text-white">Install App</p>
                    <p className="text-xs text-white/50">
                      Add to Home Screen for offline standalone use
                    </p>
                  </div>
                </div>
                {isInstallable ? (
                  <button
                    type="button"
                    onClick={install}
                    className="min-h-[42px] shrink-0 rounded-xl bg-[#3DFFB5] px-4 text-xs font-bold text-[#07080B] active:scale-95"
                  >
                    Install
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide((v) => !v)}
                    className="min-h-[42px] shrink-0 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 text-xs font-semibold text-white active:scale-95"
                  >
                    How to Add
                  </button>
                )}
              </div>

              {showIOSGuide && !isInstallable && (
                <div className="mt-3 space-y-2 rounded-xl border border-white/[0.07] bg-black/30 p-3 text-xs leading-relaxed text-white/75">
                  {isIOS ? (
                    <>
                      <p className="flex items-center gap-1.5 font-semibold text-white">
                        <Share className="h-3.5 w-3.5 text-[#3DFFB5]" />
                        <span>iOS (Safari):</span>
                      </p>
                      <ol className="list-decimal space-y-1 pl-4">
                        <li>Tap the Share button in the browser toolbar.</li>
                        <li>Scroll down and tap &ldquo;Add to Home Screen&rdquo;.</li>
                        <li>Tap &ldquo;Add&rdquo; to install Vault.</li>
                      </ol>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold text-white">Android / Any Browser:</p>
                      <ol className="list-decimal space-y-1 pl-4">
                        <li>Open the browser menu (⋮ or ⋯).</li>
                        <li>Tap &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;.</li>
                        <li>Confirm to install Vault as a standalone app.</li>
                      </ol>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Biometrics */}
          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Fingerprint className="h-5 w-5 shrink-0 text-[#3DFFB5]" />
                <div>
                  <p className="text-sm font-semibold text-white">Face ID / Fingerprint</p>
                  <p className="text-xs text-white/50">
                    {bioAvailable
                      ? meta.biometric?.enabled
                        ? 'Enabled · PIN remains available as fallback'
                        : 'Disabled · Tap to configure platform biometrics'
                      : 'Not available on this device or browser'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={!bioAvailable || bioBusy}
                onClick={handleBioToggle}
                aria-pressed={Boolean(meta.biometric?.enabled)}
                className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-35 ${
                  meta.biometric?.enabled ? 'bg-[#3DFFB5]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-[#07080B] transition-transform ${
                    meta.biometric?.enabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {meta.biometric?.enabled && (
              <div
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  meta.biometric.mode === 'prf'
                    ? 'border-[#3DFFB5]/25 bg-[#3DFFB5]/[0.07] text-[#B8FFE2]'
                    : 'border-amber-400/25 bg-amber-500/[0.08] text-amber-200'
                }`}
              >
                {meta.biometric.mode === 'prf' ? (
                  <>
                    <strong className="font-semibold">Cryptographic Unlock (WebAuthn PRF):</strong>{' '}
                    This browser supports the WebAuthn PRF extension. Biometrics directly wraps and
                    unwraps your encryption key.
                  </>
                ) : (
                  <>
                    <strong className="font-semibold">Convenience Gate Only:</strong> This browser
                    does not support the WebAuthn PRF extension. Biometrics acts as an extra
                    verification gate before your PIN—your Master PIN is still required to decrypt
                    the vault because Vault never stores an unencrypted key on disk.
                  </>
                )}
              </div>
            )}
          </div>

          {/* Change Master PIN */}
          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
            <button
              type="button"
              onClick={() => {
                setShowPinForm((v) => !v);
                setPinStatus(null);
              }}
              className="flex min-h-[44px] w-full items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <KeyRound className="h-5 w-5 shrink-0 text-[#3DFFB5]" />
                <div>
                  <p className="text-sm font-semibold text-white">Change Master PIN</p>
                  <p className="text-xs text-white/50">
                    Rotates your encryption key and re-encrypts all records
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#3DFFB5]">
                {showPinForm ? 'Close' : 'Change'}
              </span>
            </button>

            {showPinForm && (
              <form onSubmit={handlePinChangeSubmit} className="space-y-3 pt-2">
                <input
                  type="password"
                  inputMode="numeric"
                  value={oldPin}
                  onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="Current Master PIN"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="h-12 w-full rounded-xl border border-white/12 bg-[#07080B] px-4 font-vault-mono text-base text-white outline-none focus:border-[#3DFFB5]"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="New Master PIN (6+ digits)"
                  autoComplete="new-password"
                  autoCorrect="off"
                  spellCheck={false}
                  className="h-12 w-full rounded-xl border border-white/12 bg-[#07080B] px-4 font-vault-mono text-base text-white outline-none focus:border-[#3DFFB5]"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  value={confirmNewPin}
                  onChange={(e) =>
                    setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 12))
                  }
                  placeholder="Confirm new Master PIN"
                  autoComplete="new-password"
                  autoCorrect="off"
                  spellCheck={false}
                  className="h-12 w-full rounded-xl border border-white/12 bg-[#07080B] px-4 font-vault-mono text-base text-white outline-none focus:border-[#3DFFB5]"
                />
                {pinStatus && <p className="text-xs text-[#FF4D6A]">{pinStatus}</p>}
                <button
                  type="submit"
                  disabled={pinBusy}
                  className="h-12 w-full rounded-xl bg-[#3DFFB5] text-sm font-bold text-[#07080B] transition active:scale-[0.98] disabled:opacity-45"
                >
                  {pinBusy ? 'Re-encrypting vault...' : 'Update Master PIN'}
                </button>
              </form>
            )}
          </div>

          {/* Encrypted Backup */}
          <div className="space-y-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-white">Encrypted Backup (.vault)</p>
                <p className="text-xs text-white/50">Last backup: {lastBackupLabel}</p>
              </div>
              <span className="text-xs text-white/45">{entries.length} items</span>
            </div>

            {needsBackupReminder && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  No backup recorded in the last 30 days. Export an encrypted backup to safeguard
                  your vault when changing devices.
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowExportPin((v) => !v);
                  setExportError(null);
                }}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-3 text-xs font-semibold text-white transition hover:bg-white/10 active:scale-95"
              >
                <Download className="h-4 w-4 text-[#3DFFB5]" />
                <span>Export Backup</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-3 text-xs font-semibold text-white transition hover:bg-white/10 active:scale-95"
              >
                <Upload className="h-4 w-4 text-[#3DFFB5]" />
                <span>Import Backup</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".vault,application/json,application/octet-stream,*/*"
                onChange={handleFileSelected}
                className="hidden"
              />
            </div>

            {showExportPin && (
              <form
                onSubmit={handleExportSubmit}
                className="space-y-2.5 rounded-xl border border-white/10 bg-[#07080B]/80 p-3.5"
              >
                <p className="text-xs text-white/65">
                  Confirm your Master PIN to encrypt the backup file:
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    value={exportPin}
                    onChange={(e) => setExportPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    placeholder="Master PIN"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className="h-11 flex-1 rounded-xl border border-white/12 bg-[#0D1016] px-3.5 font-vault-mono text-base text-white outline-none focus:border-[#3DFFB5]"
                  />
                  <button
                    type="submit"
                    disabled={exportBusy}
                    className="min-h-[44px] rounded-xl bg-[#3DFFB5] px-4 text-xs font-bold text-[#07080B] active:scale-95 disabled:opacity-45"
                  >
                    {exportBusy ? '...' : 'Export'}
                  </button>
                </div>
                {exportError && <p className="text-xs text-[#FF4D6A]">{exportError}</p>}
              </form>
            )}

            {importFileText && (
              <div className="space-y-3 rounded-xl border border-[#3DFFB5]/25 bg-[#07080B]/85 p-3.5">
                <div className="flex items-center justify-between">
                  <p className="truncate text-xs font-semibold text-white">
                    File: {importFileName}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setImportFileText(null);
                      setDecryptedImport(null);
                      setImportPin('');
                      setImportError(null);
                    }}
                    className="text-xs text-white/50 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>

                {!decryptedImport ? (
                  <form onSubmit={handleDecryptImport} className="space-y-2.5">
                    <p className="text-xs text-white/60">
                      Enter the Master PIN used when creating this backup:
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        value={importPin}
                        onChange={(e) =>
                          setImportPin(e.target.value.replace(/\D/g, '').slice(0, 12))
                        }
                        placeholder="Backup PIN"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        className="h-11 flex-1 rounded-xl border border-white/12 bg-[#0D1016] px-3.5 font-vault-mono text-base text-white outline-none focus:border-[#3DFFB5]"
                      />
                      <button
                        type="submit"
                        disabled={importBusy}
                        className="min-h-[44px] rounded-xl bg-[#3DFFB5] px-4 text-xs font-bold text-[#07080B] active:scale-95 disabled:opacity-45"
                      >
                        {importBusy ? '...' : 'Decrypt'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-[#3DFFB5]">
                      Backup verified · {importedLoginsCount} logins, {importedCardsCount} cards,
                      and {importedNotesCount} notes found.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={importBusy}
                        onClick={() => handleApplyImport('merge')}
                        className="min-h-[44px] rounded-xl bg-[#3DFFB5] px-3 text-xs font-bold text-[#07080B] active:scale-95 disabled:opacity-45"
                      >
                        Merge (Skip Duplicates)
                      </button>
                      <button
                        type="button"
                        disabled={importBusy}
                        onClick={() => handleApplyImport('replace')}
                        className="min-h-[44px] rounded-xl border border-[#FF4D6A]/40 bg-[#FF4D6A]/15 px-3 text-xs font-bold text-[#FF4D6A] active:scale-95 disabled:opacity-45"
                      >
                        Replace All
                      </button>
                    </div>
                  </div>
                )}

                {importError && <p className="text-xs text-[#FF4D6A]">{importError}</p>}
              </div>
            )}
          </div>

          {/* About / How Security Works (zero mention of stealth reveal gesture) */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
            <button
              type="button"
              onClick={() => setShowAbout((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[#3DFFB5]" />
                <div>
                  <p className="text-sm font-semibold text-white">Security Architecture</p>
                  <p className="text-xs text-white/50">AES-256-GCM · PBKDF2 600,000 · Local Only</p>
                </div>
              </div>
              <Info className="h-4 w-4 text-white/45" />
            </button>

            {showAbout && (
              <div className="mt-3 space-y-2.5 border-t border-white/[0.07] pt-3 text-xs leading-relaxed text-white/65">
                <p>
                  <strong className="text-white">1. Zero-Knowledge Encryption:</strong> Every entry,
                  card, and note is individually encrypted using AES-256-GCM with a fresh random
                  12-byte IV on every write before storing ciphertext in on-device IndexedDB.
                </p>
                <p>
                  <strong className="text-white">2. Master PIN Protection:</strong> Your PIN is
                  never stored. Encryption keys are derived in memory via PBKDF2-SHA256 (600,000
                  iterations) with a random salt and cleared immediately when Vault is locked or
                  closed.
                </p>
                <p>
                  <strong className="text-white">3. Fully Offline:</strong> Vault makes zero network
                  requests after initial load—no servers, no analytics, and no cloud sync. The
                  service worker caches only the application shell, never your encrypted data.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
