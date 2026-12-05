import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { NoteEntry } from '../types/vault';
import { generateDummyNoteContent } from '../lib/disguise';
import { randomId } from '../lib/crypto';

interface AddEditNoteSheetProps {
  open: boolean;
  note: NoteEntry | null; // null = create new; non-null = read-only disguised details + PIN-verified delete only
  onVerifyPin: (pin: string) => Promise<boolean>;
  onSave: (note: NoteEntry) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

export const AddEditNoteSheet: React.FC<AddEditNoteSheetProps> = ({
  open,
  note,
  onVerifyPin,
  onSave,
  onDelete,
  onClose,
}) => {
  const isExisting = Boolean(note);

  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [showDeletePin, setShowDeletePin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingDelete, setVerifyingDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setContent('');
    setFormError(null);
    setShowDeletePin(false);
    setPinInput('');
    setPinError(null);
  }, [open, note]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Please enter a note name.');
      return;
    }
    if (!content.trim()) {
      setFormError('Please enter note content.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const now = Date.now();
      const nextNote: NoteEntry = {
        id: randomId(),
        kind: 'note',
        name: name.trim(),
        content: content.trim(),
        dummyContent: generateDummyNoteContent(content.trim()),
        createdAt: now,
        updatedAt: now,
      };
      await onSave(nextNote);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteWithPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note) return;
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
      await onDelete(note.id);
      onClose();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to delete note.');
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
            {isExisting ? 'Note Details' : 'New Note'}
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
          {isExisting && note ? (
            <div className="space-y-5 secret-area">
              {/* Read-only disguised details — NEVER exposes real note content and has NO edit mode */}
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <p className="text-xs text-white/45">Name</p>
                <p className="mt-0.5 text-base font-semibold text-white">{note.name}</p>

                <p className="mt-4 text-xs text-white/45">Notes</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/50">
                  {note.dummyContent}
                </p>
              </div>

              {/* Delete only — strictly after Master PIN verification */}
              {!showDeletePin ? (
                <button
                  type="button"
                  onClick={() => setShowDeletePin(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#FF4D6A]/35 bg-[#FF4D6A]/10 text-sm font-semibold text-[#FF4D6A] transition hover:bg-[#FF4D6A]/20 active:scale-[0.98]"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete Note</span>
                </button>
              ) : (
                <form
                  onSubmit={handleConfirmDeleteWithPin}
                  className="space-y-3 rounded-2xl border border-[#FF4D6A]/30 bg-[#FF4D6A]/[0.06] p-4"
                >
                  <p className="text-xs font-medium text-white/80">
                    Enter your Master PIN to permanently delete this note:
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
                <label className="mb-1.5 block text-xs font-medium text-white/60">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. API Keys, Recovery Codes, Server Access"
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
                <label className="mb-1.5 block text-xs font-medium text-white/60">Notes</label>
                <textarea
                  rows={7}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste API keys, private tokens, recovery phrases, or secret text..."
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  className="w-full resize-y rounded-2xl border border-white/10 bg-white/[0.04] p-4 font-vault-mono text-sm leading-relaxed text-white placeholder-white/30 outline-none transition focus:border-[#3DFFB5]/70"
                />
              </div>

              {formError && <p className="text-sm text-[#FF4D6A]">{formError}</p>}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex h-12 w-full items-center justify-center rounded-2xl bg-[#3DFFB5] text-base font-bold text-[#07080B] shadow-[0_0_24px_rgba(61,255,181,0.3)] transition active:scale-[0.98] disabled:opacity-50"
                >
                  {saving ? 'Encrypting...' : 'Save Note'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
