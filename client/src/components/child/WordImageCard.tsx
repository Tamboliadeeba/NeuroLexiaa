/**
 * WordImageCard.tsx
 *
 * Shows a cartoon illustration of the completed word as a glass card overlay.
 *
 * Sequence:
 *   1. Card scales in with a pop animation (~500 ms).
 *   2. At ~300 ms in, caller speaks the word (controlled externally).
 *   3. Card stays for WORD_IMAGE_MS = 3000 ms after it fully appears.
 *   4. Card fades+scales out (~400 ms), then onClose fires.
 *
 * Props:
 *   imageKey   — concept key (e.g. "cup") or null → card is not shown.
 *   word       — the word string (shown as large label if SHOW_WORD_LABEL=true).
 *   isHindi    — true → use Devanagari font for the word label.
 *   onClose    — called after auto-close or early manual close.
 *   onSpeak    — called ~300 ms after mount so the parent can call speak().
 *   reduced    — prefers-reduced-motion: fade only, no pop/scale.
 *   theme      — 'default' | 'aurora' | 'void' (adjusts glass tint).
 */

import { useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';

export const WORD_IMAGE_MS = 3000;   // card visible duration (ms)
export const SHOW_WORD_LABEL = true; // show word text under image

const APPEAR_MS   = 500;  // scale-in duration
const DISMISS_MS  = 400;  // scale-out duration
const SPEAK_DELAY = 300;  // ms after mount to call onSpeak

interface WordImageCardProps {
  imageKey:  string | null;
  word:      string;
  isHindi:   boolean;
  onClose:   () => void;
  onSpeak:   () => void;
  reduced:   boolean;
  theme?:    'default' | 'aurora' | 'void';
}

export default function WordImageCard({
  imageKey,
  word,
  isHindi,
  onClose,
  onSpeak,
  reduced,
  theme = 'default',
}: WordImageCardProps) {
  const { t } = useTranslation('child');
  const closedRef  = useRef(false);
  const speakTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    if (speakTimer.current !== null) clearTimeout(speakTimer.current);
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    onClose();
  }, [onClose]);

  useEffect(() => {
    closedRef.current = false;

    // Speak after ~300 ms (card is scaling in)
    speakTimer.current = setTimeout(() => {
      onSpeak();
    }, SPEAK_DELAY);

    // Auto-close after APPEAR_MS + WORD_IMAGE_MS
    closeTimer.current = setTimeout(() => {
      close();
    }, APPEAR_MS + WORD_IMAGE_MS);

    // Pause when tab hidden
    function onVis() {
      if (document.hidden) {
        if (closeTimer.current !== null) clearTimeout(closeTimer.current);
      }
    }
    document.addEventListener('visibilitychange', onVis);

    return () => {
      if (speakTimer.current !== null) clearTimeout(speakTimer.current);
      if (closeTimer.current !== null) clearTimeout(closeTimer.current);
      document.removeEventListener('visibilitychange', onVis);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageKey, word]);

  // Keyboard: Escape or Enter closes the card
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' || e.key === 'Enter') close();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const imgSrc = imageKey ? `/word-images/${imageKey}.svg` : null;

  const glassColor = theme === 'void'
    ? 'rgba(30,10,60,0.82)'
    : theme === 'aurora'
    ? 'rgba(10,40,70,0.85)'
    : 'rgba(10,14,50,0.88)';

  const font = isHindi
    ? '"Noto Sans Devanagari", "Noto Sans", sans-serif'
    : '"OpenDyslexic", "Atkinson Hyperlegible", sans-serif';

  const variants = reduced
    ? {
        initial:  { opacity: 0 },
        animate:  { opacity: 1, transition: { duration: 0.3 } },
        exit:     { opacity: 0, transition: { duration: 0.3 } },
      }
    : {
        initial:  { opacity: 0, scale: 0.7 },
        animate:  { opacity: 1, scale: 1,   transition: { type: 'spring', stiffness: 380, damping: 26, duration: APPEAR_MS / 1000 } },
        exit:     { opacity: 0, scale: 0.85, transition: { duration: DISMISS_MS / 1000, ease: 'easeIn' } },
      };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={imageKey ? `Picture of ${imageKey}` : `Word: ${word}`}
      tabIndex={0}
      onClick={close}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') close(); }}
      style={{
        position: 'fixed', inset: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 120,
        background: 'rgba(0,0,0,0.45)',
        cursor: 'pointer',
        outline: 'none',
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: glassColor,
          border: '1.5px solid rgba(123,97,255,0.35)',
          borderRadius: '1.5rem',
          boxShadow: '0 0 48px rgba(123,97,255,0.35), 0 8px 32px rgba(0,0,0,0.6)',
          padding: '2rem 2rem 1.5rem',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem',
          maxWidth: 'min(88vw, 420px)',
          width: '100%',
          position: 'relative',
        }}
        variants={variants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        {/* Close / skip button (48px+) */}
        <button
          type="button"
          aria-label={t('aria_close_picture')}
          onClick={close}
          style={{
            position: 'absolute', top: '0.6rem', right: '0.6rem',
            width: 48, height: 48,
            background: 'rgba(255,255,255,0.12)', border: '1.5px solid rgba(255,255,255,0.2)',
            borderRadius: '50%', cursor: 'pointer', color: 'rgba(255,255,255,0.8)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.3rem', lineHeight: 1, fontWeight: 700,
          }}
        >
          &#x2715;
        </button>

        {/* Image — clipped square with consistent sizing */}
        {imgSrc && (
          <div
            style={{
              width: 'clamp(220px, 45vh, 320px)',
              height: 'clamp(220px, 45vh, 320px)',
              borderRadius: '1rem',
              overflow: 'hidden',
              background: 'rgba(255,255,255,0.04)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <img
              src={imgSrc}
              alt=""
              aria-hidden="true"
              style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
          </div>
        )}

        {/* Word label */}
        {SHOW_WORD_LABEL && (
          <div
            lang={isHindi ? 'hi' : undefined}
            style={{
              color: '#ffffff',
              fontSize: 'clamp(1.8rem, 6vmin, 2.6rem)',
              fontFamily: font,
              fontWeight: 700,
              letterSpacing: isHindi ? '0.02em' : '0.04em',
              textShadow: '0 2px 12px rgba(123,97,255,0.6)',
              textAlign: 'center',
              lineHeight: 1.25,
            }}
          >
            {word}
          </div>
        )}

        {/* Speaker icon to replay the word */}
        <button
          type="button"
          aria-label={`Say ${word} again`}
          onClick={(e) => { e.stopPropagation(); onSpeak(); }}
          style={{
            background: 'rgba(123,97,255,0.25)', border: '1.5px solid rgba(123,97,255,0.4)',
            borderRadius: '50%', width: 48, height: 48, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'rgba(255,255,255,0.85)',
          }}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
            <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>
          </svg>
        </button>
      </motion.div>
    </motion.div>
  );
}
