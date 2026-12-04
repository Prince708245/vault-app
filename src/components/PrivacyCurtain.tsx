import React, { useEffect, useState } from 'react';
import { VaultShieldMark } from './VaultIcons';

interface PrivacyCurtainProps {
  active: boolean;
}

/**
 * Hides/blurs app contents immediately when backgrounded or unfocused so the
 * OS app-switcher snapshot never exposes saved passwords or card details.
 * Does NOT lock the vault — returning from another app lifts the curtain immediately.
 */
export const PrivacyCurtain: React.FC<PrivacyCurtainProps> = ({ active }) => {
  const [obscured, setObscured] = useState(false);

  useEffect(() => {
    if (!active) {
      setObscured(false);
      return;
    }

    const handleVisibility = () => {
      setObscured(document.hidden);
    };
    const handleBlur = () => {
      setObscured(true);
    };
    const handleFocus = () => {
      if (!document.hidden) setObscured(false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handleBlur);
    window.addEventListener('pageshow', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handleBlur);
      window.removeEventListener('pageshow', handleFocus);
    };
  }, [active]);

  if (!active || !obscured) return null;

  return (
    <div
      onPointerDown={() => {
        if (!document.hidden) setObscured(false);
      }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#07080B]/96 backdrop-blur-2xl secret-area"
      aria-hidden="true"
    >
      <VaultShieldMark size={68} />
      <p className="mt-4 text-base font-semibold tracking-tight text-white">Vault Protected</p>
      <p className="mt-1 text-xs text-white/45">Screen hidden in app switcher</p>
    </div>
  );
};
