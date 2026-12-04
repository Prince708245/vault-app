import React, { useEffect, useState } from 'react';
import { Check, Delete, Fingerprint, ScanFace } from 'lucide-react';
import type { BiometricConfig } from '../types/vault';
import { VaultShieldMark } from './VaultIcons';

interface LockScreenProps {
  mode: 'setup' | 'unlock';
  biometricConfig: BiometricConfig | null;
  lockoutUntil: number;
  failedAttempts: number;
  busy: boolean;
  unlockingAnim: boolean;
  errorMsg: string | null;
  infoMsg: string | null;
  shakeNonce: number;
  onSubmitPin: (pin: string) => void;
  onSetupComplete: (pin: string) => void;
  onTriggerBiometrics: () => void;
}

const MIN_PIN_LEN = 6;
const MAX_PIN_LEN = 12;

export const LockScreen: React.FC<LockScreenProps> = ({
  mode,
  biometricConfig,
  lockoutUntil,
  failedAttempts,
  busy,
  unlockingAnim,
  errorMsg,
  infoMsg,
  shakeNonce,
  onSubmitPin,
  onSetupComplete,
  onTriggerBiometrics,
}) => {
  const [setupStage, setSetupStage] = useState<'create' | 'confirm'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [pin, setPin] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [localShake, setLocalShake] = useState(false);
  const [flashRed, setFlashRed] = useState(false);
  const [remainingLockSec, setRemainingLockSec] = useState(0);

  useEffect(() => {
    if (shakeNonce === 0) return;
    setPin('');
    setLocalShake(true);
    setFlashRed(true);
    try {
      navigator.vibrate?.([30, 40, 30]);
    } catch {
      // ignore
    }
    const t = window.setTimeout(() => {
      setLocalShake(false);
      setFlashRed(false);
    }, 520);
    return () => window.clearTimeout(t);
  }, [shakeNonce]);

  useEffect(() => {
    const update = () => {
      const diff = Math.ceil((lockoutUntil - Date.now()) / 1000);
      setRemainingLockSec(diff > 0 ? diff : 0);
    };
    update();
    if (lockoutUntil <= Date.now()) return;
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [lockoutUntil]);

  const keyHandlersRef = React.useRef({
    busy,
    remainingLockSec,
    pinLen: pin.length,
    onDigit: (_d: string) => {},
    onBackspace: () => {},
    onConfirm: () => {},
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const h = keyHandlersRef.current;
      if (h.busy || h.remainingLockSec > 0) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        h.onDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        h.onBackspace();
      } else if (e.key === 'Enter' && h.pinLen >= MIN_PIN_LEN) {
        e.preventDefault();
        h.onConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isLockedOut = remainingLockSec > 0;
  const activeError = localError || errorMsg;

  const triggerLocalError = (msg: string) => {
    setLocalError(msg);
    setLocalShake(true);
    setFlashRed(true);
    try {
      navigator.vibrate?.([30, 40, 30]);
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      setLocalShake(false);
      setFlashRed(false);
    }, 520);
  };

  const handleDigit = (digit: string) => {
    if (busy || isLockedOut) return;
    if (pin.length >= MAX_PIN_LEN) return;
    setLocalError(null);
    setPin((prev) => prev + digit);
    try {
      navigator.vibrate?.(6);
    } catch {
      // ignore
    }
  };

  const handleBackspace = () => {
    if (busy || isLockedOut) return;
    setLocalError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleConfirm = () => {
    if (busy || isLockedOut) return;
    if (pin.length < MIN_PIN_LEN) {
      triggerLocalError(`Enter at least ${MIN_PIN_LEN} digits.`);
      return;
    }

    if (mode === 'setup') {
      if (setupStage === 'create') {
        setFirstPin(pin);
        setPin('');
        setLocalError(null);
        setSetupStage('confirm');
        return;
      }
      if (pin !== firstPin) {
        setPin('');
        triggerLocalError('PINs do not match. Please try again.');
        return;
      }
      onSetupComplete(pin);
      return;
    }

    onSubmitPin(pin);
  };

  keyHandlersRef.current = {
    busy,
    remainingLockSec,
    pinLen: pin.length,
    onDigit: handleDigit,
    onBackspace: handleBackspace,
    onConfirm: handleConfirm,
  };

  const dotCount = Math.max(MIN_PIN_LEN, pin.length);
  const canShowBio = mode === 'unlock' && Boolean(biometricConfig?.enabled);
  const isIOS = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  const title =
    mode === 'setup'
      ? setupStage === 'create'
        ? 'Create Master PIN'
        : 'Confirm Master PIN'
      : 'Vault';

  const subtitle =
    mode === 'setup'
      ? setupStage === 'create'
        ? 'Choose at least 6 digits. Your PIN is never stored.'
        : 'Re-enter your Master PIN to confirm.'
      : isLockedOut
      ? `Too many failed attempts. Try again in ${remainingLockSec}s.`
      : infoMsg || 'Enter your Master PIN';

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col items-center justify-between px-6 pb-8 pt-safe secret-area">
      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center pt-6">
        <div
          className={`mb-5 transition-all duration-300 ${
            unlockingAnim ? 'animate-shield-unlock' : 'animate-vault-breathe'
          }`}
        >
          <VaultShieldMark size={76} unlocked={unlockingAnim} />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
        <p
          className={`mt-1.5 min-h-[20px] max-w-xs text-center text-sm ${
            activeError
              ? 'text-[#FF4D6A]'
              : isLockedOut
              ? 'text-amber-400'
              : 'text-white/55'
          }`}
        >
          {activeError || subtitle}
        </p>

        {/* PIN dots */}
        <div
          className={`mt-6 flex items-center justify-center gap-3 ${
            localShake ? 'animate-vault-shake' : ''
          }`}
          aria-label={`Entered ${pin.length} digits`}
        >
          {Array.from({ length: dotCount }).map((_, idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                  flashRed
                    ? 'bg-[#FF4D6A] shadow-[0_0_12px_rgba(255,77,106,0.75)]'
                    : filled
                    ? 'animate-dot-spring bg-[#3DFFB5] shadow-[0_0_14px_rgba(61,255,181,0.7)]'
                    : 'border border-white/25 bg-white/[0.04]'
                }`}
              />
            );
          })}
        </div>

        {/* Biometric unlock button */}
        {canShowBio && (
          <button
            type="button"
            disabled={busy || isLockedOut}
            onClick={onTriggerBiometrics}
            className="mt-6 flex min-h-[48px] items-center justify-center gap-2.5 rounded-full border border-[#3DFFB5]/30 bg-[#3DFFB5]/10 px-6 py-2.5 text-sm font-semibold text-[#3DFFB5] shadow-[0_0_24px_rgba(61,255,181,0.12)] transition active:scale-95 disabled:opacity-40"
          >
            {isIOS ? <ScanFace className="h-5 w-5" /> : <Fingerprint className="h-5 w-5" />}
            <span>{isIOS ? 'Unlock with Face ID' : 'Unlock with Biometrics'}</span>
          </button>
        )}

        {mode === 'setup' && setupStage === 'confirm' && (
          <button
            type="button"
            onClick={() => {
              setSetupStage('create');
              setFirstPin('');
              setPin('');
              setLocalError(null);
            }}
            className="mt-4 min-h-[44px] px-4 text-xs font-medium text-white/55 transition hover:text-white"
          >
            ← Back to choose a different PIN
          </button>
        )}
      </div>

      {/* Frosted glass round number pad */}
      <div className="w-full max-w-[288px] pb-safe">
        <div
          className={`grid grid-cols-3 place-items-center gap-3.5 sm:gap-4 ${
            localShake ? 'animate-vault-shake' : ''
          }`}
        >
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={busy || isLockedOut}
              onClick={() => handleDigit(digit)}
              className="flex h-[68px] w-[68px] sm:h-[72px] sm:w-[72px] items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-2xl font-semibold text-white backdrop-blur-md transition duration-150 hover:bg-white/[0.09] active:scale-90 active:border-[#3DFFB5]/50 active:bg-[#3DFFB5]/15 disabled:opacity-35"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            aria-label="Delete digit"
            disabled={busy || isLockedOut || pin.length === 0}
            onClick={handleBackspace}
            className="flex h-[68px] w-[68px] sm:h-[72px] sm:w-[72px] items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.02] text-white/75 backdrop-blur-md transition duration-150 hover:bg-white/[0.07] active:scale-90 disabled:opacity-25"
          >
            <Delete className="h-6 w-6" />
          </button>

          <button
            type="button"
            disabled={busy || isLockedOut}
            onClick={() => handleDigit('0')}
            className="flex h-[68px] w-[68px] sm:h-[72px] sm:w-[72px] items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-2xl font-semibold text-white backdrop-blur-md transition duration-150 hover:bg-white/[0.09] active:scale-90 active:border-[#3DFFB5]/50 active:bg-[#3DFFB5]/15 disabled:opacity-35"
          >
            0
          </button>

          <button
            type="button"
            aria-label={mode === 'setup' ? 'Continue' : 'Unlock Vault'}
            disabled={busy || isLockedOut || pin.length < MIN_PIN_LEN}
            onClick={handleConfirm}
            className={`flex h-[68px] w-[68px] sm:h-[72px] sm:w-[72px] items-center justify-center rounded-full border transition duration-150 active:scale-90 ${
              pin.length >= MIN_PIN_LEN && !busy && !isLockedOut
                ? 'border-[#3DFFB5]/60 bg-[#3DFFB5] text-[#07080B] shadow-[0_0_24px_rgba(61,255,181,0.45)]'
                : 'border-white/[0.06] bg-white/[0.02] text-white/30'
            }`}
          >
            {busy ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#07080B] border-t-transparent" />
            ) : (
              <Check className="h-7 w-7 stroke-[2.6]" />
            )}
          </button>
        </div>

        <p className="mt-5 text-center text-xs text-white/35">
          {busy
            ? 'Deriving encryption key...'
            : failedAttempts > 0 && mode === 'unlock'
            ? `Failed attempts: ${failedAttempts}`
            : 'Enter 6+ digits and tap ✓ · AES-256-GCM'}
        </p>
      </div>
    </div>
  );
};
