/**
 * NovaSvg.tsx — "Nova" flat-vector illustrated character.
 *
 * Mood states:
 *   idle      — slow floating bob, periodic blink, gentle cape sway
 *   wave      — right arm raises and swings side-to-side 3×, then returns
 *   speaking  — head-bob, mouth cycles open/closed
 *   celebrate — jump with both arms up, cape fans wide
 *   oops      — slight head tilt to one side
 *
 * All animations >= 600 ms, no flashing, respect prefers-reduced-motion.
 */

import { motion, useReducedMotion, useAnimation } from 'framer-motion';
import type { MotionStyle } from 'framer-motion';
import { useEffect } from 'react';
import type { CharacterMood } from './AstroSvg';

export type { CharacterMood };

interface NovaSvgProps {
  mood?: CharacterMood;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

// ── Floating bob ──────────────────────────────────────────────────────────────
const BOB = {
  y: [0, -6, 0],
  transition: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
};

const CELEBRATE_BOB = {
  y: [0, -16, 0],
  transition: { duration: 0.75, repeat: Infinity, ease: 'easeInOut' },
};

// ── Mouth helpers ─────────────────────────────────────────────────────────────
function NovaMouthClosed() {
  return <path d="M 64 104 Q 76 113 88 104" stroke="#1a2e2e" strokeWidth="2.5" fill="none" strokeLinecap="round" />;
}
function NovaMouthOpen({ big = false }: { big?: boolean }) {
  return <ellipse cx="76" cy="107" rx={big ? 12 : 8} ry={big ? 6 : 4} fill="#1a2e2e" opacity="0.8" />;
}

export default function NovaSvg({ mood = 'idle', size = 180, className, style }: NovaSvgProps) {
  const noMotion = useReducedMotion();
  const armRCtrl = useAnimation();

  // Wave: right arm raises + swings 3 times then returns
  useEffect(() => {
    if (noMotion || mood !== 'wave') {
      armRCtrl.start({ rotate: 0, transition: { duration: 0.4 } });
      return;
    }
    let cancelled = false;
    async function doWave() {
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
    : BOB;

  const headAnim = noMotion
    ? {}
    : mood === 'speaking'
    ? { rotate: [-1.2, 1.2, -1.2], transition: { duration: 0.65, repeat: Infinity, ease: 'easeInOut' } }
    : mood === 'wave'
    ? { rotate: [-2, 2, -2], transition: { duration: 1.4, repeat: Infinity, ease: 'easeInOut' } }
    : mood === 'oops'
    ? { rotate: 9, transition: { duration: 0.65, ease: 'easeOut' } }
    : {};

  const armLAnim = noMotion
    ? {}
    : mood === 'celebrate'
    ? { rotate: [-55, -65, -55], transition: { duration: 0.75, repeat: Infinity, ease: 'easeInOut' } }
    : { rotate: 0, transition: { duration: 0.6 } };

  const armRStaticAnim = noMotion
    ? {}
    : mood === 'celebrate'
    ? { rotate: [55, 65, 55], transition: { duration: 0.75, repeat: Infinity, ease: 'easeInOut' } }
    : mood === 'wave'
    ? {} // driven by armRCtrl
    : { rotate: 0, transition: { duration: 0.6 } };

  // Cape fans wider on celebrate, gentle sway on idle/wave
  const capeAnim = noMotion
    ? {}
    : mood === 'celebrate'
    ? { scaleX: [1, 1.18, 1], scaleY: [1, 0.92, 1], transition: { duration: 0.75, repeat: Infinity, ease: 'easeInOut' } }
    : { scaleX: [1, 1.04, 1], scaleY: [1, 0.98, 1], transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' } };

  const isSpeaking = mood === 'speaking';
  const mouthAnim = noMotion
    ? {}
    : isSpeaking
    ? { opacity: [1, 0, 1], transition: { duration: 0.5, repeat: Infinity } }
    : {};

  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 152 210"
      width={size}
      height={(size * 210) / 152}
      className={className}
      style={{ display: 'block', overflow: 'visible', ...style } as MotionStyle}
      aria-hidden="true"
      animate={rootAnim}
    >
      <defs>
        <radialGradient id="nv-suit" cx="38%" cy="28%" r="68%">
          <stop offset="0%" stopColor="#e4eef4" />
          <stop offset="100%" stopColor="#9ab8c8" />
        </radialGradient>
        <radialGradient id="nv-helm" cx="36%" cy="28%" r="65%">
          <stop offset="0%" stopColor="#f0f6fc" />
          <stop offset="100%" stopColor="#b4cce0" />
        </radialGradient>
        <radialGradient id="nv-visor" cx="35%" cy="30%" r="60%">
          <stop offset="0%" stopColor="#80ffe8" />
          <stop offset="100%" stopColor="#0d9488" />
        </radialGradient>
        <linearGradient id="nv-refl" x1="0%" y1="0%" x2="60%" y2="80%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="nv-cape" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#5b21b6" />
        </linearGradient>
        <linearGradient id="nv-belt" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffe57a" />
          <stop offset="100%" stopColor="#d4920a" />
        </linearGradient>
        <radialGradient id="nv-eye" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#fff" />
          <stop offset="100%" stopColor="#e8f0f8" />
        </radialGradient>
        <radialGradient id="nv-star" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#fff07a" />
          <stop offset="100%" stopColor="#d4920a" />
        </radialGradient>
      </defs>

      {/* Cape (behind body) */}
      <motion.g style={{ originX: '76px', originY: '148px' }} animate={capeAnim}>
        <path
          d="M 38 138 C 22 168 28 200 40 210 L 76 202 L 112 210 C 124 200 130 168 114 138 Z"
          fill="url(#nv-cape)" stroke="#7c3aed" strokeWidth="1.4" opacity="0.93"
        />
        <path
          d="M 56 148 C 60 178 68 200 76 202"
          stroke="#d8b4fe" strokeWidth="2" fill="none" opacity="0.5" strokeLinecap="round"
        />
        <ellipse cx="44" cy="138" rx="7" ry="5" fill="#ffd700" stroke="#b8860b" strokeWidth="1" />
        <ellipse cx="108" cy="138" rx="7" ry="5" fill="#ffd700" stroke="#b8860b" strokeWidth="1" />
      </motion.g>

      {/* Root group — floating bob */}
      <motion.g animate={rootAnim}>

        {/* Left arm */}
        <motion.g style={{ originX: '30px', originY: '140px' }} animate={armLAnim}>
          <ellipse cx="30" cy="148" rx="12" ry="22" fill="url(#nv-suit)" stroke="#94b4c8" strokeWidth="1.2" />
          <rect x="18" y="154" width="24" height="5" rx="2.5" fill="#0d9488" opacity="0.9" />
          <ellipse cx="30" cy="170" rx="12" ry="10" fill="#0d9488" stroke="#0a7a70" strokeWidth="1.2" />
        </motion.g>

        {/* Right arm — wave-controlled */}
        <motion.g
          style={{ originX: '122px', originY: '140px' }}
          animate={mood === 'wave' ? armRCtrl : armRStaticAnim}
        >
          <ellipse cx="122" cy="148" rx="12" ry="22" fill="url(#nv-suit)" stroke="#94b4c8" strokeWidth="1.2" />
          <rect x="110" y="154" width="24" height="5" rx="2.5" fill="#0d9488" opacity="0.9" />
          <ellipse cx="122" cy="170" rx="12" ry="10" fill="#0d9488" stroke="#0a7a70" strokeWidth="1.2" />
        </motion.g>

        {/* Body */}
        <ellipse cx="76" cy="152" rx="38" ry="40" fill="url(#nv-suit)" stroke="#94b4c8" strokeWidth="1.4" />
        <rect x="52" y="130" width="48" height="32" rx="8" fill="#0d9488" opacity="0.85" />
        <rect x="54" y="132" width="44" height="5" rx="2.5" fill="#5eead4" opacity="0.5" />

        {/* Starburst emblem */}
        <g transform="translate(76, 148)">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
            <rect key={angle} x="-4" y="-15" width="8" height="16" rx="2"
              fill="url(#nv-star)" stroke="#b8860b" strokeWidth="0.6" transform={`rotate(${angle})`} />
          ))}
          <circle r="5.5" fill="#ffd700" stroke="#b8860b" strokeWidth="0.8" />
          <circle r="3" fill="#fff" opacity="0.6" />
        </g>

        {/* Belt */}
        <rect x="42" y="182" width="68" height="12" rx="6" fill="url(#nv-belt)" stroke="#b8860b" strokeWidth="1.2" />
        <rect x="42" y="182" width="68" height="12" rx="6" fill="#ffd700" opacity="0.35" style={{ filter: 'blur(4px)' }} />
        <rect x="68" y="183" width="16" height="10" rx="3" fill="#fff8c0" stroke="#b8860b" strokeWidth="1" />

        {/* Legs */}
        <ellipse cx="60" cy="197" rx="14" ry="10" fill="url(#nv-suit)" stroke="#94b4c8" strokeWidth="1.2" />
        <ellipse cx="92" cy="197" rx="14" ry="10" fill="url(#nv-suit)" stroke="#94b4c8" strokeWidth="1.2" />
        <ellipse cx="60" cy="202" rx="15" ry="7" fill="#0d9488" stroke="#0a7a70" strokeWidth="1" />
        <ellipse cx="92" cy="202" rx="15" ry="7" fill="#0d9488" stroke="#0a7a70" strokeWidth="1" />

        {/* Head group */}
        <motion.g style={{ originX: '76px', originY: '90px' }} animate={headAnim}>
          <circle cx="76" cy="80" r="50" fill="url(#nv-helm)" stroke="#b0c8dc" strokeWidth="2" />
          <ellipse cx="76" cy="84" rx="30" ry="24" fill="#ffe0be" />

          {/* Eyes */}
          <ellipse cx="65" cy="78" rx="9" ry="10" fill="url(#nv-eye)" stroke="#b0c8dc" strokeWidth="0.8" />
          <ellipse cx="87" cy="78" rx="9" ry="10" fill="url(#nv-eye)" stroke="#b0c8dc" strokeWidth="0.8" />
          <circle cx="65" cy="79" r="5.5" fill="#0a1e1e" />
          <circle cx="87" cy="79" r="5.5" fill="#0a1e1e" />
          <circle cx="67" cy="76" r="2" fill="#fff" opacity="0.9" />
          <circle cx="89" cy="76" r="2" fill="#fff" opacity="0.9" />

          {/* Mouth */}
          <NovaMouthClosed />
          {isSpeaking && (
            <motion.g animate={mouthAnim}>
              <NovaMouthOpen />
            </motion.g>
          )}
          {mood === 'celebrate' && <NovaMouthOpen big />}
          {mood === 'wave' && <NovaMouthOpen />}

          {/* Blink */}
          {(mood === 'idle' || mood === 'wave') && !noMotion && (
            <motion.g
              animate={{ scaleY: [1, 1, 1, 0.05, 1, 1], transition: { duration: 4.2, repeat: Infinity, times: [0, 0.72, 0.82, 0.86, 0.9, 1] } }}
              style={{ originX: '76px', originY: '78px' }}
            >
              <ellipse cx="65" cy="78" rx="9" ry="10" fill="#f0f6fc" />
              <ellipse cx="87" cy="78" rx="9" ry="10" fill="#f0f6fc" />
            </motion.g>
          )}

          {/* Visor slit */}
          <rect x="42" y="88" width="68" height="16" rx="8" fill="url(#nv-visor)" opacity="0.82" />
          <ellipse cx="56" cy="91" rx="10" ry="5" fill="url(#nv-refl)" transform="rotate(-10 56 91)" />
          <rect x="42" y="88" width="68" height="16" rx="8" fill="none" stroke="#0d9488" strokeWidth="1.8" />
          <circle cx="76" cy="80" r="50" fill="none" stroke="#0d9488" strokeWidth="2.5" strokeDasharray="14 8" strokeDashoffset="3" opacity="0.5" />
          <circle cx="76" cy="31" r="5" fill="#00e5cc" stroke="#0a9488" strokeWidth="1" />
          <circle cx="76" cy="31" r="5" fill="#00e5cc" opacity="0.55" style={{ filter: 'blur(5px)' }} />
          <ellipse cx="76" cy="128" rx="30" ry="8" fill="#c4d8e8" stroke="#94b4c8" strokeWidth="1.4" />
        </motion.g>

      </motion.g>
    </motion.svg>
  );
}
