/**
 * EchoGalaxy.tsx — Phase 9: Phoneme practice game.
 *
 * Modes (selectable at entry):
 *  - "Speak": original speak-aloud mode (unchanged).
 *  - "Bubbles": new Sound Bubbles tap mode (EchoGalaxyBubbles.tsx).
 *
 * This file is the entry point and owns the mode selection screen.
 * Each mode's level progress is stored separately so they advance independently.
 *
 * Speak mode flow:
 *  1. Guide speaks a letter name or word via TTS; large text displayed.
 *  2. Child taps the big mic button and repeats it.
 *  3. STT checks up to 5 alternatives via checkMatch().
 *  4. Correct → celebrate mood + star burst + advance.
 *     Incorrect (up to 3 tries) → oops mood + guide re-speaks item.
 *     After 3 tries → kind skip (logged skipped, never shown as failure).
 *  5. Fallback: if SpeechRecognition unsupported or errors → "I said it" button.
 *  6. Override PIN: small lock icon (only if parent set a PIN) → POST verify-override-pin.
 *  7. Level complete → POST /api/child/sessions, advance progress.
 *
 * Phases (per language):
 *   EN: phase 1 = 26 letters, phase 2 = 20 words, phase 3 = 10 words
 *   HI: phase 1 = 13 aksharas, phase 2 = 15 words, phase 3 = 8 words
 *
 * Difficulty: streak >= 5 → difficulty increases (future: may re-order remaining items
 *   to prefer confusable pairs). Current implementation: tracked in metadata.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
// crypto.randomUUID() is available in all modern browsers and in Vite's node target.
// No third-party package needed.
function uuidv4(): string {
  return crypto.randomUUID();
}

import { StarBackground } from '../../../components/common';
import CharacterAvatar from '../../../components/child/characters/CharacterAvatar';
import { MicIcon, SpeakerIcon, LockIcon, StarIcon } from '../../../components/common/icons';
import { useSpeechSynthesis } from '../../../hooks/useSpeechSynthesis';
import { useSpeechRecognition } from '../../../hooks/useSpeechRecognition';
import { checkMatch, type ConfusableEntry } from '../../../lib/matchingUtils';
import { useChildStore } from '../../../store/childStore';
import { useGameStore } from '../../../store/gameStore';
import { api } from '../../../services/api';
import type { CharacterMood } from '../../../components/child/characters/AstroSvg';
import EchoGalaxyBubbles from './EchoGalaxyBubbles';
import LevelRewardStars from '../../../components/child/LevelRewardStars';
import StarVault from '../../../components/child/StarVault';
import { stopWinSong, playCorrectLetter, stopCorrectLetter } from '../../../services/soundService';
import { buildRows } from '../../../lib/letterGrid';

import enContent from '../../../content/en/echo_galaxy.json';
import hiContent from '../../../content/hi/echo_galaxy.json';

// ─── Mode selection ───────────────────────────────────────────────────────────
type EchoMode = 'speak' | 'bubbles';

// ─── Content types ─────────────────────────────────────────────────────────

interface ContentItem {
  target: string;
  accepted: string[];
  confusable: ConfusableEntry[];
  phoneme_category: string | null;
  char_length?: number;       // English
  akshara_length?: number;    // Hindi
}

// ─── Game state ─────────────────────────────────────────────────────────────

type GamePhase = 1 | 2 | 3;

interface ItemState {
  idx: number;
  tries: number;        // 0–3; on 3 → skip
  replayCount: number;
}

interface SessionStats {
  client_session_id: string;
  started_at: string;
  verified_attempts: number;
  verified_correct: number;
  self_reported_count: number;
  skipped_count: number;
  errors: Record<string, number>;    // phoneme_category → count
  match_methods: Record<string, number>; // method → count
  replay_count: number;
  streak: number;
  maxStreak: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getItems(lang: 'en' | 'hi', phase: GamePhase): ContentItem[] {
  if (lang === 'en') {
    if (phase === 1) return (enContent as any).phase1_letters as ContentItem[];
    if (phase === 2) return (enContent as any).phase2_words as ContentItem[];
    return (enContent as any).phase3_words as ContentItem[];
  } else {
    if (phase === 1) return (hiContent as any).phase1_aksharas as ContentItem[];
    if (phase === 2) return (hiContent as any).phase2_words as ContentItem[];
    return (hiContent as any).phase3_words as ContentItem[];
  }
}

function getPhaseTitle(t: (k: string) => string, phase: GamePhase): string {
  return phase === 1
    ? t('echo_phase1_title')
    : phase === 2
      ? t('echo_phase2_title')
      : t('echo_phase3_title');
}

function charLengthFor(item: ContentItem, lang: 'en' | 'hi'): number {
  if (lang === 'en') return item.char_length ?? item.target.length;
  // Hindi: akshara_length; if < 3 → no Levenshtein; pass as-is (checkMatch uses >= 5 threshold)
  // We map akshara_length: 3+ → 5 so Levenshtein applies; < 3 → 1 (exact only)
  const al = item.akshara_length ?? 1;
  return al >= 3 ? 5 : 1;
}

/** Resolve the initial phase from child_game_progress */
function resolveStartPhase(
  progress: { game_type: string; phase: number }[],
): GamePhase {
  const rec = progress.find((p) => p.game_type === 'echo_galaxy');
  const ph = rec?.phase ?? 1;
  if (ph >= 3) return 3;
  if (ph === 2) return 2;
  return 1;
}

// ─── Sub-components ──────────────────────────────────────────────────────────

/** Pulsing ring shown while mic is active. Uses CSS animation; respects prefers-reduced-motion. */
function ListeningRing() {
  return (
    <div
      aria-hidden="true"
      style={{ position: 'absolute', inset: '-12px', borderRadius: '50%', pointerEvents: 'none' }}
    >
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <circle
          cx="50" cy="50" r="47"
          fill="none"
          stroke="rgba(0,194,255,0.55)"
          strokeWidth="3"
          style={{
            animation: 'echo-pulse 1.4s ease-in-out infinite',
          }}
        />
      </svg>
      <style>{`
        @keyframes echo-pulse {
          0%,100% { opacity: 0.3; r: 44px; }
          50% { opacity: 1; r: 47px; }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes echo-pulse { 0%,100% { opacity: 0.5; } }
        }
      `}</style>
    </div>
  );
}

/** Star burst celebration — 5 rays emanating from centre. */
function StarBurst({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="starburst"
          initial={{ scale: 0, opacity: 1 }}
          animate={{ scale: 1.6, opacity: 0 }}
          exit={{}}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 10,
          }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 80 80" width="120" height="120">
            {[0, 72, 144, 216, 288].map((deg, i) => (
              <line
                key={i}
                x1="40" y1="40"
                x2={40 + 36 * Math.cos((deg * Math.PI) / 180)}
                y2={40 + 36 * Math.sin((deg * Math.PI) / 180)}
                stroke="#ffd700"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            ))}
            <circle cx="40" cy="40" r="6" fill="#ffd700" />
          </svg>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Letter Progress Grid ─────────────────────────────────────────────────────

type BoxState = 'pending' | 'current' | 'done' | 'skipped';

interface LetterProgressGridProps {
  /** All content items for the current phase (in order). */
  items: { target: string }[];
  /** Index of the currently active item. */
  currentIdx: number;
  /** Indices that have been verified correct. */
  completedIdxs: ReadonlySet<number>;
  /** Indices that were skipped or self-reported (neutral dot, not green). */
  skippedIdxs: ReadonlySet<number>;
  lang: 'en' | 'hi';
  itemFont: string;
  /** i18n t function (passed in so the component is pure). */
  t: (key: string, opts?: Record<string, unknown>) => string;
  /** Polite live-region announcement for the latest completed item. */
  latestCompleted: string | null;
}

function LetterProgressGrid({
  items,
  currentIdx,
  completedIdxs,
  skippedIdxs,
  lang,
  itemFont,
  t,
  latestCompleted,
}: LetterProgressGridProps) {
  if (items.length === 0) return null;

  const rows = buildRows(items.length, 10);

  // Display label for each item — uppercase EN phase-1 letters, others as-is
  function displayLabel(item: { target: string }, idx: number): string {
    void idx;
    // Phase 1 EN: single ASCII letter → uppercase
    if (lang === 'en' && item.target.length === 1 && /^[a-z]$/i.test(item.target)) {
      return item.target.toUpperCase();
    }
    return item.target;
  }

  let itemIdx = 0;

  return (
    <>
      {/* Hidden live region for screen-reader announcements */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        style={{
          position: 'absolute',
          width: 1, height: 1,
          overflow: 'hidden',
          clip: 'rect(0,0,0,0)',
          whiteSpace: 'nowrap',
        }}
        lang={lang === 'hi' ? 'hi' : undefined}
      >
        {latestCompleted ?? ''}
      </div>

      {/* Grid panel */}
      <div
        role="list"
        aria-label={t('echo_phase1_title')}
        style={{
          width: '100%',
          maxWidth: 680,
          margin: '0 auto',
          padding: 'clamp(6px, 1.2vw, 12px)',
          background: 'rgba(13,16,53,0.55)',
          border: '1px solid rgba(123,97,255,0.22)',
          borderRadius: '0.875rem',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'clamp(4px, 0.8vw, 10px)',
          flexShrink: 0,
        }}
      >
        {rows.map((rowCount, rowIdx) => {
          const rowItems: { item: { target: string }; absIdx: number }[] = [];
          for (let c = 0; c < rowCount; c++) {
            rowItems.push({ item: items[itemIdx], absIdx: itemIdx });
            itemIdx++;
          }
          const isLastRow = rowIdx === rows.length - 1 && rowCount < 10;

          return (
            <div
              key={rowIdx}
              style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: isLastRow ? 'center' : 'center',
                gap: 'clamp(4px, 0.8vw, 10px)',
                flexWrap: 'nowrap',
              }}
            >
              {rowItems.map(({ item, absIdx }) => {
                let state: BoxState = 'pending';
                if (completedIdxs.has(absIdx)) state = 'done';
                else if (skippedIdxs.has(absIdx)) state = 'skipped';
                else if (absIdx === currentIdx) state = 'current';

                const label = displayLabel(item, absIdx);

                // Aria label
                let ariaLabel: string;
                if (state === 'done') ariaLabel = t('echo_grid_done', { item: label });
                else if (state === 'current') ariaLabel = t('echo_grid_current', { item: label });
                else if (state === 'skipped') ariaLabel = t('echo_grid_skipped', { item: label });
                else ariaLabel = t('echo_grid_pending', { item: label });

                return (
                  <GridBox
                    key={absIdx}
                    label={label}
                    state={state}
                    ariaLabel={ariaLabel}
                    lang={lang}
                    itemFont={itemFont}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      <style>{`
        @keyframes eg-grid-pop {
          0%   { transform: scale(1);    }
          35%  { transform: scale(1.22); }
          65%  { transform: scale(0.94); }
          100% { transform: scale(1);    }
        }
        @keyframes eg-grid-pulse {
          0%, 100% { box-shadow: 0 0 0 2px rgba(0,194,255,0.5); }
          50%       { box-shadow: 0 0 0 4px rgba(0,194,255,0.9); }
        }
        @media (prefers-reduced-motion: reduce) {
          .eg-box-done    { animation: none !important; }
          .eg-box-current { animation: none !important; }
        }
      `}</style>
    </>
  );
}

interface GridBoxProps {
  label: string;
  state: BoxState;
  ariaLabel: string;
  lang: 'en' | 'hi';
  itemFont: string;
}

function GridBox({ label, state, ariaLabel, lang, itemFont }: GridBoxProps) {
  const isDone    = state === 'done';
  const isCurrent = state === 'current';
  const isSkipped = state === 'skipped';

  // Box size: clamp between phone (30px) and desktop (64px)
  const boxSize = 'clamp(30px, 5.5vw, 64px)';
  // Font size: clamp to fit, never below 14px, never above 28px
  const fontSize = 'clamp(14px, 3.2vw, 26px)';

  let background: string;
  let border: string;
  let animation: string | undefined;

  if (isDone) {
    background = 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)';
    border = '1.5px solid rgba(74,222,128,0.6)';
    animation = 'eg-grid-pop 0.65s ease-out';
  } else if (isCurrent) {
    background = 'rgba(13,16,53,0.7)';
    border = '2px solid rgba(0,194,255,0.85)';
    animation = 'eg-grid-pulse 0.7s ease-in-out infinite';
  } else if (isSkipped) {
    background = 'rgba(13,16,53,0.55)';
    border = '1.5px solid rgba(123,97,255,0.25)';
    animation = undefined;
  } else {
    // pending
    background = 'rgba(13,16,53,0.55)';
    border = '1.5px solid rgba(123,97,255,0.3)';
    animation = undefined;
  }

  return (
    <div
      role="listitem"
      aria-label={ariaLabel}
      className={isDone ? 'eg-box-done' : isCurrent ? 'eg-box-current' : ''}
      lang={lang === 'hi' ? 'hi' : undefined}
      style={{
        position: 'relative',
        width: boxSize,
        height: boxSize,
        flexShrink: 0,
        borderRadius: 'clamp(4px, 0.8vw, 8px)',
        background,
        border,
        animation,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'visible',
      }}
    >
      {/* Letter / word text */}
      <span
        style={{
          fontSize,
          fontWeight: 700,
          fontFamily: itemFont,
          color: isDone ? '#fff' : 'rgba(255,255,255,0.9)',
          lineHeight: 1,
          userSelect: 'none',
          letterSpacing: lang === 'hi' ? '0.01em' : '0.04em',
        }}
        aria-hidden="true"
      >
        {label}
      </span>

      {/* Done: checkmark SVG in top-right corner */}
      {isDone && (
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 'clamp(-4px, -0.5vw, -3px)',
            right: 'clamp(-4px, -0.5vw, -3px)',
            width: 'clamp(12px, 1.8vw, 20px)',
            height: 'clamp(12px, 1.8vw, 20px)',
            background: '#15803d',
            borderRadius: '50%',
            border: '1.5px solid rgba(74,222,128,0.8)',
          }}
        >
          <polyline
            points="4,10 8,14 16,6"
            fill="none"
            stroke="#86efac"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Skipped: tiny neutral dot in top-right corner */}
      {isSkipped && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 'clamp(-3px, -0.4vw, -2px)',
            right: 'clamp(-3px, -0.4vw, -2px)',
            width: 'clamp(7px, 1vw, 10px)',
            height: 'clamp(7px, 1vw, 10px)',
            borderRadius: '50%',
            background: 'rgba(156,163,175,0.7)',
            border: '1px solid rgba(255,255,255,0.25)',
          }}
        />
      )}
    </div>
  );
}

/** Small PIN entry panel for override */
function PinOverlay({
  onSuccess,
  onClose,
  lang,
}: {
  onSuccess: () => void;
  onClose: () => void;
  lang: 'en' | 'hi';
}) {
  const { t } = useTranslation('child');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!pin || loading) return;
    setLoading(true);
    setError('');
    try {
      await api.post('/api/child/verify-override-pin', { pin });
      onSuccess();
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 429) {
        setError(t('echo_override_too_many'));
      } else {
        setError(t('echo_override_wrong_pin'));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      style={{
        position: 'absolute',
        bottom: '8px',
        right: '8px',
        background: 'rgba(13,16,53,0.95)',
        border: '1px solid rgba(123,97,255,0.4)',
        borderRadius: '0.75rem',
        padding: '0.75rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        zIndex: 20,
        minWidth: '160px',
      }}
      role="dialog"
      aria-label={t('echo_override_lock_label')}
    >
      <label
        htmlFor="eg-pin"
        style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)', margin: 0 }}
        lang={lang === 'hi' ? 'hi' : undefined}
      >
        {t('echo_override_pin_label')}
      </label>
      <input
        id="eg-pin"
        type="password"
        inputMode="numeric"
        maxLength={8}
        value={pin}
        onChange={(e) => setPin(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); }}
        style={{
          background: 'rgba(255,255,255,0.08)',
          border: '1px solid rgba(123,97,255,0.4)',
          borderRadius: '0.4rem',
          color: '#fff',
          padding: '0.4rem 0.6rem',
          fontSize: '1rem',
          minHeight: '40px',
          width: '100%',
          boxSizing: 'border-box',
        }}
      />
      {error && (
        <p style={{ margin: 0, fontSize: '0.75rem', color: '#ff6b8a' }} lang={lang === 'hi' ? 'hi' : undefined}>
          {error}
        </p>
      )}
      <div style={{ display: 'flex', gap: '0.4rem' }}>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={loading || !pin}
          style={{
            flex: 1, minHeight: '40px', background: 'rgba(123,97,255,0.7)',
            border: 'none', borderRadius: '0.4rem', color: '#fff',
            fontWeight: 700, cursor: loading ? 'default' : 'pointer', opacity: (!pin || loading) ? 0.5 : 1,
          }}
          lang={lang === 'hi' ? 'hi' : undefined}
        >
          {t('echo_override_pin_submit')}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('aria_close')}
          style={{
            minHeight: '40px', minWidth: '40px', background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,255,255,0.15)', borderRadius: '0.4rem',
            color: '#fff', cursor: 'pointer',
          }}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="4" y1="4" x2="16" y2="16" />
            <line x1="16" y1="4" x2="4" y2="16" />
          </svg>
        </button>
      </div>
    </motion.div>
  );
}

// ─── Mode selection screen sub-component ─────────────────────────────────────

function ModeSelectScreen({
  onSelect,
}: {
  onSelect: (mode: EchoMode) => void;
}) {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const { speak } = useSpeechSynthesis();
  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';
  const isHindi = lang === 'hi';
  const characterKey = profile?.character_model_key ?? 'astro';

  useEffect(() => {
    // Guide announces both modes by name
    const timer = window.setTimeout(() => {
      speak(`${t('bubbles_guide_intro_speak')}. ${t('bubbles_guide_intro_bubbles')}.`, lang);
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        position: 'relative',
      }}
    >
      <StarBackground intensity="calm" />
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 'var(--game-gap)',
          width: '100%',
          maxWidth: '600px',
        }}
      >
        <button
          type="button"
          onClick={() => navigate('/child/dashboard')}
          aria-label={t('echo_back')}
          style={{
            alignSelf: 'flex-start',
            background: 'none', border: 'none',
            color: 'rgba(255,255,255,0.6)', cursor: 'pointer',
            padding: '0.4rem', minHeight: 'var(--game-nav)', minWidth: 'var(--game-nav)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <CharacterAvatar characterKey={characterKey} mood="wave" size={180} />

        {/* Mode cards — 240px+ each */}
        <div style={{ display: 'flex', gap: 'var(--game-gap)', width: '100%', flexWrap: 'wrap', justifyContent: 'center' }}>
          {/* Speak card */}
          <motion.button
            type="button"
            onClick={() => onSelect('speak')}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            style={{
              flex: '1 1 240px',
              minHeight: '240px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '1rem',
              background: 'rgba(0,194,255,0.12)',
              border: '2.5px solid rgba(0,194,255,0.45)',
              borderRadius: '1.5rem',
              color: '#fff',
              cursor: 'pointer',
              padding: '2rem 1.5rem',
            }}
          >
            {/* Hand-built SVG mic icon */}
            <svg viewBox="0 0 40 40" width="72" height="72" fill="none" aria-hidden="true">
              <rect x="14" y="4" width="12" height="20" rx="6" fill="#00c2ff" opacity="0.85" />
              <path d="M8 22 C8 30 32 30 32 22" stroke="#00c2ff" strokeWidth="2.5" strokeLinecap="round" fill="none" />
              <line x1="20" y1="30" x2="20" y2="36" stroke="#00c2ff" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="14" y1="36" x2="26" y2="36" stroke="#00c2ff" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            <span
              lang={isHindi ? 'hi' : undefined}
              style={{ fontSize: 'clamp(1.4rem, 2.5vw, 1.8rem)', fontWeight: 800, letterSpacing: '0.04em' }}
            >
              {t('echo_mode_speak_label')}
            </span>
          </motion.button>

          {/* Bubbles card */}
          <motion.button
            type="button"
            onClick={() => onSelect('bubbles')}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            style={{
              flex: '1 1 240px',
              minHeight: '240px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '1rem',
              background: 'rgba(124,58,237,0.15)',
              border: '2.5px solid rgba(124,58,237,0.5)',
              borderRadius: '1.5rem',
              color: '#fff',
              cursor: 'pointer',
              padding: '2rem 1.5rem',
            }}
          >
            {/* Hand-built SVG bubble icon */}
            <svg viewBox="0 0 40 40" width="72" height="72" fill="none" aria-hidden="true">
              <circle cx="20" cy="20" r="14" fill="rgba(167,139,250,0.2)" stroke="#a78bfa" strokeWidth="2" />
              <circle cx="20" cy="20" r="10" fill="rgba(167,139,250,0.12)" stroke="rgba(196,181,253,0.5)" strokeWidth="1" />
              <ellipse cx="15" cy="14" rx="4" ry="2" fill="rgba(255,255,255,0.35)" transform="rotate(-25 15 14)" />
            </svg>
            <span
              lang={isHindi ? 'hi' : undefined}
              style={{ fontSize: 'clamp(1.4rem, 2.5vw, 1.8rem)', fontWeight: 800, letterSpacing: '0.04em' }}
            >
              {t('echo_mode_bubbles_label')}
            </span>
          </motion.button>
        </div>
      </div>
    </div>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────

export default function EchoGalaxy() {
  const [mode, setMode] = useState<EchoMode | null>(null);

  if (mode === null) {
    return <ModeSelectScreen onSelect={setMode} />;
  }
  if (mode === 'bubbles') {
    return <EchoGalaxyBubbles onSwitchMode={() => setMode(null)} />;
  }

  // mode === 'speak' — render original speak mode below
  return <EchoGalaxySpeakMode onSwitchMode={() => setMode(null)} />;
}

/** Original speak-aloud mode, extracted to a named component. */
function EchoGalaxySpeakMode({ onSwitchMode: _onSwitchMode }: { onSwitchMode: () => void }) {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const updatePoints = useChildStore((s) => s.updatePoints);
  const setSelectedGame = useGameStore((s) => s.setSelectedGame);
  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';

  // Speech hooks
  const { speak, isSpeaking } = useSpeechSynthesis();
  const {
    startListening,
    stopListening,
    transcript,
    isListening,
    isSupported,
    requiresFallback,
    errorMessage,
    resetTranscript,
  } = useSpeechRecognition();

  // ── Phase / level ──────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<GamePhase>(() =>
    profile?.child_game_progress ? resolveStartPhase(profile.child_game_progress) : 1,
  );
  const items = getItems(lang, phase);

  // ── Item cursor ────────────────────────────────────────────────────────────
  const [itemState, setItemState] = useState<ItemState>({ idx: 0, tries: 0, replayCount: 0 });
  const currentItem = items[itemState.idx] ?? items[0];

  // ── Guide mood ─────────────────────────────────────────────────────────────
  const [mood, setMood] = useState<CharacterMood>('wave');
  useEffect(() => {
    const t = window.setTimeout(() => setMood('idle'), 5500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    setMood((prev) => {
      if (prev === 'wave') return prev;
      return isSpeaking ? 'speaking' : 'idle';
    });
  }, [isSpeaking]);

  // ── Star burst ─────────────────────────────────────────────────────────────
  const [showBurst, setShowBurst] = useState(false);

  // ── Letter progress grid state ─────────────────────────────────────────────
  const [completedIdxs, setCompletedIdxs] = useState<ReadonlySet<number>>(() => new Set());
  const [skippedIdxs, setSkippedIdxs] = useState<ReadonlySet<number>>(() => new Set());
  // Latest completed label for polite live-region announcement
  const [latestCompleted, setLatestCompleted] = useState<string | null>(null);

  // ── Session stats ──────────────────────────────────────────────────────────
  const statsRef = useRef<SessionStats>({
    client_session_id: uuidv4(),
    started_at: new Date().toISOString(),
    verified_attempts: 0,
    verified_correct: 0,
    self_reported_count: 0,
    skipped_count: 0,
    errors: {},
    match_methods: {},
    replay_count: 0,
    streak: 0,
    maxStreak: 0,
  });

  // ── Level (item set) completion ─────────────────────────────────────────────
  const [levelDone, setLevelDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [levelPoints, setLevelPoints] = useState(0);
  const [starsEarned, setStarsEarned] = useState<0 | 1 | 2 | 3>(0);
  const [totalStarsBefore, setTotalStarsBefore] = useState(0);
  const [totalStarsAfter, setTotalStarsAfter] = useState(0);
  const [rewardDone, setRewardDone] = useState(false);
  const updateStars = useChildStore((s) => s.updateStars);

  // ── Override PIN ────────────────────────────────────────────────────────────
  const [showPin, setShowPin] = useState(false);
  const hasOverridePin = Boolean((profile as any)?.has_override_pin);

  // ─── Speak the current item ────────────────────────────────────────────────
  const speakItem = useCallback(
    (item: ContentItem) => {
      speak(item.target, lang);
    },
    [speak, lang],
  );

  // On mount and item change: speak item, set mood to speaking, reset transcript
  useEffect(() => {
    setSelectedGame('echo-galaxy');
    resetTranscript();
    setShowBurst(false);
    // Small delay so TTS fires after any previous utterance settles
    const timer = window.setTimeout(() => speakItem(currentItem), 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemState.idx, phase]);

  // Speak intro on first mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      speak(t('echo_guide_intro'), lang);
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stop win song and correct-letter sound on unmount / route change
  useEffect(() => () => { stopWinSong(); stopCorrectLetter(); }, []);

  // ── STT result handler ─────────────────────────────────────────────────────
  useEffect(() => {
    if (transcript.length === 0) return;
    handleTranscript(transcript);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcript]);

  function handleTranscript(alts: string[]) {
    const item = currentItem;
    const charLen = charLengthFor(item, lang);
    const result = checkMatch(alts, item.accepted, charLen, item.confusable);

    const stats = statsRef.current;
    stats.verified_attempts += 1;

    if (result.matched) {
      // Record method
      stats.match_methods[result.method] = (stats.match_methods[result.method] ?? 0) + 1;
      stats.verified_correct += 1;
      stats.streak += 1;
      stats.maxStreak = Math.max(stats.maxStreak, stats.streak);

      handleCorrect();
    } else if (result.method === 'confusable' && result.confusableCategory) {
      stats.errors[result.confusableCategory] = (stats.errors[result.confusableCategory] ?? 0) + 1;
      stats.streak = 0;
      handleIncorrect();
    } else {
      stats.streak = 0;
      handleIncorrect();
    }
  }

  function handleCorrect() {
    const idx = itemState.idx;

    // Mark the box green IMMEDIATELY — before the sound plays
    setCompletedIdxs((prev) => { const s = new Set(prev); s.add(idx); return s; });
    // Announce for screen readers (display label same logic as GridBox)
    const rawLabel = currentItem.target;
    const displayedLabel =
      lang === 'en' && rawLabel.length === 1 && /^[a-z]$/i.test(rawLabel)
        ? rawLabel.toUpperCase()
        : rawLabel;
    setLatestCompleted(t('echo_grid_completed_announce', { item: displayedLabel }));

    // 1. Cancel any ongoing TTS; show celebrate feedback immediately.
    window.speechSynthesis?.cancel();
    setMood('celebrate');
    setShowBurst(true);

    // 2. Play the correct-letter sound (~1.4 s), then speak praise, then advance.
    //    The mic is NOT restarted until advanceItem() → speakItem() fires (child
    //    must tap the mic button again), so there is no race with audio.
    void playCorrectLetter().then(() => {
      setShowBurst(false);
      setMood('idle');
      speak(t('echo_guide_correct'), lang);
      // Wait for praise speech to finish before advancing (≈ 700 ms typical)
      window.setTimeout(() => {
        advanceItem();
      }, 800);
    });
  }

  function handleIncorrect() {
    setMood('oops');
    const tries = itemState.tries + 1;
    if (tries >= 3) {
      // Kind skip — mark with neutral dot, NOT green
      statsRef.current.skipped_count += 1;
      setSkippedIdxs((prev) => { const s = new Set(prev); s.add(itemState.idx); return s; });
      speak(t('echo_guide_skip'), lang, { queue: true });
      window.setTimeout(() => {
        setMood('idle');
        advanceItem(true);
      }, 1200);
    } else {
      speak(t('echo_guide_try_again'), lang, { queue: true });
      window.setTimeout(() => {
        setMood('idle');
        speakItem(currentItem);
        setItemState((prev) => ({ ...prev, tries }));
      }, 1000);
    }
  }

  function advanceItem(fromSkip = false) {
    void fromSkip;
    const nextIdx = itemState.idx + 1;
    if (nextIdx >= items.length) {
      handleLevelComplete();
    } else {
      setItemState({ idx: nextIdx, tries: 0, replayCount: 0 });
    }
  }

  // ── Fallback: "I said it" tap ──────────────────────────────────────────────
  function handleISaidIt() {
    const stats = statsRef.current;
    stats.self_reported_count += 1;
    // Self-reported: mark skipped (neutral dot), NOT green
    setSkippedIdxs((prev) => { const s = new Set(prev); s.add(itemState.idx); return s; });
    // Speak acknowledgement but do NOT increment verified counts
    speak(t('echo_i_said_it_spoken'), lang);
    window.setTimeout(advanceItem, 1000);
  }

  // ── Override PIN success ───────────────────────────────────────────────────
  function handleOverrideSuccess() {
    setShowPin(false);
    const stats = statsRef.current;
    stats.self_reported_count += 1;
    // Self-reported via PIN: also neutral dot, NOT green
    setSkippedIdxs((prev) => { const s = new Set(prev); s.add(itemState.idx); return s; });
    speak(t('echo_override_success'), lang);
    window.setTimeout(advanceItem, 1000);
  }

  // ── Replay ─────────────────────────────────────────────────────────────────
  function handleReplay() {
    statsRef.current.replay_count += 1;
    setItemState((prev) => ({ ...prev, replayCount: prev.replayCount + 1 }));
    speakItem(currentItem);
  }

  // ── Mic button tap ─────────────────────────────────────────────────────────
  function handleMicTap() {
    if (isListening) {
      stopListening();
      return;
    }
    resetTranscript();
    startListening(lang);
  }

  // ── Level / session submission ─────────────────────────────────────────────
  async function handleLevelComplete() {
    setLevelDone(true);
    speak(t('echo_level_done_spoken'), lang);

    const stats = statsRef.current;
    const accuracy =
      stats.verified_attempts > 0
        ? stats.verified_correct / stats.verified_attempts
        : null;

    setSubmitting(true);
    try {
      const res = await api.post('/api/child/sessions', {
        client_session_id: stats.client_session_id,
        game_type: 'echo_galaxy',
        started_at: stats.started_at,
        ended_at: new Date().toISOString(),
        level: phase,
        score: stats.verified_correct,
        attempts: stats.verified_attempts,
        errors: {
          phoneme_categories: stats.errors,
          match_methods: stats.match_methods,
        },
        self_reported_count: stats.self_reported_count,
        metadata: {
          total_moves: stats.verified_attempts + stats.self_reported_count,
          wrong_moves: stats.verified_attempts - stats.verified_correct + stats.skipped_count,
          completion_time_ms: Date.now() - new Date(stats.started_at).getTime(),
          tutorial_replays: stats.replay_count,
          max_streak: stats.maxStreak,
          accuracy: accuracy,
        },
      });
      setLevelPoints(res.data.points_earned ?? 0);
      if (res.data.total_points != null && res.data.points_balance != null) {
        updatePoints(res.data.total_points, res.data.points_balance);
      }
      const before = profile?.total_stars ?? 0;
      setStarsEarned((res.data.stars_earned ?? 0) as 0 | 1 | 2 | 3);
      setTotalStarsBefore(before);
      setTotalStarsAfter(res.data.total_stars ?? before + (res.data.stars_earned ?? 0));
      if (res.data.total_stars != null) updateStars(res.data.total_stars);
    } catch {
      const before = profile?.total_stars ?? 0;
      setStarsEarned(0);
      setTotalStarsBefore(before);
      setTotalStarsAfter(before);
    }
    setSubmitting(false);
  }

  function handleNextPhase() {
    const nextPhase = (phase < 3 ? phase + 1 : 3) as GamePhase;
    // Reset session stats for new level
    statsRef.current = {
      client_session_id: uuidv4(),
      started_at: new Date().toISOString(),
      verified_attempts: 0,
      verified_correct: 0,
      self_reported_count: 0,
      skipped_count: 0,
      errors: {},
      match_methods: {},
      replay_count: 0,
      streak: 0,
      maxStreak: 0,
    };
    setPhase(nextPhase);
    setItemState({ idx: 0, tries: 0, replayCount: 0 });
    setLevelDone(false);
    setRewardDone(false);
    // Reset grid for new phase
    setCompletedIdxs(new Set());
    setSkippedIdxs(new Set());
    setLatestCompleted(null);
  }

  // ─── Render helpers ────────────────────────────────────────────────────────

  const characterKey = profile?.character_model_key ?? 'astro';
  const isHindi = lang === 'hi';

  // Font for displayed item: OpenDyslexic for EN unless child prefers otherwise;
  // Noto Sans Devanagari for Hindi
  const itemFont = isHindi
    ? '"Noto Sans Devanagari", "Noto Sans", sans-serif'
    : profile?.preferred_font === 'atkinson'
      ? '"Atkinson Hyperlegible", "OpenDyslexic", sans-serif'
      : profile?.preferred_font === 'default'
        ? 'var(--font-family)'
        : '"OpenDyslexic", "Atkinson Hyperlegible", sans-serif';

  // ── Level complete screen ──────────────────────────────────────────────────
  if (levelDone) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
          position: 'relative',
        }}
      >
        <StarBackground intensity="calm" />
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, type: 'spring' }}
          style={{
            zIndex: 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 'var(--game-gap)',
            textAlign: 'center',
            width: '100%',
            maxWidth: 520,
          }}
        >
          {/* Star reward sequence */}
          {!rewardDone && !submitting && (
            <LevelRewardStars
              starsEarned={starsEarned}
              totalStarsBefore={totalStarsBefore}
              totalStarsAfter={totalStarsAfter}
              lang={lang}
              characterKey={characterKey}
              onDone={() => setRewardDone(true)}
            />
          )}

          {/* Next / Back buttons — shown after reward */}
          {rewardDone && (
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', marginTop: '0.5rem' }}>
              {phase < 3 && (
                <button
                  type="button"
                  onClick={handleNextPhase}
                  disabled={submitting}
                  style={{
                    minHeight: 'var(--game-btn)',
                    padding: '1rem 2.5rem',
                    background: 'linear-gradient(135deg, #00c2ff 0%, #0096cc 100%)',
                    border: 'none',
                    borderRadius: '1rem',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: 'clamp(1.1rem, 2vw, 1.4rem)',
                    cursor: 'pointer',
                  }}
                  lang={isHindi ? 'hi' : undefined}
                >
                  {t('echo_phase_label', { phase: phase + 1 })}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/child/dashboard')}
                style={{
                  minHeight: 'var(--game-btn)',
                  padding: '1rem 2.5rem',
                  background: 'rgba(123,97,255,0.25)',
                  border: '1.5px solid rgba(123,97,255,0.45)',
                  borderRadius: '1rem',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: 'clamp(1rem, 2vw, 1.3rem)',
                  cursor: 'pointer',
                }}
                lang={isHindi ? 'hi' : undefined}
              >
                {t('echo_back')}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  // ── Main game screen ────────────────────────────────────────────────────────
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <StarBackground intensity="calm" />

      {/* Top bar */}
      <div
        style={{
          position: 'relative',
          zIndex: 3,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.75rem 1.5rem',
          background: 'rgba(13,16,53,0.7)',
          borderBottom: '1px solid rgba(123,97,255,0.18)',
        }}
      >
        <button
          type="button"
          onClick={() => navigate('/child/dashboard')}
          aria-label={t('echo_back')}
          style={{
            background: 'none',
            border: 'none',
            color: 'rgba(255,255,255,0.7)',
            cursor: 'pointer',
            padding: '0.4rem',
            minHeight: 'var(--game-nav)',
            minWidth: 'var(--game-nav)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}
          lang={isHindi ? 'hi' : undefined}
        >
          <span style={{ fontSize: 'clamp(1rem, 2vw, 1.3rem)', color: 'rgba(0,194,255,0.9)', fontWeight: 700 }}>
            {getPhaseTitle(t, phase)}
          </span>
          <span style={{ fontSize: 'clamp(0.85rem, 1.5vw, 1rem)', color: 'rgba(255,255,255,0.6)' }}>
            {t('echo_item_of', { current: itemState.idx + 1, total: items.length })}
          </span>
        </div>

        {/* Streak + StarVault */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'flex-end' }}>
          {statsRef.current.streak >= 2 && (
            <motion.span
              key={statsRef.current.streak}
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              style={{ fontSize: 'clamp(0.9rem, 1.5vw, 1.1rem)', color: '#ffd700', fontWeight: 700 }}
              lang={isHindi ? 'hi' : undefined}
            >
              {t('echo_streak', { count: statsRef.current.streak })}
            </motion.span>
          )}
          <StarVault />
        </div>
      </div>

      {/* Main content area */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-start',
          padding: 'clamp(6px, 1vw, 14px) 1.5rem',
          gap: 'clamp(6px, 1.2vw, 14px)',
          position: 'relative',
          zIndex: 2,
          overflowY: 'auto',
        }}
      >
        {/* ── Letter progress grid — always at the top ── */}
        <LetterProgressGrid
          items={items}
          currentIdx={itemState.idx}
          completedIdxs={completedIdxs}
          skippedIdxs={skippedIdxs}
          lang={lang}
          itemFont={itemFont}
          t={t}
          latestCompleted={latestCompleted}
        />

        {/* Character guide */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
          <CharacterAvatar characterKey={characterKey} mood={mood} size={100} />
        </div>

        {/* Big target display */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${phase}-${itemState.idx}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.35 }}
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 'clamp(6px, 1.2vw, 14px)',
              flexShrink: 0,
            }}
          >
            <StarBurst show={showBurst} />

            {/* The target letter or word */}
            <div
              aria-live="polite"
              lang={isHindi ? 'hi' : undefined}
              style={{
                fontSize: 'clamp(52px, 7vw, 110px)',
                fontWeight: 800,
                lineHeight: isHindi ? 1.8 : 1.1,
                color: '#ffffff',
                fontFamily: itemFont,
                letterSpacing: isHindi ? '0.02em' : '0.08em',
                wordSpacing: '0.16em',
                textAlign: 'center',
                textShadow: '0 0 32px rgba(0,194,255,0.35)',
                userSelect: 'none',
              }}
            >
              {phase === 1 && lang === 'en'
                ? currentItem.target.toUpperCase()
                : currentItem.target}
            </div>

            {/* Replay (speaker) button */}
            <button
              type="button"
              onClick={handleReplay}
              aria-label={t('echo_listen_again')}
              title={t('echo_listen_again')}
              disabled={isSpeaking}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 'var(--game-btn)',
                height: 'var(--game-btn)',
                background: isSpeaking ? 'rgba(0,194,255,0.08)' : 'rgba(0,194,255,0.18)',
                border: '2px solid rgba(0,194,255,0.4)',
                borderRadius: '50%',
                color: '#00c2ff',
                cursor: isSpeaking ? 'default' : 'pointer',
                opacity: isSpeaking ? 0.4 : 1,
                transition: 'opacity 0.2s',
              }}
            >
              <SpeakerIcon width={32} height={32} />
            </button>
          </motion.div>
        </AnimatePresence>

        {/* Bottom control area */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 'clamp(6px, 1.2vw, 14px)',
            width: '100%',
            maxWidth: '480px',
            flexShrink: 0,
          }}
        >
          {/* Fallback notice when STT not available */}
          {(requiresFallback || !isSupported) && errorMessage && (
            <p
              style={{
                fontSize: 'clamp(1rem, 2vw, 1.2rem)',
                color: 'rgba(255,215,0,0.85)',
                textAlign: 'center',
                margin: 0,
              }}
              lang={isHindi ? 'hi' : undefined}
            >
              {t('echo_fallback_notice')}
            </p>
          )}

          {/* STT mode: big mic button — --game-btn size */}
          {!requiresFallback && isSupported ? (
            <div style={{ position: 'relative', display: 'inline-flex' }}>
              {isListening && <ListeningRing />}
              <button
                type="button"
                onClick={handleMicTap}
                aria-label={isListening ? t('echo_listening') : t('echo_tap_mic')}
                style={{
                  width: 'var(--game-btn)',
                  height: 'var(--game-btn)',
                  borderRadius: '50%',
                  background: isListening
                    ? 'linear-gradient(135deg, #00c2ff 0%, #0096cc 100%)'
                    : 'linear-gradient(135deg, #7b61ff 0%, #5a44d0 100%)',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: isListening
                    ? '0 0 32px rgba(0,194,255,0.7)'
                    : '0 0 20px rgba(123,97,255,0.6)',
                  transition: 'background 0.2s, box-shadow 0.2s',
                  position: 'relative',
                  zIndex: 1,
                }}
              >
                <MicIcon width={44} height={44} color="#fff" />
              </button>
            </div>
          ) : (
            /* Fallback: "I said it" button */
            <button
              type="button"
              onClick={handleISaidIt}
              style={{
                minHeight: 'var(--game-btn)',
                minWidth: '240px',
                padding: '1rem 2.5rem',
                background: 'linear-gradient(135deg, #7b61ff 0%, #5a44d0 100%)',
                border: 'none',
                borderRadius: '1.25rem',
                color: '#fff',
                fontWeight: 700,
                fontSize: 'clamp(1.1rem, 2vw, 1.4rem)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.75rem',
                boxShadow: '0 0 20px rgba(123,97,255,0.6)',
              }}
              lang={isHindi ? 'hi' : undefined}
            >
              <MicIcon width={32} height={32} />
              {t('echo_i_said_it')}
            </button>
          )}

          {/* PIN override button — only if parent set a PIN */}
          {hasOverridePin && (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={t('echo_override_lock_label')}
                title={t('echo_override_lock_label')}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '50%',
                  width: '40px',
                  height: '40px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: 'rgba(255,255,255,0.5)',
                }}
              >
                <LockIcon width={16} height={16} />
              </button>
              <AnimatePresence>
                {showPin && (
                  <PinOverlay
                    onSuccess={handleOverrideSuccess}
                    onClose={() => setShowPin(false)}
                    lang={lang}
                  />
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
