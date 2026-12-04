import React from 'react';
import type { CardNetwork } from '../types/vault';

export const VaultShieldMark: React.FC<{
  className?: string;
  size?: number;
  unlocked?: boolean;
}> = ({ className = '', size = 76, unlocked = false }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 96 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="shieldBody" x1="48" y1="10" x2="48" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1A2C34" />
        <stop offset="100%" stopColor="#0A0F14" />
      </linearGradient>
    </defs>
    <circle
      cx="48"
      cy="48"
      r="44"
      stroke="#3DFFB5"
      strokeOpacity="0.16"
      strokeWidth="1.2"
    />
    <path
      d="M48 12L78 22V48.5C78 67.5 65.2 79.4 48 86C30.8 79.4 18 67.5 18 48.5V22L48 12Z"
      fill="url(#shieldBody)"
      stroke="#3DFFB5"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {unlocked ? (
      <path
        d="M35 49L44 58L62 39"
        stroke="#3DFFB5"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ) : (
      <>
        <circle cx="48" cy="43" r="6.5" fill="#3DFFB5" />
        <path d="M44.5 47H51.5L53.5 63H42.5L44.5 47Z" fill="#3DFFB5" />
      </>
    )}
  </svg>
);

export const EmptyShieldLineArt: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    width="84"
    height="84"
    viewBox="0 0 96 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M48 14L75 23V48C75 65.5 63.5 76.5 48 82.5C32.5 76.5 21 65.5 21 48V23L48 14Z"
      stroke="rgba(255,255,255,0.2)"
      strokeWidth="1.75"
      strokeLinejoin="round"
      strokeDasharray="4 4"
    />
    <circle cx="48" cy="44" r="5" stroke="rgba(61,255,181,0.35)" strokeWidth="1.75" />
    <path d="M48 49V60" stroke="rgba(61,255,181,0.35)" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

export const EmvChipSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    width="42"
    height="32"
    viewBox="0 0 42 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="chipGold" x1="0" y1="0" x2="42" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F4E3B2" />
        <stop offset="48%" stopColor="#D4AF5A" />
        <stop offset="100%" stopColor="#9C7A32" />
      </linearGradient>
    </defs>
    <rect x="0.75" y="0.75" width="40.5" height="30.5" rx="6" fill="url(#chipGold)" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
    <path d="M14 1V31M28 1V31M1 11H14M28 11H41M1 21H14M28 21H41M14 16H28" stroke="rgba(35,25,8,0.42)" strokeWidth="1.1" />
  </svg>
);

export const NetworkBadge: React.FC<{ network: CardNetwork; compact?: boolean }> = ({
  network,
  compact = false,
}) => {
  switch (network) {
    case 'Visa':
      return (
        <span
          className={`inline-flex items-center font-black italic tracking-tight text-white select-none ${
            compact ? 'text-xs' : 'text-lg'
          }`}
        >
          VISA
        </span>
      );
    case 'Mastercard':
      return (
        <span className="inline-flex items-center gap-1 select-none" aria-label="Mastercard">
          <svg
            width={compact ? 26 : 36}
            height={compact ? 16 : 22}
            viewBox="0 0 36 22"
            fill="none"
          >
            <circle cx="13" cy="11" r="9.5" fill="#EB001B" fillOpacity="0.92" />
            <circle cx="23" cy="11" r="9.5" fill="#F79E1B" fillOpacity="0.9" />
            <path
              d="M18 3.4C15.9 5.2 14.5 7.9 14.5 11C14.5 14.1 15.9 16.8 18 18.6C20.1 16.8 21.5 14.1 21.5 11C21.5 7.9 20.1 5.2 18 3.4Z"
              fill="#FF5F00"
            />
          </svg>
        </span>
      );
    case 'RuPay':
      return (
        <span
          className={`inline-flex items-center gap-1 font-extrabold italic tracking-tight text-white select-none ${
            compact ? 'text-xs' : 'text-base'
          }`}
        >
          <span>RuPay</span>
          <svg width={compact ? 10 : 14} height={compact ? 10 : 14} viewBox="0 0 14 14" fill="none">
            <path d="M2 2L9 7L2 12L4.5 7L2 2Z" fill="#FF7A1A" />
            <path d="M6.5 2L13 7L6.5 12L9 7L6.5 2Z" fill="#3DFFB5" />
          </svg>
        </span>
      );
    case 'American Express':
      return (
        <span
          className={`inline-flex items-center rounded-md border border-white/40 bg-white/10 px-1.5 py-0.5 font-extrabold tracking-widest text-white select-none ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          AMEX
        </span>
      );
    case 'Diners Club':
      return (
        <span className="inline-flex items-center gap-1.5 select-none">
          <svg width={compact ? 16 : 20} height={compact ? 16 : 20} viewBox="0 0 20 20" fill="none">
            <circle cx="10" cy="10" r="8.5" stroke="#E2E8F0" strokeWidth="1.5" />
            <path d="M8 5.5V14.5M12 5.5V14.5" stroke="#E2E8F0" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span className={`font-bold tracking-wide text-white ${compact ? 'text-[10px]' : 'text-xs'}`}>
            DINERS
          </span>
        </span>
      );
    case 'Discover':
      return (
        <span
          className={`inline-flex items-center gap-0.5 font-extrabold tracking-wider text-white select-none ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          <span>DISC</span>
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span>VER</span>
        </span>
      );
    case 'Maestro':
      return (
        <span className="inline-flex items-center gap-1 select-none" aria-label="Maestro">
          <svg
            width={compact ? 24 : 32}
            height={compact ? 15 : 20}
            viewBox="0 0 36 22"
            fill="none"
          >
            <circle cx="13" cy="11" r="9.5" fill="#EB001B" fillOpacity="0.9" />
            <circle cx="23" cy="11" r="9.5" fill="#0099DF" fillOpacity="0.9" />
          </svg>
        </span>
      );
    default:
      return (
        <span
          className={`inline-flex items-center font-semibold tracking-widest text-white/75 select-none ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          CARD
        </span>
      );
  }
};
