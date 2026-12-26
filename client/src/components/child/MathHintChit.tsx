/**
 * MathHintChit.tsx
 *
 * A small, playful paper-chit pop-up that shows a child-friendly clue for a
 * Math Mission question.  Used by both Numbers mode (MathMission.tsx) and
 * Story mode (StoryMode.tsx).
 *
 * Props
 * -----
 *   answer        — the correct numeric answer for the current question
 *   lang          — 'en' | 'hi'
 *   hintsUsed     — how many hints the child has already used this question
 *   maxHints      — max hints allowed per question (default 2)
 *   onOpen        — called when the chit opens (parent increments hintsUsed,
 *                   triggers guide speech)
 *   onClose       — called when the × button is tapped
 *   reduced       — prefers-reduced-motion flag
 *
 * The button itself and the chit are returned together so the parent only
 * needs a single import.
 *
 * Reward limitation
 * -----------------
 * When hintsUsed >= maxHints the button is disabled and labelled "No more hints".
 * The chit cannot be opened again for that question.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

// ─── Hint text generation ─────────────────────────────────────────────────────

/**
 * Build a child-friendly clue sentence for the given answer.
 * 8 rotating templates keyed on (answer % 8) so different answers get
 * different wording.  None of the templates say the answer directly.
 */
function buildHintText(answer: number, lang: 'en' | 'hi'): string {
  if (lang === 'hi') {
    const hiHints: Record<number, string> = {
      0: `मैं वह संख्या हूँ जो ${answer + 1} से ठीक पहले आती है। क्या तुम मुझे पहचान सकते हो?`,
      1: `अगर तुम्हारे पास ${answer - 1} तारे हैं और एक और मिले, तो कितने होंगे? वही जवाब है!`,
      2: `मैं ${answer * 2} से आधी हूँ। मैं कौन हूँ?`,
      3: `मुझे ${answer - 1} और ${answer + 1} के बीच ढूँढो। मैं बीच में हूँ!`,
      4: `अगर तुम ${answer + 2} से दो हटाओ, तो मैं बचती हूँ। क्या तुम जानते हो मैं कौन हूँ?`,
      5: `मैं ${answer + 1} से एक कम हूँ। मैं कौन हूँ?`,
      6: `${answer + 3} ग्रहों में से 3 उड़ जाएँ, तो कितने बचेंगे? वही जवाब है!`,
      7: `मेरे दोनों तरफ ${answer - 1} और ${answer + 1} हैं। मैं बीच में छुपी हूँ!`,
    };
    return hiHints[answer % 8] ?? `जवाब ${answer + 1} से एक कम है!`;
  }

  const enHints: Record<number, string> = {
    0: `I am the number that comes just before ${answer + 1}. Can you guess me?`,
    1: `If you have ${answer - 1} stars and find one more, how many do you have? That is the answer!`,
    2: `I am half of ${answer * 2}. What number am I?`,
    3: `Look between ${answer - 1} and ${answer + 1} on the number line. I am right in the middle!`,
    4: `If you take away 2 from ${answer + 2}, what is left? That is me!`,
    5: `I am one less than ${answer + 1}. Who am I?`,
    6: `${answer + 3} rockets minus 3 rockets equals me. Blast off and find the answer!`,
    7: `My neighbours are ${answer - 1} and ${answer + 1}. I am hiding right in between!`,
  };
  return enHints[answer % 8] ?? `The answer is one less than ${answer + 1}!`;
}

// ─── CSS keyframe injection (one-time) ────────────────────────────────────────

const BULB_STYLE_ID = 'math-hint-bulb-style';
if (typeof document !== 'undefined' && !document.getElementById(BULB_STYLE_ID)) {
  const s = document.createElement('style');
  s.id = BULB_STYLE_ID;
  s.textContent = `
    @keyframes _bulbPulse {
      0%,100% { filter: drop-shadow(0 0 4px #f59e0b88); }
      50%      { filter: drop-shadow(0 0 10px #f59e0bcc); }
    }
    @keyframes _bulbNudge {
      0%,100% { filter: drop-shadow(0 0 6px #fbbf24cc); }
      50%      { filter: drop-shadow(0 0 16px #fbbf24ff); }
    }
    .hint-bulb-wrap { animation: _bulbPulse 1.8s ease-in-out infinite; }
    .hint-bulb-wrap.nudge { animation: _bulbNudge 1.2s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) {
      .hint-bulb-wrap, .hint-bulb-wrap.nudge { animation: none !important; }
    }
    .hint-bulb-btn:focus-visible { outline: 3px solid #f59e0b; outline-offset: 3px; }
    .hint-bulb-btn:hover:not(:disabled) .hint-bulb-wrap { filter: drop-shadow(0 0 14px #f59e0bdd); }
  `;
  document.head.appendChild(s);
}

// ─── Glowing bulb SVG ─────────────────────────────────────────────────────────

/** Full glowing light-bulb icon for the top-bar button. */
function BulbIcon({ exhausted }: { exhausted: boolean }) {
  const fill = exhausted ? '#64748b' : '#f59e0b';
  const glow = exhausted ? 'none' : 'url(#bhg)';
  return (
    <svg width="28" height="30" viewBox="0 0 28 30" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="bhg" cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="60%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bfil" cx="50%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="100%" stopColor="#f59e0b" />
        </radialGradient>
      </defs>
      {/* Outer glow halo */}
      {!exhausted && (
        <ellipse cx="14" cy="13" rx="11" ry="11" fill={glow} opacity="0.35" />
      )}
      {/* Bulb globe */}
      <path
        d="M14 3 C8.48 3 4 7.48 4 13 C4 16.62 5.94 19.8 8.84 21.5 L9 22 L9 23 C9 23.55 9.45 24 10 24 L18 24 C18.55 24 19 23.55 19 23 L19 22 L19.16 21.5 C22.06 19.8 24 16.62 24 13 C24 7.48 19.52 3 14 3 Z"
        fill={exhausted ? '#374151' : 'url(#bfil)'}
        stroke={fill}
        strokeWidth="1.2"
      />
      {/* Filament lines */}
      <line x1="11" y1="16" x2="11" y2="21" stroke={exhausted ? '#4b5563' : '#fde68a'} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="14" y1="15" x2="14" y2="21" stroke={exhausted ? '#4b5563' : '#fef3c7'} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="17" y1="16" x2="17" y2="21" stroke={exhausted ? '#4b5563' : '#fde68a'} strokeWidth="1.4" strokeLinecap="round" />
      {/* Base collar */}
      <rect x="9.5" y="24" width="9" height="2" rx="1" fill={fill} opacity="0.7" />
      <rect x="10.5" y="26" width="7" height="1.5" rx="0.75" fill={fill} opacity="0.5" />
    </svg>
  );
}

/** Small lightbulb for the chit title row (unchanged appearance). */
function LightbulbIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true">
      <path d="M9 21h6" />
      <path d="M12 3a6 6 0 0 1 6 6c0 2.22-1.2 4.16-3 5.2V17H9v-2.8C7.2 13.16 6 11.22 6 9a6 6 0 0 1 6-6z" />
    </svg>
  );
}

// ─── Standalone bulb trigger button (exported for top-bar use) ───────────────

export interface HintBulbTriggerProps {
  hintsUsed: number;
  maxHints?: number;
  isOpen: boolean;
  onOpen: () => void;
  reduced?: boolean;
  nudge?: boolean;
  onFocusHint?: () => void;
  /** i18n function from the parent — avoid a second useTranslation call. */
  ariaLabelHint: string;
  ariaLabelLimit: string;
}

/** Icon-only glowing bulb button. Can be placed anywhere — top bar or inline. */
export function HintBulbTrigger({
  hintsUsed,
  maxHints = 2,
  isOpen,
  onOpen,
  reduced = false,
  nudge = false,
  onFocusHint,
  ariaLabelHint,
  ariaLabelLimit,
}: HintBulbTriggerProps) {
  const exhausted = hintsUsed >= maxHints;
  const ariaLabel = exhausted ? ariaLabelLimit : ariaLabelHint;
  return (
    <button
      type="button"
      className="hint-bulb-btn"
      onClick={exhausted ? undefined : onOpen}
      disabled={exhausted}
      aria-label={ariaLabel}
      aria-expanded={isOpen}
      title={ariaLabel}
      onFocus={onFocusHint}
      onMouseEnter={onFocusHint}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        background: exhausted
          ? 'rgba(100,100,120,0.15)'
          : (nudge ? 'rgba(251,191,36,0.2)' : 'rgba(245,158,11,0.12)'),
        border: `1.5px solid ${exhausted ? 'rgba(100,100,120,0.3)' : (nudge ? 'rgba(251,191,36,0.7)' : 'rgba(245,158,11,0.45)')}`,
        borderRadius: '50%',
        cursor: exhausted ? 'not-allowed' : 'pointer',
        minWidth: 'var(--game-nav, 64px)',
        minHeight: 'var(--game-nav, 64px)',
        touchAction: 'manipulation',
        opacity: exhausted ? 0.5 : 1,
        transition: 'border-color 0.25s, background 0.25s, opacity 0.2s',
        outline: 'none',
      }}
    >
      <span
        className={`hint-bulb-wrap${nudge && !exhausted && !reduced ? ' nudge' : ''}`}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <BulbIcon exhausted={exhausted} />
      </span>
      <span style={{ display: 'flex', gap: 3, marginTop: 1 }} aria-hidden="true">
        {Array.from({ length: maxHints }, (_, i) => (
          <span key={i} style={{
            width: 5, height: 5, borderRadius: '50%',
            background: i < hintsUsed ? '#f59e0b' : 'rgba(245,158,11,0.22)',
            display: 'inline-block', transition: 'background 0.2s',
          }} />
        ))}
      </span>
    </button>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export interface MathHintChitProps {
  answer: number;
  lang: 'en' | 'hi';
  hintsUsed: number;
  maxHints?: number;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  reduced?: boolean;
  /** When true the bulb glows more brightly (child has been wrong ≥2 times). */
  nudge?: boolean;
  /** Called when the button is focused or hovered — parent speaks "Hint". */
  onFocusHint?: () => void;
}

export default function MathHintChit({
  answer,
  lang,
  hintsUsed,
  maxHints = 2,
  isOpen,
  onOpen,
  onClose,
  reduced = false,
  nudge = false,
  onFocusHint,
}: MathHintChitProps) {
  const { t } = useTranslation('child');
  const exhausted = hintsUsed >= maxHints;
  const hintText = buildHintText(answer, lang);
  const isHindi = lang === 'hi';

  return (
    <>
      {/* ── Hint trigger button (icon only, glowing bulb) ────────────────── */}
      <HintBulbTrigger
        hintsUsed={hintsUsed}
        maxHints={maxHints}
        isOpen={isOpen}
        onOpen={onOpen}
        reduced={reduced}
        nudge={nudge}
        onFocusHint={onFocusHint}
        ariaLabelHint={t('math_hint_button')}
        ariaLabelLimit={t('math_hint_limit')}
      />

      {/* ── Chit pop-up ──────────────────────────────────────────────────── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="hint-chit"
            role="dialog"
            aria-modal="false"
            aria-label={t('math_hint_title')}
            initial={{ opacity: 0, scale: 0.88, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.88, y: 8 }}
            transition={{ duration: reduced ? 0 : 0.2, type: 'spring', stiffness: 380, damping: 26 }}
            style={{
              /* Paper chit appearance */
              position: 'relative',
              background: 'linear-gradient(145deg, #fffde7 0%, #fff9c4 100%)',
              borderRadius: 16,
              border: '2px solid #f59e0b',
              padding: '14px 16px 14px 16px',
              maxWidth: 320,
              width: '92%',
              boxShadow: '0 6px 28px rgba(245,158,11,0.22), 0 2px 8px rgba(0,0,0,0.18)',
              /* Slight rotation for hand-written chit feel */
              transform: reduced ? 'none' : 'rotate(-1deg)',
              /* Torn-paper top edge via border-radius variation */
              borderTopLeftRadius: 18,
              borderTopRightRadius: 12,
            }}
          >
            {/* Decorative pin */}
            <div aria-hidden="true" style={{
              position: 'absolute', top: -8, left: '50%', transform: 'translateX(-50%)',
              width: 16, height: 16, borderRadius: '50%',
              background: '#ef4444', border: '2px solid #b91c1c',
              boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
            }} />

            {/* Title row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginTop: 4 }}>
              <span style={{
                display: 'flex', alignItems: 'center', gap: 5,
                fontSize: 13, fontWeight: 800, color: '#92400e', letterSpacing: 0.5,
                textTransform: 'uppercase',
                fontFamily: isHindi ? '"Noto Sans Devanagari", "Noto Sans", sans-serif' : undefined,
              }}
                lang={isHindi ? 'hi' : undefined}>
                <LightbulbIcon />
                {t('math_hint_title')}
              </span>

              {/* Close button */}
              <button
                type="button"
                onClick={onClose}
                aria-label={t('math_hint_close')}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: '#92400e', padding: 4, lineHeight: 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  borderRadius: 6,
                  minWidth: 28, minHeight: 28,
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M3 3l10 10M13 3l-10 10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            {/* Divider line (like a ruled notebook) */}
            <div style={{ height: 1, background: 'rgba(245,158,11,0.35)', marginBottom: 10 }} />

            {/* Hint text */}
            <p
              style={{
                margin: 0,
                fontSize: 'clamp(14px, 2vw, 16px)',
                lineHeight: 1.65,
                color: '#1c1917',
                fontWeight: 600,
                fontFamily: isHindi
                  ? '"Noto Sans Devanagari", "Noto Sans", sans-serif'
                  : '"OpenDyslexic", "Atkinson Hyperlegible", sans-serif',
              }}
              lang={isHindi ? 'hi' : undefined}
            >
              {hintText}
            </p>

            {/* Hint count indicator */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8, gap: 4 }} aria-hidden="true">
              {Array.from({ length: maxHints }, (_, i) => (
                <span
                  key={i}
                  style={{
                    width: 7, height: 7, borderRadius: '50%',
                    background: i < hintsUsed ? '#f59e0b' : 'rgba(245,158,11,0.25)',
                    display: 'inline-block',
                  }}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
