import React, { useState } from 'react';
import { Check, Copy, FileText, Trash2 } from 'lucide-react';
import type { NoteEntry } from '../types/vault';
import { getAvatarGradient } from '../lib/disguise';
import { useLongPressReveal } from '../hooks/useLongPressReveal';

interface NoteCardProps {
  note: NoteEntry;
  onCopy: (value: string, label: string) => Promise<void>;
  onOpenDetails: (note: NoteEntry) => void;
}

export const NoteCard: React.FC<NoteCardProps> = ({ note, onCopy, onOpenDetails }) => {
  const [copied, setCopied] = useState(false);
  const { revealed, bind } = useLongPressReveal();

  const avatarBg = getAvatarGradient(note.name);

  const handleCopyAll = async () => {
    if (!note.content) return;
    await onCopy(note.content, 'Note');
    setCopied(true);
    window.setTimeout(() => {
      setCopied(false);
    }, 1200);
  };

  return (
    <div
      className={`flex w-full flex-col gap-3 rounded-3xl border p-4 transition duration-200 ${
        revealed
          ? 'border-[#3DFFB5]/40 bg-[#3DFFB5]/[0.05] shadow-[0_0_24px_rgba(61,255,181,0.08)]'
          : 'border-white/[0.08] bg-white/[0.035] hover:border-white/[0.14]'
      }`}
    >
      {/* Top Row: Avatar + Name (silent 3s hold target) + Copy All (only when revealed) + Delete */}
      <div className="flex items-center gap-3 secret-area">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-inner"
          style={{ background: avatarBg }}
          aria-hidden="true"
        >
          <FileText className="h-5 w-5" />
        </div>

        {/* Completely stealth 3-second hold target on Name — zero visual change while holding */}
        <div {...bind} className="hold-target min-w-0 flex-1 py-1">
          <h3 className="truncate text-[15px] font-semibold text-white">{note.name}</h3>
          <p className="text-[11px] text-white/40">
            {new Date(note.updatedAt).toLocaleDateString('en-US', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {revealed && (
            <button
              type="button"
              onClick={handleCopyAll}
              aria-label="Copy entire note"
              className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition duration-150 active:scale-95 whitespace-nowrap ${
                copied
                  ? 'border-[#3DFFB5]/60 bg-[#3DFFB5]/20 text-[#3DFFB5]'
                  : 'border-white/[0.1] bg-white/[0.06] text-white/85 hover:border-white/25 hover:text-white'
              }`}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-white/60" />
              )}
              <span>{copied ? 'Copied' : 'Copy All'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenDetails(note)}
            aria-label="Delete note"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/65 transition hover:border-[#FF4D6A]/50 hover:bg-[#FF4D6A]/15 hover:text-[#FF4D6A] active:scale-90"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Note Body: Dummy content by default; selectable real content for 30s once revealed */}
      {!revealed ? (
        <div className="secret-area rounded-2xl border border-white/[0.06] bg-black/25 px-3.5 py-3">
          <p className="line-clamp-4 whitespace-pre-wrap break-words text-xs leading-relaxed text-white/50">
            {note.dummyContent}
          </p>
        </div>
      ) : (
        <div className="selectable-note rounded-2xl border border-[#3DFFB5]/30 bg-[#07080B]/80 px-3.5 py-3">
          <p className="selectable-note font-vault-mono whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#3DFFB5]">
            {note.content}
          </p>
        </div>
      )}
    </div>
  );
};
