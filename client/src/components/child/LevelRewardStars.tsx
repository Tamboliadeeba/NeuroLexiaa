/**
 * LevelRewardStars.tsx
 *
 * The star-reward sequence shown after every game level completes.
 *
 * Props:
 *   starsEarned  — 0|1|2|3 (server-computed value, passed in by each game)
 *   totalStarsBefore — child's total_stars BEFORE this session (for animation)
 *   totalStarsAfter  — child's total_stars AFTER this session
 *   lang         — 'en' | 'hi'  (for guide speech)
 *   characterKey — which guide to show
 *   onDone       — called once the sequence ends (shows Next/Back buttons)
 *
 * Sequence:
 *   1. Three large star outlines appear in a glass panel (700 ms stagger).
 *   2. Stars fill one-by-one (700 ms apart) up to starsEarned with "ting" + glow.
 *   3. Result sound: win jingle (3★) / happy chime (2★) / encouraging chime (1★) /
 *      soft encouraging chime (0★). Guide speaks a kind short line.
 *   4. After a 600 ms pause each FILLED star lifts and flies to the StarVault anchor.
 *   5. The vault counter pulses and ticks up. Unfilled stars fade away.
 *   6. onDone() is called — the game shows Next/Back buttons.
 *
 * Skip button: jumps the entire sequence to final state instantly.
 *
 * prefers-reduced-motion: stars appear filled immediately, counter updates,
 * sounds still play.
 *
 * No emojis, no audio files, no new packages.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import CharacterAvatar from './characters/CharacterAvatar';
import { useChildStore } from '../../store/childStore';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import {
  playStarFill,
  playEncouragingChime,
  playWinJingle,
  playWinSong,
  playNeutralChime,
  playCounterTick,
  isSoundEnabled,
} from '../../services/soundService';
import type { CharacterMood } from './characters/AstroSvg';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LevelRewardStarsProps {
  starsEarned: 0 | 1 | 2 | 3;
  totalStarsBefore: number;
  totalStarsAfter: number;
  lang: 'en' | 'hi';
  characterKey: string;
  onDone: () => void;
}

// ─── Inline SVG: faceted gold star outline / filled ──────────────────────────

interface StarSvgProps {
  filled: boolean;
  size: number;
  glowing?: boolean;
  ariaLabel?: string;
}

function StarSvg({ filled, size, glowing = false, ariaLabel }: StarSvgProps) {
  const id = useRef(`star-grad-${Math.random().toString(36).slice(2)}`).current;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-label={ariaLabel}
      role="img"
      style={{
        filter: glowing
          ? 'drop-shadow(0 0 12px rgba(255,215,0,0.85)) drop-shadow(0 0 4px rgba(255,170,0,0.6))'
          : filled
          ? 'drop-shadow(0 0 4px rgba(255,215,0,0.4))'
          : 'none',
        flexShrink: 0,
      }}
    >
      {filled && (
        <defs>
          <linearGradient id={id} x1="24" y1="2" x2="24" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffe566" />
            <stop offset="50%" stopColor="#ffd700" />
            <stop offset="100%" stopColor="#e6a800" />
          </linearGradient>
        </defs>
      )}
      {/* Faceted 5-pointed star */}
      <polygon
        points="24,3 29.5,17.5 45,18.5 33.5,28.5 37,43 24,35 11,43 14.5,28.5 3,18.5 18.5,17.5"
        fill={filled ? `url(#${id})` : 'none'}
        stroke={filled ? '#e6a800' : 'rgba(255,215,0,0.45)'}
        strokeWidth={filled ? 1.5 : 2}
        strokeLinejoin="round"
      />
      {/* Facet highlight lines visible only when filled */}
      {filled && (
        <>
          <line x1="24" y1="3" x2="24" y2="20" stroke="rgba(255,255,200,0.35)" strokeWidth="1" />
          <line x1="24" y1="20" x2="29.5" y2="17.5" stroke="rgba(255,255,200,0.25)" strokeWidth="0.8" />
          <line x1="24" y1="20" x2="18.5" y2="17.5" stroke="rgba(255,255,200,0.25)" strokeWidth="0.8" />
        </>
      )}
    </svg>
  );
}

// ─── Sparkle burst (4 tiny diamond sparks around a star) ─────────────────────

function SparkleBurst({ size }: { size: number }) {
  const s = size * 0.14;
  const positions = [
    { x: -size * 0.62, y: -size * 0.62 },
    { x:  size * 0.62, y: -size * 0.52 },
    { x: -size * 0.55, y:  size * 0.60 },
    { x:  size * 0.58, y:  size * 0.55 },
  ];
  return (
    <>
      {positions.map((pos, i) => (
        <motion.div
          key={i}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 1.4, 0], opacity: [0, 1, 0] }}
          transition={{ duration: 0.55, delay: i * 0.06, ease: 'easeOut' }}
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            marginTop: pos.y - s / 2,
            marginLeft: pos.x - s / 2,
            width: s,
            height: s,
            background: '#ffe566',
            clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
            pointerEvents: 'none',
          }}
        />
      ))}
    </>
  );
}

// ─── Skip icon (fast-forward) ─────────────────────────────────────────────────

function SkipIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <polygon points="5,4 15,12 5,20" fill="currentColor" />
      <rect x="17" y="4" width="3" height="16" rx="1" fill="currentColor" />
    </svg>
  );
}

// ─── Guide speech lines ───────────────────────────────────────────────────────

const GUIDE_LINES: Record<'en' | 'hi', Record<0 | 1 | 2 | 3, string>> = {
  en: {
    3: 'Excellent work!',
    2: 'Good job!',
    1: 'Nice try!',
    0: "Let's try again together.",
  },
  hi: {
    3: 'बहुत बढ़िया!',
    2: 'शाबाश!',
    1: 'अच्छी कोशिश!',
    0: 'चलो मिलकर फिर कोशिश करते हैं।',
  },
};

const GUIDE_MOOD: Record<0 | 1 | 2 | 3, CharacterMood> = {
  3: 'celebrate',
  2: 'celebrate',
  1: 'idle',
  0: 'idle',
};

// ─── Main component ───────────────────────────────────────────────────────────

type Phase =
  | 'appearing'    // stars animate in as outlines
  | 'filling'      // stars fill one-by-one
  | 'jingle'       // result sound + guide speech
  | 'flying'       // filled stars fly to vault
  | 'done';        // sequence complete — onDone() called

const FILL_INTERVAL_MS = 700;
const APPEAR_DELAY_MS  = 180; // stagger between outline appearances
const FLY_PAUSE_MS     = 600; // pause before flying starts
const COUNTER_TICK_MS  = 450; // delay between each counter increment tick

/** Minimum stars needed to play the win song (2 or 3). 1 star gets chime, 0 gets nothing. */
export const WIN_SONG_MIN_STARS = 2;

export default function LevelRewardStars({
  starsEarned,
  totalStarsBefore,
  totalStarsAfter,
  lang,
  characterKey,
  onDone,
}: LevelRewardStarsProps) {
  const { t } = useTranslation('child');
  const { speak } = useSpeechSynthesis();
  const updateStars = useChildStore((s) => s.updateStars);

  // Detect prefers-reduced-motion
  const reduced = typeof window !== 'undefined'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  const [phase, setPhase]           = useState<Phase>('appearing');
  const [visibleStars, setVisible]  = useState(0); // outlines shown so far
  const [filledStars, setFilled]    = useState(0); // stars filled so far
  const [glow, setGlow]             = useState<number | null>(null);
  const [sparkIdx, setSparkIdx]     = useState<number | null>(null);
  const [flyingIdx, setFlyingIdx]   = useState(-1); // index of star currently flying
  const [displayCount, setDisplay]  = useState(totalStarsBefore);
  const [vaultPulse, setVaultPulse] = useState(false);
  const [skipped, setSkipped]       = useState(false);

  // Vault element ref — try to find the actual StarVault in the top bar
  const vaultRef = useRef<HTMLElement | null>(null);

  // All timers — cleaned up on unmount
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const addTimer = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timers.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, []);

  // Locate the StarVault DOM node (rendered in the top bar)
  useEffect(() => {
    vaultRef.current = document.querySelector('[data-star-vault]') as HTMLElement | null;
  }, []);

  // ── Skip handler ─────────────────────────────────────────────────────────
  const handleSkip = useCallback(() => {
    if (phase === 'done' || skipped) return;
    setSkipped(true);
    timers.current.forEach(clearTimeout);
    timers.current = [];

    // Jump to filled state immediately
    setVisible(3);
    setFilled(starsEarned);
    setGlow(null);
    setSparkIdx(null);

    // Play sounds once
    if (isSoundEnabled()) {
      for (let i = 0; i < starsEarned; i++) {
        setTimeout(() => playStarFill(i as 0 | 1 | 2), i * 80);
      }
      if (starsEarned === 0) playEncouragingChime();
      else if (starsEarned >= WIN_SONG_MIN_STARS) {
        const delay = starsEarned * 80 + 50;
        setTimeout(() => {
          const line = GUIDE_LINES[lang][starsEarned];
          void playWinSong().then(() => speak(line, lang));
        }, delay);
      } else setTimeout(playNeutralChime, starsEarned * 80 + 50);
    }

    // Speak guide line (1 star and below; win-song path handles 2+3 stars above)
    if (starsEarned < WIN_SONG_MIN_STARS) {
      const line = GUIDE_LINES[lang][starsEarned];
      speak(line, lang);
    }

    // Update counter
    setDisplay(totalStarsAfter);
    updateStars(totalStarsAfter);

    addTimer(() => {
      setPhase('done');
      onDone();
    }, 600);
  }, [phase, skipped, starsEarned, lang, speak, totalStarsAfter, updateStars, onDone, addTimer]);

  // ── Sequence orchestration ─────────────────────────────────────────────

  useEffect(() => {
    if (skipped) return;

    if (reduced) {
      // Reduced motion: show filled state immediately with sound
      setVisible(3);
      setFilled(starsEarned);

      if (isSoundEnabled()) {
        for (let i = 0; i < starsEarned; i++) {
          setTimeout(() => playStarFill(i as 0 | 1 | 2), i * 80);
        }
        const delay = starsEarned * 80 + 100;
        if (starsEarned === 0) setTimeout(playEncouragingChime, delay);
        else if (starsEarned >= WIN_SONG_MIN_STARS) {
          setTimeout(() => {
            const line = GUIDE_LINES[lang][starsEarned];
            void playWinSong().then(() => speak(line, lang));
          }, delay);
        } else setTimeout(playNeutralChime, delay);
      }

      // Guide line for 1 star and 0 stars; win-song path handles 2+ stars above
      if (starsEarned < WIN_SONG_MIN_STARS) {
        const line = GUIDE_LINES[lang][starsEarned];
        addTimer(() => speak(line, lang), 300);
      }
      setDisplay(totalStarsAfter);
      updateStars(totalStarsAfter);
      addTimer(() => { setPhase('done'); onDone(); }, 1200);
      return;
    }

    // Normal motion sequence

    // Phase 1: reveal star outlines 0, 1, 2 staggered
    for (let i = 0; i < 3; i++) {
      addTimer(() => setVisible(i + 1), 200 + i * APPEAR_DELAY_MS);
    }

    // Phase 2: fill stars one-by-one starting after outlines appear
    const fillStart = 200 + 3 * APPEAR_DELAY_MS + 300;
    for (let i = 0; i < starsEarned; i++) {
      addTimer(() => {
        setFilled(i + 1);
        setGlow(i);
        setSparkIdx(i);
        if (isSoundEnabled()) playStarFill(i as 0 | 1 | 2);
        addTimer(() => { setGlow(null); setSparkIdx(null); }, 500);
      }, fillStart + i * FILL_INTERVAL_MS);
    }

    // Phase 3: jingle + guide speech after last star fills
    const jingleAt = fillStart + Math.max(starsEarned, 1) * FILL_INTERVAL_MS;
    addTimer(() => {
      setPhase('jingle');
      if (isSoundEnabled()) {
        if (starsEarned >= WIN_SONG_MIN_STARS) {
          const line = GUIDE_LINES[lang][starsEarned];
          void playWinSong().then(() => speak(line, lang));
        } else {
          if (starsEarned >= 1) playNeutralChime();
          else playEncouragingChime();
          const line = GUIDE_LINES[lang][starsEarned];
          speak(line, lang);
        }
      } else {
        const line = GUIDE_LINES[lang][starsEarned];
        speak(line, lang);
      }
    }, jingleAt);

    // Phase 4: fly stars to vault after a pause
    const flyAt = jingleAt + FLY_PAUSE_MS;
    addTimer(() => {
      setPhase('flying');

      // Animate each filled star flying, then tick the counter
      for (let i = 0; i < starsEarned; i++) {
        addTimer(() => {
          setFlyingIdx(i);
          addTimer(() => {
            setDisplay((d) => d + 1);
            setVaultPulse(true);
            if (isSoundEnabled()) playCounterTick();
            addTimer(() => setVaultPulse(false), 300);
          }, 420);
        }, i * 500);
      }

      // Update the store after all stars have flown
      const allFlownAt = starsEarned * 500 + 500;
      addTimer(() => {
        updateStars(totalStarsAfter);
        addTimer(() => {
          setPhase('done');
          setFlyingIdx(-1);
          onDone();
        }, 400);
      }, allFlownAt);
    }, flyAt);

  // Run once on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Render ────────────────────────────────────────────────────────────────

  const starSize = typeof window !== 'undefined' && window.innerWidth < 480 ? 88 : 140;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--game-gap)',
        width: '100%',
        position: 'relative',
      }}
    >
      {/* Guide character */}
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <CharacterAvatar
          characterKey={characterKey}
          mood={GUIDE_MOOD[starsEarned]}
          size={160}
        />
      </div>

      {/* Guide spoken line (visual) */}
      <p
        style={{
          margin: 0,
          fontSize: 'clamp(1.1rem, 2.5vw, 1.5rem)',
          fontWeight: 700,
          color: 'var(--color-text)',
          textAlign: 'center',
          letterSpacing: '0.04em',
          lineHeight: 1.5,
          minHeight: '2em',
        }}
        lang={lang}
        aria-live="polite"
      >
        {(phase === 'jingle' || phase === 'flying' || phase === 'done' || skipped)
          ? GUIDE_LINES[lang][starsEarned]
          : ''}
      </p>

      {/* Glass panel with 3 stars */}
      <div
        style={{
          background: 'rgba(255,255,255,0.06)',
          border: '1.5px solid rgba(255,215,0,0.2)',
          borderRadius: '1.5rem',
          backdropFilter: 'blur(10px)',
          padding: 'clamp(1rem, 3vw, 2rem) clamp(1.5rem, 4vw, 3rem)',
          display: 'flex',
          gap: 'clamp(16px, 4vw, 36px)',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}
        aria-label={t('stars_panel_aria', {
          earned: starsEarned,
          total: 3,
          defaultValue: `{{earned}} of 3 stars earned`,
        })}
      >
        {[0, 1, 2].map((idx) => {
          const isVisible = visibleStars > idx;
          const isFilled  = filledStars > idx;
          const isGlowing = glow === idx;
          const isFlying  = flyingIdx === idx;

          return (
            <AnimatePresence key={idx}>
              {isVisible && (
                <motion.div
                  initial={reduced ? false : { scale: 0.4, opacity: 0 }}
                  animate={
                    isFlying
                      ? { scale: 0.2, opacity: 0, y: -120, x: idx === 0 ? -60 : idx === 2 ? 60 : 0 }
                      : { scale: 1, opacity: 1, y: 0, x: 0 }
                  }
                  exit={{ scale: 0.3, opacity: 0 }}
                  transition={
                    isFlying
                      ? { duration: 0.45, ease: [0.4, 0, 0.6, 1] }
                      : { duration: 0.35, type: 'spring', stiffness: 280, damping: 22 }
                  }
                  style={{ position: 'relative' }}
                >
                  <motion.div
                    animate={
                      isFilled && !isFlying && !reduced
                        ? { scale: isGlowing ? [1, 1.18, 1] : 1 }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                  >
                    <StarSvg
                      filled={isFilled}
                      size={starSize}
                      glowing={isGlowing}
                      ariaLabel={t('star_aria', {
                        n: idx + 1,
                        filled: isFilled,
                        defaultValue: `Star {{n}}: ${isFilled ? 'earned' : 'not earned'}`,
                      })}
                    />
                  </motion.div>

                  {/* Sparkle burst */}
                  {sparkIdx === idx && !reduced && (
                    <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)' }}>
                      <SparkleBurst size={starSize} />
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          );
        })}
      </div>

      {/* Star Vault counter (in-sequence display) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <motion.div
          animate={vaultPulse && !reduced ? { scale: [1, 1.3, 1] } : { scale: 1 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          <MiniVaultIcon />
        </motion.div>
        <motion.span
          key={displayCount}
          initial={reduced ? false : { scale: 1.4, color: '#ffd700' }}
          animate={{ scale: 1, color: '#ffd700' }}
          transition={{ duration: 0.25 }}
          style={{
            fontSize: 'clamp(1.2rem, 3vw, 1.8rem)',
            fontWeight: 800,
            color: '#ffd700',
            minWidth: '2ch',
            textAlign: 'center',
          }}
          aria-live="polite"
          aria-label={t('star_vault_total_aria', { n: displayCount, defaultValue: `{{n}} stars total` })}
        >
          {displayCount}
        </motion.span>
      </div>

      {/* Skip button — available throughout the sequence */}
      {phase !== 'done' && (
        <button
          type="button"
          onClick={handleSkip}
          data-click-sound
          aria-label={t('star_reward_skip', { defaultValue: 'Skip' })}
          style={{
            minWidth: 48, minHeight: 48,
            padding: '0.4rem 1.2rem',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.15)',
            borderRadius: '2rem',
            color: 'rgba(255,255,255,0.55)',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            letterSpacing: '0.06em',
          }}
        >
          <SkipIcon />
          {t('star_reward_skip', { defaultValue: 'Skip' })}
        </button>
      )}
    </div>
  );
}

// ─── Mini vault icon for in-sequence counter ──────────────────────────────────

function MiniVaultIcon() {
  return (
    <svg width={32} height={32} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* Jar body */}
      <rect x="7" y="10" width="18" height="16" rx="3" fill="rgba(255,215,0,0.18)" stroke="rgba(255,215,0,0.6)" strokeWidth="1.5" />
      {/* Jar neck */}
      <rect x="10" y="7" width="12" height="4" rx="2" fill="rgba(255,215,0,0.12)" stroke="rgba(255,215,0,0.5)" strokeWidth="1.5" />
      {/* Star inside */}
      <polygon points="16,13 17.5,17 22,17.2 18.5,19.5 19.7,24 16,21.5 12.3,24 13.5,19.5 10,17.2 14.5,17"
        fill="#ffd700" stroke="none" />
    </svg>
  );
}
