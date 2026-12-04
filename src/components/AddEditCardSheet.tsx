import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Trash2, X } from 'lucide-react';
import type { CardEntry, CardType } from '../types/vault';
import {
  NETWORK_STYLES,
  detectCardNetwork,
  formatCardNumber,
  formatExpiryInput,
  isValidLuhn,
  stripCardDigits,
} from '../lib/cards';
import { generateDummyCardData } from '../lib/disguise';
import { randomId } from '../lib/crypto';
import { NetworkBadge } from './VaultIcons';

interface AddEditCardSheetProps {
  open: boolean;
  card: CardEntry | null; // null = create new; non-null = read-only details + PIN-verified delete only
  defaultCardType: CardType;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onSave: (card: CardEntry) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

export const AddEditCardSheet: React.FC<AddEditCardSheetProps> = ({
  open,
  card,
  defaultCardType,
  onVerifyPin,
  onSave,
  onDelete,
  onClose,
}) => {
  const isExisting = Boolean(card);

  // Add new card form state
  const [cardType, setCardType] = useState<CardType>(defaultCardType);
  const [holderName, setHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [cardNumberRaw, setCardNumberRaw] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [cardPin, setCardPin] = useState('');
  const [remark, setRemark] = useState('');

  const [showCvv, setShowCvv] = useState(false);
  const [showCardPin, setShowCardPin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // PIN-verified delete state for existing card
  const [showDeletePin, setShowDeletePin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingDelete, setVerifyingDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCardType(defaultCardType);
    setHolderName('');
    setBankName('');
    setCardNumberRaw('');
    setExpiry('');
    setCvv('');
    setCardPin('');
    setRemark('');
    setShowCvv(false);
    setShowCardPin(false);
    setFormError(null);
    setShowDeletePin(false);
    setPinInput('');
    setPinError(null);
  }, [open, card, defaultCardType]);

  if (!open) return null;

  const detectedNetwork = detectCardNetwork(cardNumberRaw);
  const formattedNumber = formatCardNumber(cardNumberRaw, detectedNetwork);
  const showLuhnWarning = cardNumberRaw.length >= 12 && !isValidLuhn(cardNumberRaw);
  const maxCvvLen = NETWORK_STYLES[detectedNetwork]?.cvvLength ?? 4;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim()) {
      setFormError('Please enter the bank name.');
      return;
    }
    if (!holderName.trim()) {
      setFormError('Please enter the cardholder name.');
      return;
    }
    if (cardNumberRaw.length < 12) {
      setFormError('Please enter the full card number.');
      return;
    }
    if (expiry.length < 4) {
      setFormError('Please enter expiry in MM/YY format.');
      return;
    }
    if (cvv.length < 3) {
      setFormError('Please enter the CVV.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const now = Date.now();
      const network = detectCardNetwork(cardNumberRaw);
      const dummy = generateDummyCardData(network, cardNumberRaw);

      const nextCard: CardEntry = {
        id: randomId(),
        kind: 'card',
        cardType,
        holderName: holderName.trim(),
        bankName: bankName.trim(),
        cardNumber: cardNumberRaw,
        expiry: expiry.trim(),
        cvv: cvv.trim(),
        cardPin: cardPin.trim(),
        remark: remark.trim(),
        network,
        ...dummy,
        createdAt: now,
        updatedAt: now,
      };
      await onSave(nextCard);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save card.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteWithPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!card) return;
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
      await onDelete(card.id);
      onClose();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to delete card.');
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
        className="animate-sheet-up flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0D1016] shadow-2xl sm:rounded-3xl"
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1.5 w-11 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <h2 className="text-lg font-bold tracking-tight text-white">
            {isExisting ? 'Card Details' : 'New Card'}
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
          {isExisting && card ? (
            <div className="space-y-5 secret-area">
              {/* Read-only details — NEVER exposes real card number/expiry/CVV/PIN and has NO edit mode */}
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-white/45">Bank</p>
                    <p className="text-base font-semibold text-white">{card.bankName}</p>
                    <p className="text-xs text-white/50">
                      {card.cardType === 'credit' ? 'Credit Card' : 'Debit Card'}
                    </p>
                  </div>
                  <NetworkBadge network={card.network} compact />
                </div>

                <p className="mt-4 text-xs text-white/45">Cardholder Name</p>
                <p className="mt-0.5 text-sm font-semibold text-white uppercase">
                  {card.holderName}
                </p>

                <p className="mt-4 text-xs text-white/45">Card Number</p>
                <p className="mt-0.5 font-vault-mono text-sm text-white/45">
                  {formatCardNumber(card.dummyNumber, card.network)}
                </p>

                <div className="mt-4 flex gap-8">
                  <div>
                    <p className="text-xs text-white/45">Expiry</p>
                    <p className="mt-0.5 font-vault-mono text-sm text-white/45">
                      {card.dummyExpiry}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-white/45">CVV</p>
                    <p className="mt-0.5 font-vault-mono text-sm text-white/45">
                      {card.dummyCvv}
                    </p>
                  </div>
                </div>

                {card.remark && (
                  <>
                    <p className="mt-4 text-xs text-white/45">Notes</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-sm text-white/75">
                      {card.remark}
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
                  <span>Delete Card</span>
                </button>
              ) : (
                <form
                  onSubmit={handleConfirmDeleteWithPin}
                  className="space-y-3 rounded-2xl border border-[#FF4D6A]/30 bg-[#FF4D6A]/[0.06] p-4"
                >
                  <p className="text-xs font-medium text-white/80">
                    Enter your Master PIN to permanently delete this card:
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
                <label className="mb-1.5 block text-xs font-medium text-white/60">Card Type</label>
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-1">
                  {(['credit', 'debit'] as CardType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCardType(t)}
                      className={`min-h-[44px] rounded-xl text-sm font-semibold transition ${
                        cardType === t
                          ? 'bg-[#3DFFB5] text-[#07080B]'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      {t === 'credit' ? 'Credit Card' : 'Debit Card'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-white/60">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. HDFC, SBI, ICICI"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base text-white placeholder-white/30 outline-none focus:border-[#3DFFB5]/70"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-white/60">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    placeholder="Name printed on card"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base text-white placeholder-white/30 outline-none focus:border-[#3DFFB5]/70"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-white/60">Card Number</label>
                  {cardNumberRaw.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-white/50">{detectedNetwork}</span>
                      <NetworkBadge network={detectedNetwork} compact />
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formattedNumber}
                  onChange={(e) => setCardNumberRaw(stripCardDigits(e.target.value))}
                  placeholder="4532 0151 1283 0366"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 font-vault-mono text-base text-white placeholder-white/30 outline-none focus:border-[#3DFFB5]/70"
                />
                {showLuhnWarning && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>Card number failed checksum verification. Please double-check (you can still save).</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-white/60">Expiry</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={expiry}
                    onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                    placeholder="MM/YY"
                    maxLength={5}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-3 font-vault-mono text-base text-white placeholder-white/30 outline-none focus:border-[#3DFFB5]/70"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-white/60">CVV</label>
                  <div className="relative flex items-center">
                    <input
                      type={showCvv ? 'text' : 'password'}
                      inputMode="numeric"
                      value={cvv}
                      onChange={(e) =>
                        setCvv(e.target.value.replace(/\D/g, '').slice(0, Math.max(4, maxCvvLen)))
                      }
                      placeholder={maxCvvLen === 4 ? '1234' : '123'}
                      autoComplete="new-password"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-1p-ignore="true"
                      className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] pl-3 pr-9 font-vault-mono text-base text-white placeholder-white/30 outline-none focus:border-[#3DFFB5]/70"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCvv((v) => !v)}
                      aria-label={showCvv ? 'Hide CVV' : 'Show CVV'}
                      className="absolute right-0.5 flex h-10 w-9 items-center justify-center text-white/50 hover:text-white"
                    >
                      {showCvv ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-white/60">
                    PIN (Opt.)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showCardPin ? 'text' : 'password'}
                      inputMode="numeric"
                      value={cardPin}
                      onChange={(e) => setCardPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="4 digits"
                      autoComplete="new-password"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-1p-ignore="true"
                      className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.04] pl-3 pr-9 font-vault-mono text-base text-white placeholder-white/30 outline-none focus:border-[#3DFFB5]/70"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCardPin((v) => !v)}
                      aria-label={showCardPin ? 'Hide PIN' : 'Show PIN'}
                      className="absolute right-0.5 flex h-10 w-9 items-center justify-center text-white/50 hover:text-white"
                    >
                      {showCardPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-white/60">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="Billing cycle, credit limit, or remarks..."
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className="w-full resize-none rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 text-base text-white placeholder-white/30 outline-none focus:border-[#3DFFB5]/70"
                />
              </div>

              {formError && <p className="text-sm text-[#FF4D6A]">{formError}</p>}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex h-12 w-full items-center justify-center rounded-2xl bg-[#3DFFB5] text-base font-bold text-[#07080B] shadow-[0_0_24px_rgba(61,255,181,0.3)] transition active:scale-[0.98] disabled:opacity-50"
                >
                  {saving ? 'Encrypting...' : 'Save Card'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
