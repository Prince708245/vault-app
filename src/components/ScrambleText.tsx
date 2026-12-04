import React, { useEffect, useRef, useState } from 'react';

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789#@$%&*';

interface ScrambleTextProps {
  text: string;
  durationMs?: number;
  className?: string;
}

/**
 * Scrambles characters randomly for ~400ms and settles smoothly left-to-right into `text`.
 * Respects `prefers-reduced-motion`.
 */
export const ScrambleText: React.FC<ScrambleTextProps> = ({
  text,
  durationMs = 400,
  className = '',
}) => {
  const [display, setDisplay] = useState(text);
  const prevTextRef = useRef(text);

  useEffect(() => {
    if (prevTextRef.current === text) return;
    prevTextRef.current = text;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || durationMs <= 0) {
      setDisplay(text);
      return;
    }

    let frameId: number;
    const start = performance.now();

    const animate = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const lockedCount = Math.floor(t * text.length);

      let next = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ' || ch === '/' || i < lockedCount) {
          next += ch;
        } else {
          next += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
      }

      setDisplay(next);
      if (t < 1) {
        frameId = requestAnimationFrame(animate);
      } else {
        setDisplay(text);
      }
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [text, durationMs]);

  return <span className={className}>{display}</span>;
};
