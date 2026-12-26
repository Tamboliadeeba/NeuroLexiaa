/**
 * ReadingText.tsx — Word-span display with floating highlight for Astrotales.
 *
 * Renders the sentence as individual word spans.  A single absolutely-positioned
 * highlight element animates between the bounding rects of each word so only
 * one DOM element moves instead of per-word re-renders.
 *
 * Props:
 *   words        — display words (from sentence.words)
 *   statuses     — per-word WordStatus from useLiveWordTracking
 *   activeIndex  — which word to highlight (pendingIndex / currentWordIdx)
 *   lang         — 'en' | 'hi'
 *   itemFont     — CSS font-family string
 *   pulsingWordIdx — index of word pulsing during correction playback (−1 = none)
 *
 * Highlight behaviour:
 *   - Active (current): cyan/blue glow box-shadow, soft bg, scale 1.05
 *   - Correct: deep green (#166534) + check SVG
 *   - Incorrect: deep red (#991b1b) + cross SVG
 *   - Unread: neutral muted
 *   - Transitions 250–350ms (transform, background, box-shadow)
 *   - scrollIntoView({ block:'center', behavior:'smooth' }) when word leaves viewport
 *   - prefers-reduced-motion: instant colour changes, no pulse ring
 *   - Single floating div animates between word rects (recalculated on resize/fontload)
 */

import { useEffect, useRef, useCallback } from 'react';
import type { WordStatus as BaseWordStatus } from '../../lib/wordAlignment';

// Extend WordStatus locally to add 'spoken' (confirmed but not yet final-scored)
export type WordStatus = BaseWordStatus | 'spoken';

// ─── Tiny SVG icons ───────────────────────────────────────────────────────────

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"
      style={{ verticalAlign: 'middle', marginLeft: 2, flexShrink: 0 }}>
      <path d="M2 6l3 3 5-5" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"
      style={{ verticalAlign: 'middle', marginLeft: 2, flexShrink: 0 }}>
      <path d="M3 3l6 6M9 3l-6 6" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

export interface ReadingTextProps {
  words: string[];
  statuses: WordStatus[];
  activeIndex: number;
  lang: 'en' | 'hi';
  itemFont: string;
  pulsingWordIdx?: number;
  /** Left-to-right sweep: words at index > sweepRevealIdx stay neutral (pre-reveal) */
  sweepRevealIdx?: number;
  reduced?: boolean;
}

// ─── Colour helpers ───────────────────────────────────────────────────────────

function bgForStatus(s: WordStatus): string {
  if (s === 'correct')   return '#166534'; // deep green — 7:1 on white
  if (s === 'incorrect') return '#991b1b'; // deep red   — 7:1 on white
  if (s === 'current')   return 'rgba(96,165,250,0.15)';
  if (s === 'spoken')    return 'rgba(0,194,255,0.18)'; // soft cyan — confirmed but not scored yet
  return 'transparent';
}

function colorForStatus(s: WordStatus): string {
  if (s === 'correct' || s === 'incorrect') return '#ffffff';
  if (s === 'current' || s === 'spoken') return '#93c5fd';
  return '#e2e8f0';
}

function borderForStatus(s: WordStatus): string {
  if (s === 'current') return '2px solid rgba(147,197,253,0.7)';
  return 'none';
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ReadingText({
  words,
  statuses,
  activeIndex,
  lang,
  itemFont,
  pulsingWordIdx = -1,
  sweepRevealIdx,
  reduced = false,
}: ReadingTextProps) {
  // Refs for each word span — used to position the floating highlight
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const containerRef = useRef<HTMLParagraphElement | null>(null);
  const highlightRef = useRef<HTMLDivElement | null>(null);

  // ── Position the floating highlight over the active word ─────────────────
  const positionHighlight = useCallback(() => {
    const hl = highlightRef.current;
    const container = containerRef.current;
    if (!hl || !container || activeIndex < 0 || activeIndex >= words.length) {
      if (hl) hl.style.opacity = '0';
      return;
    }
    const wordEl = wordRefs.current[activeIndex];
    if (!wordEl) { hl.style.opacity = '0'; return; }

    const containerRect = container.getBoundingClientRect();
    const wordRect = wordEl.getBoundingClientRect();

    // Position relative to the container
    const top = wordRect.top - containerRect.top + container.scrollTop;
    const left = wordRect.left - containerRect.left + container.scrollLeft;

    hl.style.top = `${top - 4}px`;
    hl.style.left = `${left - 6}px`;
    hl.style.width = `${wordRect.width + 12}px`;
    hl.style.height = `${wordRect.height + 8}px`;
    hl.style.opacity = '1';
  }, [activeIndex, words.length]);

  // Re-position on resize and font load
  useEffect(() => {
    positionHighlight();
    const ro = new ResizeObserver(positionHighlight);
    if (containerRef.current) ro.observe(containerRef.current);

    // Also reposition when fonts finish loading
    document.fonts?.ready.then(positionHighlight);

    window.addEventListener('resize', positionHighlight);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', positionHighlight);
    };
  }, [positionHighlight]);

  // ── scrollIntoView when active word leaves visible area ──────────────────
  useEffect(() => {
    if (activeIndex < 0 || activeIndex >= words.length) return;
    const wordEl = wordRefs.current[activeIndex];
    if (!wordEl) return;

    const rect = wordEl.getBoundingClientRect();
    const inView = rect.top >= 0 && rect.bottom <= window.innerHeight;
    if (!inView) {
      wordEl.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    }
  }, [activeIndex, words.length, reduced]);

  // ── Pulsing word scroll ───────────────────────────────────────────────────
  useEffect(() => {
    if (pulsingWordIdx < 0 || pulsingWordIdx >= words.length) return;
    wordRefs.current[pulsingWordIdx]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [pulsingWordIdx, words.length]);

  return (
    <p
      ref={containerRef}
      aria-live="polite"
      role="status"
      lang={lang === 'hi' ? 'hi' : undefined}
      style={{
        position: 'relative',
        fontSize: 'clamp(26px, 3.5vw, 40px)',
        fontWeight: 700,
        lineHeight: lang === 'hi' ? 2.0 : 1.85,
        wordSpacing: '0.18em',
        letterSpacing: '0.12em',
        color: '#e2e8f0',
        margin: 0,
        fontFamily: itemFont,
        background: 'rgba(5,7,26,0.72)',
        borderRadius: 16,
        padding: '18px 24px',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        border: '1px solid rgba(123,97,255,0.15)',
        userSelect: 'none',
      }}
    >
      {/* Floating highlight — one animated div for all words */}
      <div
        ref={highlightRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          borderRadius: 8,
          background: 'rgba(0,194,255,0.12)',
          boxShadow: '0 0 16px rgba(0,194,255,0.45), 0 0 4px rgba(147,197,253,0.5)',
          border: '1.5px solid rgba(0,194,255,0.45)',
          pointerEvents: 'none',
          opacity: 0,
          transition: reduced
            ? 'none'
            : 'top 280ms cubic-bezier(0.34,1.56,0.64,1), left 280ms cubic-bezier(0.34,1.56,0.64,1), width 250ms ease, height 250ms ease, opacity 200ms ease',
          zIndex: 0,
        }}
      />

      {/* Word spans */}
      {words.map((word, i) => {
        // If sweepRevealIdx is set, words beyond it stay neutral (pre-reveal)
        const rawStatus = statuses[i] ?? 'unread';
        const status: WordStatus = sweepRevealIdx !== undefined && i > sweepRevealIdx
          ? 'unread'
          : rawStatus;
        const isPulsing = i === pulsingWordIdx;
        const bg = bgForStatus(status);
        const color = colorForStatus(status);
        const borderBottom = borderForStatus(status);

        return (
          <span key={i} style={{ display: 'inline', position: 'relative', zIndex: 1 }}>
            <span
              ref={(el) => { wordRefs.current[i] = el; }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: status === 'correct' || status === 'incorrect' || status === 'spoken' ? '2px 5px' : '2px 1px',
                borderRadius: 6,
                background: bg,
                color,
                borderBottom: borderBottom as any,
                fontFamily: itemFont,
                fontWeight: 700,
                fontSize: 'inherit',
                lineHeight: 'inherit',
                whiteSpace: 'pre',
                transform: isPulsing && !reduced ? 'scale(1.15)' : 'scale(1)',
                transition: reduced
                  ? 'none'
                  : 'background 0.28s ease, color 0.28s ease, transform 0.22s ease',
              }}
              lang={lang === 'hi' ? 'hi' : undefined}
            >
              {word}
              {status === 'correct'    && <CheckIcon />}
              {status === 'incorrect'  && <CrossIcon />}
            </span>
            {i < words.length - 1 ? ' ' : ''}
          </span>
        );
      })}

      {/* Pulsing ring styles + reduced-motion override */}
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          .at-reading-highlight { transition: none !important; }
        }
      `}</style>
    </p>
  );
}
