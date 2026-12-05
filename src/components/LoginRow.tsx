import React, { useState } from 'react';
import { Check, KeyRound, User } from 'lucide-react';
import type { LoginEntry } from '../types/vault';
import { getAvatarGradient } from '../lib/disguise';
import { useLongPressReveal } from '../hooks/useLongPressReveal';
import { ScrambleText } from './ScrambleText';

interface LoginRowProps {
  entry: LoginEntry;
  onCopy: (value: string, label: string) => Promise<void>;
  onOpenDetails: (entry: LoginEntry) => void;
}

export const LoginRow: React.FC<LoginRowProps> = ({ entry, onCopy, onOpenDetails }) => {
  const [copiedField, setCopiedField] = useState<'user' | 'pass' | null>(null);
  const { revealed, bind } = useLongPressReveal();

  const initial = (entry.site.trim()[0] || '?').toUpperCase();
  const avatarBg = getAvatarGradient(entry.site);

  const handleCopy = async (e: React.MouseEvent, field: 'user' | 'pass') => {
    e.stopPropagation();
    const val = field === 'user' ? entry.username : entry.password;
    const label = field === 'user' ? 'Username' : 'Password';
    await onCopy(val, label);
    setCopiedField(field);
    window.setTimeout(() => {
      setCopiedField((curr) => (curr === field ? null : curr));
    }, 1200);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenDetails(entry)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDetails(entry);
        }
      }}
      className={`group relative flex w-full items-center gap-3.5 rounded-3xl border p-3.5 text-left transition duration-200 secret-area ${
        revealed
          ? 'border-[#3DFFB5]/40 bg-[#3DFFB5]/[0.05] shadow-[0_0_24px_rgba(61,255,181,0.08)]'
          : 'border-white/[0.08] bg-white/[0.035] hover:border-white/[0.14] hover:bg-white/[0.05]'
      }`}
    >
      {/* Left: Site letter avatar */}
      <div
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white shadow-inner"
        style={{ background: avatarBg }}
        aria-hidden="true"
      >
        {initial}
      </div>

      {/* Middle: Site name, Username (disguised; silent 3s hold target), Password (disguised) */}
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-semibold text-white">{entry.site}</h3>

        {/* Completely stealth hold target — zero visual change while holding */}
        <div
          {...bind}
          onClick={(e) => e.stopPropagation()}
          className="hold-target mt-0.5 inline-flex max-w-full items-center py-0.5"
        >
          <ScrambleText
            text={revealed ? entry.username : entry.dummyUsername}
            className={`truncate font-vault-mono text-[13px] transition-colors ${
              revealed ? 'font-semibold text-[#3DFFB5]' : 'text-white/85'
            }`}
          />
        </div>

        {/* Dummy password by default; real password visible for 30s once silently revealed */}
        <div className="mt-0.5 flex items-center gap-2">
          <ScrambleText
            text={revealed ? entry.password : entry.dummyPassword}
            className={`truncate font-vault-mono text-xs transition-colors ${
              revealed ? 'font-semibold text-[#3DFFB5]' : 'text-white/40'
            }`}
          />
        </div>
      </div>

      {/* Right: Copy buttons appear ONLY after real details are revealed */}
      {revealed && (
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => handleCopy(e, 'user')}
            aria-label="Copy username"
            className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition duration-150 active:scale-90 ${
              copiedField === 'user'
                ? 'border-[#3DFFB5]/60 bg-[#3DFFB5]/20 text-[#3DFFB5]'
                : 'border-white/[0.1] bg-white/[0.05] text-white/80 hover:border-white/25 hover:text-white'
            }`}
          >
            {copiedField === 'user' ? (
              <Check className="h-4 w-4 stroke-[2.5]" />
            ) : (
              <User className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => handleCopy(e, 'pass')}
            aria-label="Copy password"
            className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition duration-150 active:scale-90 ${
              copiedField === 'pass'
                ? 'border-[#3DFFB5]/60 bg-[#3DFFB5]/20 text-[#3DFFB5]'
                : 'border-white/[0.1] bg-white/[0.05] text-white/80 hover:border-white/25 hover:text-white'
            }`}
          >
            {copiedField === 'pass' ? (
              <Check className="h-4 w-4 stroke-[2.5]" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
          </button>
        </div>
      )}
    </div>
  );
};
