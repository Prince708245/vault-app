import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Trash2, X } from 'lucide-react';
import type { LoginEntry } from '../types/vault';
import { generateDummyPassword, generateDummyUsername } from '../lib/disguise';
import { randomId } from '../lib/crypto';

interface AddEditLoginSheetProps {
  open: boolean;
  entry: LoginEntry | null; // null = create new; non-null = read-only details + PIN-verified delete only
  onVerifyPin: (pin: string) => Promise<boolean>;
  onSave: (entry: LoginEntry) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

export const AddEditLoginSheet: React.FC<AddEditLoginSheetProps> = ({
  open,
  entry,
  onVerifyPin,
  onSave,
  onDelete,
  onClose,
}) => {
  const isExisting = Boolean(entry);

  // Add new form state
  const [site, setSite] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remark, setRemark] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // PIN-verified delete state for existing login
  const [showDeletePin, setShowDeletePin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingDelete, setVerifyingDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSite('');
    setUsername('');
    setPassword('');
    setRemark('');
    setShowPassword(false);
    setFormError(null);
    setShowDeletePin(false);
    setPinInput('');
    setPinError(null);
  }, [open, entry]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site.trim()) {
      setFormError('Please enter a site or app name.');
      return;
    }
    if (!username.trim()) {
      setFormError('Please enter a username or ID.');
      return;
    }
    if (!password) {
      setFormError('Please enter a password.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const now = Date.now();
      const nextEntry: LoginEntry = {
        id: randomId(),
        kind: 'login',
        site: site.trim(),
        username: username.trim(),
        password,
        remark: remark.trim(),
        dummyUsername: generateDummyUsername(username.trim()),
        dummyPassword: generateDummyPassword(password),
        createdAt: now,
        updatedAt: now,
      };
      await onSave(nextEntry);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteWithPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entry) return;
    if (pinInput.length < 6) {
      setPinError('Enter your Master PIN (at least 6 digits).');
      return;
    }
    setVerifyingDelete(true);
    setPinError(null);
    try {
      const ok = await onVerifyPin(pinInput);
      if (!ok) {
        setPinError('Incorrect Master PIN.');
        return;
      }
      await onDelete(entry.id);
      onClose();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to delete entry.');
    } finally {
      setVerifyingDelete(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-black/70 backdrop-blur-md overscroll-none sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0D1016] shadow-2xl sm:rounded-3xl"
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1.5 w-11 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <h2 className="text-lg font-bold tracking-tight text-white">
            {isExisting ? 'Login Details' : 'New Login'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          {isExisting && entry ? (
            <div className="space-y-5 secret-area">
              {/* Read-only details — NEVER shows real username or password and has NO edit mode */}
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <p className="text-xs text-white/45">Site / App</p>
                <p className="mt-0.5 text-base font-semibold text-white">{entry.site}</p>

                <p className="mt-4 text-xs text-white/45">Username / ID</p>
                <p className="mt-0.5 font-vault-mono text-sm text-white/75">
                  {entry.dummyUsername}
                </p>

                <p className="mt-4 text-xs text-white/45">Password</p>
                <p className="mt-0.5 font-vault-mono text-sm text-white/45">
                  {entry.dummyPassword}
                </p>

                {entry.remark && (
                  <>
                    <p className="mt-4 text-xs text-white/45">Notes</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-sm text-white/75">
                      {entry.remark}
                    </p>
                  </>
                )}
              </div>

              {/* Delete only — strictly after Master PIN verification */}
              {!showDeletePin ? (
                <button
                  type="button"
                  onClick={() => setShowDeletePin(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#FF4D6A]/35 bg-[#FF4D6A]/10 text-sm font-semibold text-[#FF4D6A] transition hover:bg-[#FF4D6A]/20 active:scale-[0.98]"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete Login</span>
                </button>
              ) : (
                <form
                  onSubmit={handleConfirmDeleteWithPin}
                  className="space-y-3 rounded-2xl border border-[#FF4D6A]/30 bg-[#FF4D6A]/[0.06] p-4"
                >
                  <p className="text-xs font-medium text-white/80">
                    Enter your Master PIN to permanently delete this login:
                  </p>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, '').slice(0, 12));
                      setPinError(null);
                    }}
                    placeholder="Master PIN"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    className="h-12 w-full rounded-xl border border-white/15 bg-[#07080B] px-4 font-vault-mono text-base text-white outline-none focus:border-[#FF4D6A]"
                  />
                  {pinError && <p className="text-xs text-[#FF4D6A]">{pinError}</p>}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeletePin(false);
                        setPinInput('');
                        setPinError(null);
                      }}
                      className="min-h-[46px] flex-1 rounded-xl border border-white/12 bg-white/[0.05] text-sm font-semibold text-white/80 active:scale-95"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={verifyingDelete}
                      className="min-h-[46px] flex-1 rounded-xl bg-[#FF4D6A] text-sm font-bold text-white transition active:scale-95 disabled:opacity-50"
                    >
                      {verifyingDelete ? 'Verifying...' : 'Confirm Delete'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-white/60">
                  Site / App Name
                </label>
                <input
                  type="text"
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  placeholder="e.g. Gmail, NetBanking, GitHub"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base text-white placeholder-white/30 outline-none transition focus:border-[#3DFFB5]/70"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-white/60">
                  Username / ID
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Email, phone, or user ID"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 font-vault-mono text-base text-white placeholder-white/30 outline-none transition focus:border-[#3DFFB5]/70"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-white/60">
                  Password
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="new-password"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] pl-4 pr-12 font-vault-mono text-base text-white placeholder-white/30 outline-none transition focus:border-[#3DFFB5]/70"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 flex h-11 w-11 items-center justify-center rounded-xl text-white/55 transition hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-white/60">
                  Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="Security questions, recovery notes, or remarks..."
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className="w-full resize-none rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-base text-white placeholder-white/30 outline-none transition focus:border-[#3DFFB5]/70"
                />
              </div>

              {formError && <p className="text-sm text-[#FF4D6A]">{formError}</p>}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex h-12 w-full items-center justify-center rounded-2xl bg-[#3DFFB5] text-base font-bold text-[#07080B] shadow-[0_0_24px_rgba(61,255,181,0.3)] transition active:scale-[0.98] disabled:opacity-50"
                >
                  {saving ? 'Encrypting...' : 'Save Login'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
