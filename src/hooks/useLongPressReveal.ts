import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export const LONG_PRESS_DURATION_MS = 5000;
export const REVEAL_PERSIST_MS = 30_000;
const MAX_MOVE_TOLERANCE_PX = 20;

interface UseLongPressRevealOptions {
  durationMs?: number;
  persistMs?: number;
  onRevealComplete?: () => void;
  disabled?: boolean;
}

/**
 * Silent stealth 5-second press-and-hold reveal controller:
 * - Zero visible progress, highlight, or animation while holding.
 * - Releasing early cancels the timer silently.
 * - Once 5 seconds elapse, reveals the real values and keeps them visible
 *   for 30 seconds (does NOT hide on finger release), then automatically hides.
 */
export function useLongPressReveal({
  durationMs = LONG_PRESS_DURATION_MS,
  persistMs = REVEAL_PERSIST_MS,
  onRevealComplete,
  disabled = false,
}: UseLongPressRevealOptions = {}) {
  const [revealed, setRevealed] = useState(false);

  const holdTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const onRevealCompleteRef = useRef(onRevealComplete);
  onRevealCompleteRef.current = onRevealComplete;

  const cancelPendingHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  const hideNow = useCallback(() => {
    cancelPendingHold();
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setRevealed(false);
  }, [cancelPendingHold]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }

      cancelPendingHold();
      startPosRef.current = { x: e.clientX, y: e.clientY };

      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        startPosRef.current = null;
        setRevealed(true);

        try {
          navigator.vibrate?.(15);
        } catch {
          // ignore
        }

        onRevealCompleteRef.current?.();

        if (hideTimerRef.current !== null) {
          window.clearTimeout(hideTimerRef.current);
        }
        hideTimerRef.current = window.setTimeout(() => {
          hideTimerRef.current = null;
          setRevealed(false);
        }, persistMs);
      }, durationMs);
    },
    [disabled, durationMs, persistMs, cancelPendingHold]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!startPosRef.current) return;
      const dx = e.clientX - startPosRef.current.x;
      const dy = e.clientY - startPosRef.current.y;
      if (Math.hypot(dx, dy) > MAX_MOVE_TOLERANCE_PX) {
        cancelPendingHold();
      }
    },
    [cancelPendingHold]
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      // Only cancel an unfinished hold; if already revealed, keep visible for the 30s window.
      cancelPendingHold();
    },
    [cancelPendingHold]
  );

  const onPointerCancel = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      cancelPendingHold();
    },
    [cancelPendingHold]
  );

  const onContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  return {
    revealed,
    hideNow,
    bind: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onContextMenu,
    },
  };
}
