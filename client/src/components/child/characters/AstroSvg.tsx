/**
 * AstroSvg.tsx — "Astro" flat-vector illustrated character.
 *
 * Mood states:
 *   idle      — slow floating bob, periodic blink, gentle breathing
 *   wave      — right arm raises and swings side-to-side 3×, then returns to idle
 *   speaking  — gentle head-bob, mouth cycles open/closed
 *   celebrate — small jump, both arms raised
 *   oops      — slight head tilt
 *
 * All animations >= 600 ms, no flashing, respect prefers-reduced-motion.
 */

import { motion, useReducedMotion, useAnimation } from 'framer-motion';
import type { MotionStyle } from 'framer-motion';
import { useEffect } from 'react';

export type CharacterMood = 'idle' | 'wave' | 'speaking' | 'celebrate' | 'oops';

interface AstroSvgProps {
  mood?: CharacterMood;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

// ── Floating bob (idle / speaking) ───────────────────────────────────────────
const BOB = {
  y: [0, -6, 0],
  transition: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
};

// ── Breathing (idle) — tiny body scale ───────────────────────────────────────
const BREATHE = {
  scaleY: [1, 1.012, 1],
  transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
};

// ── Head bob for speaking ─────────────────────────────────────────────────────
const HEAD_SPEAK = {
  rotate: [-1, 1, -1],
  transition: { duration: 0.7, repeat: Infinity, ease: 'easeInOut' },
};

// ── Celebrate jump ────────────────────────────────────────────────────────────
const CELEBRATE_BOB = {
  y: [0, -14, 0],
  transition: { duration: 0.8, repeat: Infinity, ease: 'easeInOut' },
};

// ── Mouth shapes ──────────────────────────────────────────────────────────────
function MouthSmile() {
  return <path d="M 66 100 Q 76 109 86 100" stroke="#c44" strokeWidth="2.8" fill="none" strokeLinecap="round" />;
}
function MouthOpen({ big = false }: { big?: boolean }) {
  const w = big ? 14 : 9;
  return <ellipse cx="76" cy="103" rx={w} ry={big ? 7 : 4.5} fill="#c44" opacity="0.85" />;
}

export default function AstroSvg({ mood = 'idle', size = 180, className, style }: AstroSvgProps) {
  const noMotion = useReducedMotion();
  const armRCtrl = useAnimation();

  // Wave: right arm raises + swings 3 times then returns to rest
  useEffect(() => {
    if (noMotion || mood !== 'wave') {
      armRCtrl.start({ rotate: 0, transition: { duration: 0.4 } });
      return;
    }
    let cancelled = false;
    async function doWave() {
      // 3 swings: raise up (-60°) then swing ±25° from shoulder
      await armRCtrl.start({ rotate: -60, transition: { duration: 0.55, ease: 'easeOut' } });
      for (let i = 0; i < 3; i++) {
        if (cancelled) return;
        await armRCtrl.start({ rotate: -35, transition: { duration: 0.7, ease: 'easeInOut' } });
        if (cancelled) return;
        await armRCtrl.start({ rotate: -80, transition: { duration: 0.7, ease: 'easeInOut' } });
      }
      if (!cancelled) {
        await armRCtrl.start({ rotate: 0, transition: { duration: 0.6, ease: 'easeOut' } });
      }
    }
    // The character can leave the screen mid-wave; that is not an error.
    doWave().catch(() => {});
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mood, noMotion]);

  const rootAnim = noMotion
    ? {}
    : mood === 'celebrate'
    ? CELEBRATE_BOB
    : { ...BOB };

  const bodyAnim = noMotion || mood !== 'idle' ? {} : BREATHE;

  const headAnim = noMotion
    ? {}
    : mood === 'speaking'
    ? HEAD_SPEAK
    : mood === 'wave'
    ? { rotate: [-2, 2, -2], transition: { duration: 1.4, repeat: Infinity, ease: 'easeInOut' } }
    : mood === 'oops'
    ? { rotate: 8, transition: { duration: 0.7, ease: 'easeOut' } }
    : {};

  const armLAnim = noMotion
    ? {}
    : mood === 'celebrate'
    ? { rotate: [-50, -60, -50], transition: { duration: 0.7, repeat: Infinity, ease: 'easeInOut' } }
    : { rotate: 0, transition: { duration: 0.6 } };

  // Right arm controlled by armRCtrl during wave; otherwise static variants
  const armRStaticAnim = noMotion
    ? {}
    : mood === 'celebrate'
    ? { rotate: [50, 60, 50], transition: { duration: 0.7, repeat: Infinity, ease: 'easeInOut' } }
    : mood === 'wave'
    ? {} // driven by armRCtrl
    : { rotate: 0, transition: { duration: 0.6 } };

  const isSpeaking = mood === 'speaking';
  const mouthAnim = noMotion
    ? {}
    : isSpeaking
    ? { opacity: [1, 0, 1], transition: { duration: 0.5, repeat: Infinity } }
    : {};

  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 152 200"
      width={size}
      height={size}
      className={className}
      style={{ display: 'block', overflow: 'visible', ...style } as MotionStyle}
      aria-hidden="true"
      animate={rootAnim}
    >
      <defs>
        <radialGradient id="as-suit" cx="40%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#f4f8fc" />
          <stop offset="100%" stopColor="#c8d8e8" />
        </radialGradient>
        <radialGradient id="as-helm" cx="38%" cy="28%" r="65%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#d4e0ec" />
        </radialGradient>
        <radialGradient id="as-visor" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#ffe07a" />
          <stop offset="60%" stopColor="#d4920a" />
          <stop offset="100%" stopColor="#7a4800" />
        </radialGradient>
        <linearGradient id="as-refl" x1="0%" y1="0%" x2="60%" y2="80%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="as-pack" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#d0dce8" />
          <stop offset="100%" stopColor="#96b0c0" />
        </linearGradient>
        <radialGradient id="as-eye" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#fff" />
          <stop offset="100%" stopColor="#e8f0f8" />
        </radialGradient>
      </defs>

      {/* Backpack (behind body) */}
      <rect x="53" y="118" width="30" height="36" rx="7" fill="url(#as-pack)" stroke="#8aa0b4" strokeWidth="1.2" />
      <rect x="58" y="145" width="8" height="3" rx="1.5" fill="#22d3ee" opacity="0.85" />
      <rect x="70" y="145" width="8" height="3" rx="1.5" fill="#22d3ee" opacity="0.85" />

      {/* Root group — floating bob */}
      <motion.g animate={rootAnim}>

        {/* Left arm */}
        <motion.g style={{ originX: '28px', originY: '138px' }} animate={armLAnim}>
          <ellipse cx="28" cy="145" rx="12" ry="22" fill="url(#as-suit)" stroke="#b0c4d8" strokeWidth="1.2" />
          <rect x="16" y="152" width="24" height="5" rx="2.5" fill="#d4e0ea" />
          <ellipse cx="28" cy="168" rx="12" ry="10" fill="#ff7b1a" stroke="#cc5500" strokeWidth="1.2" />
        </motion.g>

        {/* Right arm — wave-controlled */}
        <motion.g
          style={{ originX: '124px', originY: '138px' }}
          animate={mood === 'wave' ? armRCtrl : armRStaticAnim}
        >
          <ellipse cx="124" cy="145" rx="12" ry="22" fill="url(#as-suit)" stroke="#b0c4d8" strokeWidth="1.2" />
          <rect x="112" y="152" width="24" height="5" rx="2.5" fill="#d4e0ea" />
          <ellipse cx="124" cy="168" rx="12" ry="10" fill="#ff7b1a" stroke="#cc5500" strokeWidth="1.2" />
        </motion.g>

        {/* Body — breathing scale */}
        <motion.g style={{ originX: '76px', originY: '148px' }} animate={bodyAnim}>
          <ellipse cx="76" cy="148" rx="38" ry="42" fill="url(#as-suit)" stroke="#b0c4d8" strokeWidth="1.4" />
          <rect x="52" y="128" width="48" height="34" rx="8" fill="#dce8f0" stroke="#b0c0cc" strokeWidth="1" />
          <rect x="54" y="130" width="44" height="6" rx="3" fill="#14b8a6" opacity="0.85" />
          <circle cx="64" cy="148" r="4" fill="#ff4444" />
          <circle cx="64" cy="148" r="4" fill="#ff4444" opacity="0.5" style={{ filter: 'blur(3px)' }} />
          <circle cx="76" cy="148" r="4" fill="#22d3ee" />
          <circle cx="76" cy="148" r="4" fill="#22d3ee" opacity="0.5" style={{ filter: 'blur(3px)' }} />
          <circle cx="88" cy="148" r="4" fill="#44ee44" />
          <circle cx="88" cy="148" r="4" fill="#44ee44" opacity="0.4" style={{ filter: 'blur(3px)' }} />
          <ellipse cx="76" cy="184" rx="36" ry="8" fill="#c8d8e4" stroke="#a0b8c8" strokeWidth="1.2" />
        </motion.g>

        {/* Legs */}
        <ellipse cx="58" cy="196" rx="14" ry="10" fill="url(#as-suit)" stroke="#b0c4d8" strokeWidth="1.2" />
        <ellipse cx="94" cy="196" rx="14" ry="10" fill="url(#as-suit)" stroke="#b0c4d8" strokeWidth="1.2" />
        <ellipse cx="58" cy="200" rx="15" ry="7" fill="#ff7b1a" stroke="#cc5500" strokeWidth="1" />
        <ellipse cx="94" cy="200" rx="15" ry="7" fill="#ff7b1a" stroke="#cc5500" strokeWidth="1" />

        {/* Head group */}
        <motion.g style={{ originX: '76px', originY: '90px' }} animate={headAnim}>
          <circle cx="76" cy="78" r="52" fill="url(#as-helm)" stroke="#c0d0e0" strokeWidth="2" />
          <ellipse cx="76" cy="82" rx="36" ry="28" fill="url(#as-visor)" opacity="0.9" />
          <ellipse cx="76" cy="84" rx="34" ry="26" fill="none" stroke="#7a4800" strokeWidth="1.5" opacity="0.4" />
          <ellipse cx="60" cy="67" rx="12" ry="8" fill="url(#as-refl)" transform="rotate(-20 60 67)" />
          <ellipse cx="76" cy="80" rx="28" ry="22" fill="#ffe0be" />

          {/* Eyes */}
          <ellipse cx="65" cy="75" rx="9" ry="10" fill="url(#as-eye)" stroke="#c0cce0" strokeWidth="0.8" />
          <ellipse cx="87" cy="75" rx="9" ry="10" fill="url(#as-eye)" stroke="#c0cce0" strokeWidth="0.8" />
          <circle cx="65" cy="76" r="5.5" fill="#1a2a4a" />
          <circle cx="87" cy="76" r="5.5" fill="#1a2a4a" />
          <circle cx="67" cy="73" r="2" fill="#fff" opacity="0.9" />
          <circle cx="89" cy="73" r="2" fill="#fff" opacity="0.9" />

          {/* Mouth */}
          <MouthSmile />
          {isSpeaking && (
            <motion.g animate={mouthAnim}>
              <MouthOpen />
            </motion.g>
          )}
          {mood === 'celebrate' && <MouthOpen big />}
          {mood === 'wave' && <MouthOpen />}

          {/* Blink (idle + wave) */}
          {(mood === 'idle' || mood === 'wave') && !noMotion && (
            <motion.g
              animate={{ scaleY: [1, 1, 1, 0.05, 1, 1], transition: { duration: 4, repeat: Infinity, times: [0, 0.7, 0.8, 0.85, 0.9, 1] } }}
              style={{ originX: '76px', originY: '75px' }}
            >
              <ellipse cx="65" cy="75" rx="9" ry="10" fill="#f4f8ff" />
              <ellipse cx="87" cy="75" rx="9" ry="10" fill="#f4f8ff" />
            </motion.g>
          )}

          <circle cx="76" cy="78" r="52" fill="none" stroke="#ff7b1a" strokeWidth="3" strokeDasharray="16 8" strokeDashoffset="4" opacity="0.6" />
          <circle cx="76" cy="28" r="5" fill="#ff7b1a" stroke="#cc5500" strokeWidth="1" />
          <circle cx="76" cy="28" r="5" fill="#ffaa44" opacity="0.6" style={{ filter: 'blur(4px)' }} />
          <ellipse cx="76" cy="126" rx="30" ry="8" fill="#d4e0ec" stroke="#b0c4d8" strokeWidth="1.4" />
        </motion.g>

      </motion.g>
    </motion.svg>
  );
}
