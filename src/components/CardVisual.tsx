import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import type { CardEntry } from '../types/vault';
import { NETWORK_STYLES, formatCardNumber } from '../lib/cards';
import { useLongPressReveal } from '../hooks/useLongPressReveal';
import { EmvChipSvg, NetworkBadge } from './VaultIcons';

interface CardVisualProps {
  card: CardEntry;
  onCopy: (value: string, label: string) => Promise<void>;
  onOpenDetails: (card: CardEntry) => void;
}

export const CardVisual: React.FC<CardVisualProps> = ({ card, onCopy, onOpenDetails }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const { revealed, bind } = useLongPressReveal();
  const hasToggledRef = useRef(false);
  const prevRevealedRef = useRef(revealed);

  useEffect(() => {
    if (prevRevealedRef.current !== revealed) {
      hasToggledRef.current = true;
      prevRevealedRef.current = revealed;
    }
  }, [revealed]);

  const shouldAnimateFace = hasToggledRef.current || revealed;

  const style = NETWORK_STYLES[card.network] || NETWORK_STYLES.Other;

  const formattedDummy = formatCardNumber(card.dummyNumber, card.network);
  const formattedReal = formatCardNumber(card.cardNumber, card.network);

  const handleCopyField = async (key: string, value: string, label: string) => {
    if (!value) return;
    await onCopy(value, label);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1200);
  };

  const copyActions: Array<{ key: string; label: string; copyLabel: string; value: string }> = [
    { key: 'number', label: 'Number', copyLabel: 'Card number', value: card.cardNumber },
    { key: 'expiry', label: 'Expiry', copyLabel: 'Expiry', value: card.expiry },
    { key: 'cvv', label: 'CVV', copyLabel: 'CVV', value: card.cvv },
    { key: 'name', label: 'Name', copyLabel: 'Cardholder name', value: card.holderName },
    ...(card.cardPin
      ? [{ key: 'pin', label: 'PIN', copyLabel: 'Card PIN', value: card.cardPin }]
      : []),
  ];

  return (
    <div className="flex w-full flex-col gap-3 secret-area">
      {/* 1.586 Aspect Ratio Card — Single active face eliminates iOS WebKit backface mirror & corner clipping bugs */}
      <div className="card-flip-stage aspect-[1.586/1] w-full">
        {!revealed ? (
          /* FRONT FACE: Default Display */
          <div
            key="front"
            className={`card-surface card-holo-edge relative flex h-full w-full flex-col justify-between rounded-3xl border border-white/15 p-5 ${
              shouldAnimateFace ? 'card-face-animate' : ''
            }`}
            style={{ background: style.gradient }}
          >
            <div className="card-shine absolute inset-0 rounded-3xl" aria-hidden="true" />
            <div
              className="pointer-events-none absolute inset-0 rounded-3xl"
              style={{
                background: `radial-gradient(circle at 92% 8%, ${style.edgeGlow} 0%, transparent 56%)`,
              }}
              aria-hidden="true"
            />

            {/* Top Row: Bank name (silent hold target) + Network Badge + Delete button */}
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div
                {...bind}
                className="hold-target min-w-0 max-w-[70%] py-0.5"
              >
                <p className="truncate text-sm font-bold tracking-tight text-white">
                  {card.bankName || 'Personal Bank'}
                </p>
                <p className="text-[11px] font-medium text-white/60">
                  {card.cardType === 'credit' ? 'Credit Card' : 'Debit Card'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <NetworkBadge network={card.network} />
                <button
                  type="button"
                  onClick={() => onOpenDetails(card)}
                  aria-label="Delete card"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white/80 transition hover:border-[#FF4D6A]/50 hover:bg-[#FF4D6A]/20 hover:text-[#FF4D6A] active:scale-90"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Middle: Chip + Number */}
            <div className="relative z-10 my-auto pt-1">
              <EmvChipSvg className="mb-3 opacity-95" />
              <div className="font-vault-mono text-[17px] font-semibold tracking-[0.12em] text-white/95 sm:text-[19px]">
                {formattedDummy}
              </div>
            </div>

            {/* Bottom: Card Holder Name (silent hold target) + Expiry + CVV */}
            <div className="relative z-10 flex items-end justify-between gap-3">
              <div
                {...bind}
                className="hold-target min-w-0 max-w-[58%] py-0.5"
              >
                <span className="block text-[10px] text-white/50">Card Holder</span>
                <span className="block truncate text-xs font-semibold tracking-wider text-white uppercase">
                  {card.holderName}
                </span>
              </div>

              <div className="flex shrink-0 items-end gap-4 text-right">
                <div>
                  <span className="block text-[10px] text-white/50">Expiry</span>
                  <span className="font-vault-mono text-xs font-medium text-white/90">
                    {card.dummyExpiry}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-white/50">CVV</span>
                  <span className="font-vault-mono text-xs font-medium text-white/90">
                    {card.dummyCvv}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* BACK / REVEALED FACE: Real Card Details (visible for 30s) */
          <div
            key="back"
            className="card-surface card-holo-edge card-face-animate relative flex h-full w-full flex-col justify-between rounded-3xl border border-[#3DFFB5]/45 p-5"
            style={{
              background: 'linear-gradient(135deg, #091315 0%, #0E1F22 55%, #070B0E 100%)',
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 rounded-3xl"
              style={{
                background:
                  'radial-gradient(circle at 12% 10%, rgba(61, 255, 181, 0.22) 0%, transparent 52%)',
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{card.bankName}</p>
                <p className="text-[11px] font-medium text-[#3DFFB5]">
                  {card.cardType === 'credit' ? 'Credit Card' : 'Debit Card'}
                </p>
              </div>
              <NetworkBadge network={card.network} compact />
            </div>

            <div className="relative z-10 my-auto">
              <span className="block text-[10px] text-white/50">Card Number</span>
              <span className="font-vault-mono text-[17px] font-bold tracking-[0.12em] text-[#3DFFB5] sm:text-[19px]">
                {formattedReal}
              </span>
            </div>

            <div className="relative z-10 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <span className="block text-[10px] text-white/50">Card Holder</span>
                <span className="block truncate text-xs font-semibold tracking-wider text-white uppercase">
                  {card.holderName}
                </span>
              </div>

              <div className="flex shrink-0 items-end gap-4 text-right">
                <div>
                  <span className="block text-[10px] text-white/50">Expiry</span>
                  <span className="font-vault-mono text-xs font-bold text-[#3DFFB5]">
                    {card.expiry}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-white/50">CVV</span>
                  <span className="font-vault-mono text-xs font-bold text-[#3DFFB5]">
                    {card.cvv}
                  </span>
                </div>
                {card.cardPin && (
                  <div>
                    <span className="block text-[10px] text-white/50">PIN</span>
                    <span className="font-vault-mono text-xs font-bold text-[#3DFFB5]">
                      {card.cardPin}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Copy buttons appear ONLY after real card details are revealed */}
      {revealed && (
        <div className="flex flex-wrap items-center gap-2">
          {copyActions.map((act) => {
            const isCopied = copiedKey === act.key;
            return (
              <button
                key={act.key}
                type="button"
                onClick={() => handleCopyField(act.key, act.value, act.copyLabel)}
                className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition duration-150 active:scale-95 whitespace-nowrap ${
                  isCopied
                    ? 'border-[#3DFFB5]/60 bg-[#3DFFB5]/15 text-[#3DFFB5]'
                    : 'border-white/[0.1] bg-white/[0.05] text-white/85 hover:border-white/25 hover:text-white'
                }`}
              >
                {isCopied ? (
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-white/50" />
                )}
                <span>{act.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
