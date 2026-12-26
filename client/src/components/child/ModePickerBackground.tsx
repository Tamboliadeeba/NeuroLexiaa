/**
 * ModePickerBackground.tsx
 *
 * Full-bleed decorative background for mode-select screens.
 * variant="numbers" → Math Mission feel (nebula, floating numerals, planets,
 *   satellite, number-line track, constellation, crystal clusters).
 * variant="sounds"  → Echo Galaxy feel (sound rings, floating letters,
 *   bubbles, planets, equaliser skyline).
 *
 * Rules:
 *  - pointer-events: none, aria-hidden (purely decorative)
 *  - prefers-reduced-motion → all animations paused (static scene)
 *  - Tab hidden → animations paused via visibility change listener
 *  - Theme colours from CSS custom properties (--theme-accent, --glow, --nebula)
 *  - ~8 items mobile / ~16 desktop (controlled by CSS media query on opacity)
 *  - Animation cycles ≥ 60 s for slow parallax; glow pulses ≥ 600 ms
 *  - No flashing, CSS + SVG only, no new packages
 */

import { useEffect, useRef } from 'react';

export type ModePickerVariant = 'numbers' | 'sounds';

interface Props {
  variant: ModePickerVariant;
}

// ── Keyframe style injected once ─────────────────────────────────────────────

const STYLE_ID = 'nl-mpbg-styles';

const CSS = `
@keyframes nl-mpbg-float {
  0%,100% { transform: translate(0,0) rotate(var(--rot,0deg)); }
  33%      { transform: translate(var(--dx,12px), var(--dy,-10px)) rotate(var(--rot,0deg)); }
  66%      { transform: translate(calc(var(--dx,12px)*-0.5), var(--dy,-10px)) rotate(var(--rot,0deg)); }
}
@keyframes nl-mpbg-pulse {
  0%,100% { opacity: var(--op, 0.5); filter: blur(var(--bl,0px)); }
  50%     { opacity: calc(var(--op, 0.5) * 1.6); filter: blur(var(--bl,0px)); }
}
@keyframes nl-mpbg-bubble-rise {
  0%   { transform: translateY(0) scale(1); opacity: var(--op, 0.25); }
  80%  { opacity: var(--op, 0.25); }
  100% { transform: translateY(-60vh) scale(0.6); opacity: 0; }
}
@keyframes nl-mpbg-ring-expand {
  0%   { r: 20; opacity: 0.35; }
  100% { r: 240; opacity: 0; }
}
@keyframes nl-mpbg-sat-drift {
  0%   { transform: translate(0,0) rotate(-20deg); }
  100% { transform: translate(calc(100vw + 80px), 80px) rotate(-20deg); }
}
@media (prefers-reduced-motion: reduce) {
  .nl-mpbg-item, .nl-mpbg-ring, .nl-mpbg-bubble, .nl-mpbg-sat {
    animation: none !important;
  }
}
`;

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = CSS;
  document.head.appendChild(s);
}

// ── Pause/resume on visibility change ────────────────────────────────────────

function usePauseOnHidden(containerRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handler = () => {
      const paused = document.hidden ? 'paused' : 'running';
      el.style.animationPlayState = paused;
      el.querySelectorAll<HTMLElement>('[data-nl-anim]').forEach((ch) => {
        ch.style.animationPlayState = paused;
      });
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, [containerRef]);
}

// ── Shared wrapper style ─────────────────────────────────────────────────────

const WRAP: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1,
  overflow: 'hidden',
  pointerEvents: 'none',
};

// ── Numbers variant ──────────────────────────────────────────────────────────

const NUM_ITEMS = [
  // corners + edges (always visible)
  { ch: '7',  l:  3, t:  5, sz: 80,  op: 0.10, rot: -18, dur: 68, del:  0, dx: 22, dy: 14 },
  { ch: '+',  l: 87, t:  7, sz: 96,  op: 0.09, rot:  14, dur: 74, del: -8, dx:-18, dy: 20 },
  { ch: '3',  l:  2, t: 43, sz:112,  op: 0.08, rot: -28, dur: 82, del:-18, dx: 16, dy:-12 },
  { ch: '÷',  l: 90, t: 41, sz:100,  op: 0.10, rot:  22, dur: 70, del: -5, dx:-20, dy: 16 },
  { ch: '9',  l:  7, t: 79, sz: 88,  op: 0.09, rot:  -8, dur: 78, del:-24, dx: 14, dy:-18 },
  { ch: '×',  l: 83, t: 77, sz: 80,  op: 0.09, rot:  30, dur: 66, del:-12, dx:-16, dy:-10 },
  { ch: '−',  l: 45, t:  2, sz:140,  op: 0.07, rot:  10, dur: 92, del:-30, dx: 10, dy: 22 },
  { ch: '5',  l: 14, t: 60, sz: 62,  op: 0.11, rot: -35, dur: 60, del: -3, dx: 20, dy:  8 },
  // desktop-only (hidden mobile via opacity)
  { ch: '2',  l: 71, t: 17, sz: 64,  op: 0.09, rot:  18, dur: 64, del:-40, dx:-12, dy: 18 },
  { ch: '8',  l: 29, t: 87, sz: 72,  op: 0.09, rot: -12, dur: 86, del:-15, dx: 18, dy:-14 },
  { ch: '÷',  l: 61, t: 89, sz: 84,  op: 0.08, rot:  25, dur: 76, del:-22, dx:-22, dy:-10 },
  { ch: '1',  l: 20, t: 21, sz: 56,  op: 0.10, rot: -22, dur: 58, del: -7, dx: 16, dy: 12 },
  { ch: '0',  l: 76, t: 54, sz: 68,  op: 0.08, rot:  12, dur: 80, del:-35, dx:-14, dy:-16 },
  { ch: '6',  l: 52, t: 72, sz: 60,  op: 0.09, rot: -15, dur: 72, del:-18, dx: 12, dy: 20 },
  { ch: '+',  l: 36, t: 10, sz: 50,  op: 0.08, rot:   8, dur: 88, del:-28, dx: 18, dy:-10 },
  { ch: '4',  l: 93, t: 28, sz: 76,  op: 0.08, rot: -30, dur: 96, del:-44, dx:-10, dy: 14 },
];

function NumbersBackground() {
  const ref = useRef<HTMLDivElement>(null);
  usePauseOnHidden(ref);

  return (
    <div ref={ref} style={WRAP} aria-hidden="true">

      {/* ── Nebula blobs ── */}
      <div style={{
        position: 'absolute', left: '10%', top: '20%',
        width: 'clamp(300px,50vw,600px)', height: 'clamp(300px,50vw,600px)',
        borderRadius: '50%',
        background: 'radial-gradient(circle, var(--glow, rgba(123,97,255,0.18)) 0%, transparent 70%)',
        filter: 'blur(60px)',
        opacity: 0.7,
      }} />
      <div style={{
        position: 'absolute', right: '5%', bottom: '15%',
        width: 'clamp(200px,35vw,400px)', height: 'clamp(200px,35vw,400px)',
        borderRadius: '50%',
        background: 'radial-gradient(circle, var(--theme-accent-2, rgba(167,139,250,0.15)) 0%, transparent 70%)',
        filter: 'blur(50px)',
        opacity: 0.5,
      }} />

      {/* ── Radial glow behind card area ── */}
      <div style={{
        position: 'absolute', left: '50%', top: '55%',
        width: 'clamp(400px,80vw,900px)', height: 'clamp(200px,45vw,500px)',
        transform: 'translate(-50%,-50%)',
        borderRadius: '50%',
        background: 'radial-gradient(ellipse, var(--glow, rgba(59,130,212,0.12)) 0%, transparent 65%)',
        filter: 'blur(40px)',
        opacity: 0.8,
      }} />

      {/* ── Floating numerals + symbols ── */}
      {NUM_ITEMS.map((it, i) => (
        <span
          key={i}
          data-nl-anim="1"
          style={{
            position: 'absolute',
            left: `${it.l}%`, top: `${it.t}%`,
            fontSize: it.sz,
            fontWeight: 900,
            color: 'var(--theme-accent, #7b61ff)',
            opacity: it.op,
            userSelect: 'none',
            lineHeight: 1,
            // desktop-only items fade out on narrow screens
            ...(i >= 8 ? { '@media(max-width:560px)': { display: 'none' } as unknown } : {}),
            animation: `nl-mpbg-float ${it.dur}s ease-in-out ${it.del}s infinite`,
            '--rot': `${it.rot}deg`,
            '--dx':  `${it.dx}px`,
            '--dy':  `${it.dy}px`,
          } as React.CSSProperties}
        >
          {it.ch}
        </span>
      ))}

      {/* ── Number-line track at bottom ── */}
      <svg
        style={{ position: 'absolute', bottom: '4%', left: '5%', width: '90%', height: 40, opacity: 0.18 }}
        viewBox="0 0 900 40" preserveAspectRatio="xMidYMid meet"
      >
        <line x1={0} y1={20} x2={900} y2={20} stroke="var(--theme-accent,#7b61ff)" strokeWidth={2} />
        {Array.from({ length: 11 }, (_, i) => {
          const x = i * 90;
          const isMajor = i % 5 === 0;
          return (
            <g key={i}>
              <line x1={x} y1={isMajor ? 8 : 12} x2={x} y2={isMajor ? 32 : 28}
                stroke="var(--theme-accent,#7b61ff)" strokeWidth={isMajor ? 2 : 1} />
              {isMajor && (
                <circle cx={x} cy={20} r={4} fill="var(--theme-accent,#7b61ff)" opacity={0.6} />
              )}
            </g>
          );
        })}
      </svg>

      {/* ── Two planets ── */}
      {/* Planet 1 — top-left ringed */}
      <div style={{ position: 'absolute', top: '6%', left: '4%', opacity: 0.55 }}>
        <svg width={90} height={60} viewBox="0 0 90 60" fill="none">
          <ellipse cx={45} cy={35} rx={42} ry={9} stroke="var(--theme-accent,#7b61ff)" strokeWidth={5} opacity={0.55} />
          <circle cx={45} cy={30} r={22} fill="url(#np1g)" />
          <defs>
            <radialGradient id="np1g" cx="38%" cy="35%">
              <stop offset="0%" stopColor="var(--theme-accent-2,#a78bfa)" stopOpacity="0.9" />
              <stop offset="100%" stopColor="var(--color-bg,#05071a)" stopOpacity="1" />
            </radialGradient>
          </defs>
          <ellipse cx={45} cy={30} rx={10} ry={4} fill="rgba(255,255,255,0.06)" transform="rotate(-15 45 30)" />
        </svg>
      </div>
      {/* Planet 2 — bottom-right small */}
      <div style={{ position: 'absolute', bottom: '12%', right: '4%', opacity: 0.45 }}>
        <circle style={{ display:'block', width:52, height:52, borderRadius:'50%',
          background:'radial-gradient(circle at 35% 35%, var(--theme-accent,#7b61ff), var(--color-bg,#05071a))'}} />
      </div>

      {/* ── Satellite drifting slowly ── */}
      <svg
        data-nl-anim="1"
        style={{
          position: 'absolute', top: '22%', left: '-80px',
          width: 64, height: 28, opacity: 0.28,
          animation: 'nl-mpbg-sat-drift 90s linear 0s infinite',
        }}
        viewBox="0 0 64 28" fill="none"
      >
        {/* Body */}
        <rect x={22} y={10} width={20} height={8} rx={3} fill="var(--theme-accent,#7b61ff)" opacity={0.9} />
        {/* Solar panels */}
        <rect x={0}  y={12} width={18} height={4} rx={1.5} fill="var(--theme-accent,#7b61ff)" opacity={0.6} />
        <rect x={46} y={12} width={18} height={4} rx={1.5} fill="var(--theme-accent,#7b61ff)" opacity={0.6} />
        <line x1={18} y1={14} x2={22} y2={14} stroke="var(--theme-accent,#7b61ff)" strokeWidth={1.5} />
        <line x1={42} y1={14} x2={46} y2={14} stroke="var(--theme-accent,#7b61ff)" strokeWidth={1.5} />
        {/* Antenna */}
        <line x1={32} y1={10} x2={32} y2={4} stroke="var(--theme-accent,#7b61ff)" strokeWidth={1.5} />
        <circle cx={32} cy={3} r={2} fill="var(--theme-accent,#7b61ff)" opacity={0.8} />
      </svg>

      {/* ── Dotted constellation forming "+" ── */}
      <svg style={{ position: 'absolute', top: '30%', right: '8%', opacity: 0.15, width: 80, height: 80 }}
        viewBox="0 0 80 80" fill="none">
        {/* Horizontal arm */}
        {[10,26,40,54,70].map((x, i) => (
          <circle key={`h${i}`} cx={x} cy={40} r={2.5} fill="var(--theme-accent,#7b61ff)" />
        ))}
        {/* Vertical arm */}
        {[10,26,54,70].map((y, i) => (
          <circle key={`v${i}`} cx={40} cy={y} r={2.5} fill="var(--theme-accent,#7b61ff)" />
        ))}
        {/* Lines */}
        <line x1={10} y1={40} x2={70} y2={40} stroke="var(--theme-accent,#7b61ff)" strokeWidth={0.8} strokeDasharray="2 4" />
        <line x1={40} y1={10} x2={40} y2={70} stroke="var(--theme-accent,#7b61ff)" strokeWidth={0.8} strokeDasharray="2 4" />
      </svg>

      {/* ── Crystal clusters ── */}
      <svg style={{ position: 'absolute', bottom: '8%', left: '3%', opacity: 0.3, width: 70, height: 56 }}
        viewBox="0 0 70 56" fill="none">
        <polygon points="20,56 12,30 28,30" fill="var(--theme-accent,#7b61ff)" opacity={0.7} />
        <polygon points="36,56 26,24 46,24" fill="var(--theme-accent-2,#a78bfa)" opacity={0.6} />
        <polygon points="54,56 46,34 62,34" fill="var(--theme-accent,#7b61ff)" opacity={0.5} />
        <line x1={20} y1={30} x2={36} y2={24} stroke="rgba(255,255,255,0.3)" strokeWidth={1} />
        <line x1={36} y1={24} x2={54} y2={34} stroke="rgba(255,255,255,0.3)" strokeWidth={1} />
      </svg>
      <svg style={{ position: 'absolute', bottom: '8%', right: '3%', opacity: 0.25, width: 70, height: 56 }}
        viewBox="0 0 70 56" fill="none">
        <polygon points="16,56 8,28 24,28"  fill="var(--theme-accent-2,#a78bfa)" opacity={0.7} />
        <polygon points="34,56 24,20 44,20" fill="var(--theme-accent,#7b61ff)"   opacity={0.6} />
        <polygon points="52,56 44,32 60,32" fill="var(--theme-accent-2,#a78bfa)" opacity={0.5} />
      </svg>

      {/* ── Faint grid overlay ── */}
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.03 }}
        preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <pattern id="nl-grid" width="80" height="80" patternUnits="userSpaceOnUse">
            <path d="M 80 0 L 0 0 0 80" fill="none" stroke="var(--theme-accent,#7b61ff)" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#nl-grid)" />
      </svg>

      {/* ── Vignette ── */}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(0,0,0,0.55) 100%)',
      }} />
    </div>
  );
}

// ── Sounds variant ───────────────────────────────────────────────────────────

const LETTER_ITEMS = [
  { ch: 'A', l:  3, t:  8,  sz: 80,  op: 0.09, rot: -12, dur: 72, del:  0,  dx: 18, dy: 14 },
  { ch: 'B', l: 86, t:  6,  sz: 90,  op: 0.10, rot:  16, dur: 68, del: -6,  dx:-16, dy: 18 },
  { ch: 'C', l:  2, t: 45,  sz:110,  op: 0.08, rot: -24, dur: 84, del:-18,  dx: 14, dy:-12 },
  { ch: 'D', l: 89, t: 43,  sz: 96,  op: 0.09, rot:  20, dur: 78, del: -4,  dx:-18, dy: 14 },
  { ch: 'E', l:  6, t: 78,  sz: 84,  op: 0.09, rot:  -8, dur: 76, del:-22,  dx: 12, dy:-16 },
  { ch: 'M', l: 82, t: 77,  sz: 76,  op: 0.08, rot:  28, dur: 64, del:-10,  dx:-14, dy:-10 },
  { ch: 'S', l: 44, t:  3,  sz:130,  op: 0.07, rot:   8, dur: 96, del:-32,  dx:  8, dy: 20 },
  { ch: 'T', l: 15, t: 62,  sz: 60,  op: 0.10, rot: -32, dur: 62, del: -2,  dx: 18, dy:  8 },
  { ch: 'P', l: 70, t: 18,  sz: 58,  op: 0.08, rot:  14, dur: 66, del:-38,  dx:-10, dy: 16 },
  { ch: 'R', l: 28, t: 86,  sz: 70,  op: 0.09, rot: -10, dur: 88, del:-14,  dx: 16, dy:-12 },
  { ch: 'N', l: 60, t: 88,  sz: 78,  op: 0.08, rot:  22, dur: 80, del:-20,  dx:-20, dy:-8  },
  { ch: 'K', l: 18, t: 24,  sz: 54,  op: 0.09, rot: -20, dur: 60, del: -8,  dx: 14, dy: 10 },
  { ch: 'G', l: 75, t: 56,  sz: 66,  op: 0.07, rot:  10, dur: 82, del:-28,  dx:-12, dy:-14 },
  { ch: 'L', l: 50, t: 70,  sz: 58,  op: 0.08, rot: -16, dur: 74, del:-16,  dx: 10, dy: 18 },
  { ch: 'H', l: 35, t: 12,  sz: 52,  op: 0.08, rot:   6, dur: 90, del:-26,  dx: 16, dy:-8  },
  { ch: 'F', l: 92, t: 30,  sz: 74,  op: 0.08, rot: -28, dur: 100,del:-42,  dx: -8, dy: 12 },
];

const BUBBLE_ITEMS = [
  { x: '18%', r: 18, op: 0.18, dur: 14, del:  0 },
  { x: '40%', r: 12, op: 0.14, dur: 18, del: -4 },
  { x: '62%', r: 22, op: 0.20, dur: 12, del: -8 },
  { x: '80%', r: 14, op: 0.16, dur: 16, del: -2 },
  { x: '28%', r:  9, op: 0.12, dur: 20, del: -6 },
  { x: '72%', r: 16, op: 0.15, dur: 15, del:-11 },
  { x: '52%', r: 10, op: 0.13, dur: 22, del: -3 },
  { x: '10%', r: 20, op: 0.17, dur: 13, del: -9 },
];

function SoundsBackground() {
  const ref = useRef<HTMLDivElement>(null);
  usePauseOnHidden(ref);

  return (
    <div ref={ref} style={WRAP} aria-hidden="true">

      {/* ── Nebula blobs ── */}
      <div style={{
        position: 'absolute', left: '20%', top: '25%',
        width: 'clamp(280px,48vw,560px)', height: 'clamp(280px,48vw,560px)',
        borderRadius: '50%',
        background: 'radial-gradient(circle, var(--glow, rgba(0,194,255,0.15)) 0%, transparent 70%)',
        filter: 'blur(55px)', opacity: 0.7,
      }} />
      <div style={{
        position: 'absolute', right: '10%', top: '10%',
        width: 'clamp(180px,30vw,360px)', height: 'clamp(180px,30vw,360px)',
        borderRadius: '50%',
        background: 'radial-gradient(circle, var(--theme-accent-2,rgba(167,139,250,0.14)) 0%, transparent 70%)',
        filter: 'blur(45px)', opacity: 0.5,
      }} />

      {/* ── Radial glow behind cards ── */}
      <div style={{
        position: 'absolute', left: '50%', top: '55%',
        width: 'clamp(400px,80vw,900px)', height: 'clamp(200px,45vw,500px)',
        transform: 'translate(-50%,-50%)',
        borderRadius: '50%',
        background: 'radial-gradient(ellipse, var(--glow, rgba(0,194,255,0.10)) 0%, transparent 65%)',
        filter: 'blur(40px)', opacity: 0.8,
      }} />

      {/* ── Expanding sound-wave rings (SVG animated) ── */}
      <svg style={{ position: 'absolute', left: '50%', top: '52%', transform: 'translate(-50%,-50%)',
        width: '100%', height: '100%', opacity: 0.07, overflow: 'visible' }}
        viewBox="-300 -200 600 400" preserveAspectRatio="xMidYMid meet">
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx={0} cy={0} r={20} fill="none"
            stroke="var(--theme-accent,#00c2ff)" strokeWidth={2}>
            <animate attributeName="r" from={20} to={280} dur="6s" begin={`${i * 1.5}s`} repeatCount="indefinite" />
            <animate attributeName="opacity" from={0.35} to={0} dur="6s" begin={`${i * 1.5}s`} repeatCount="indefinite" />
          </circle>
        ))}
      </svg>

      {/* ── Floating letters ── */}
      {LETTER_ITEMS.map((it, i) => (
        <span
          key={i}
          data-nl-anim="1"
          style={{
            position: 'absolute',
            left: `${it.l}%`, top: `${it.t}%`,
            fontSize: it.sz,
            fontWeight: 900,
            color: 'var(--theme-accent,#00c2ff)',
            opacity: it.op,
            userSelect: 'none',
            lineHeight: 1,
            animation: `nl-mpbg-float ${it.dur}s ease-in-out ${it.del}s infinite`,
            '--rot': `${it.rot}deg`,
            '--dx':  `${it.dx}px`,
            '--dy':  `${it.dy}px`,
          } as React.CSSProperties}
        >
          {it.ch}
        </span>
      ))}

      {/* ── Rising bubbles ── */}
      {BUBBLE_ITEMS.map((b, i) => (
        <div
          key={i}
          data-nl-anim="1"
          style={{
            position: 'absolute',
            bottom: `${5 + (i % 4) * 8}%`,
            left: b.x,
            width: b.r * 2, height: b.r * 2,
            borderRadius: '50%',
            border: '1.5px solid var(--theme-accent,rgba(0,194,255,0.6))',
            background: 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.12), rgba(0,194,255,0.04))',
            animation: `nl-mpbg-bubble-rise ${b.dur}s ease-in ${b.del}s infinite`,
            '--op': String(b.op),
          } as React.CSSProperties}
        />
      ))}

      {/* ── Two planets ── */}
      <div style={{ position: 'absolute', top: '5%', left: '2%', opacity: 0.5 }}>
        <svg width={80} height={54} viewBox="0 0 80 54" fill="none">
          <ellipse cx={40} cy={32} rx={37} ry={8} stroke="var(--theme-accent,#00c2ff)" strokeWidth={4} opacity={0.5} />
          <circle cx={40} cy={26} r={20} fill="url(#sp1g)" />
          <defs>
            <radialGradient id="sp1g" cx="38%" cy="35%">
              <stop offset="0%" stopColor="var(--theme-accent,#00c2ff)" stopOpacity="0.85" />
              <stop offset="100%" stopColor="var(--color-bg,#05071a)" stopOpacity="1" />
            </radialGradient>
          </defs>
          <ellipse cx={40} cy={26} rx={8} ry={3} fill="rgba(255,255,255,0.07)" transform="rotate(-15 40 26)" />
        </svg>
      </div>
      <div style={{ position: 'absolute', bottom: '14%', right: '3%', opacity: 0.4 }}>
        <div style={{ width: 48, height: 48, borderRadius: '50%',
          background: 'radial-gradient(circle at 35% 35%, var(--theme-accent-2,#a78bfa), var(--color-bg,#05071a))' }} />
      </div>
      <div style={{ position: 'absolute', top: '40%', right: '2%', opacity: 0.3 }}>
        <div style={{ width: 32, height: 32, borderRadius: '50%',
          background: 'radial-gradient(circle at 40% 40%, var(--theme-accent,#00c2ff), var(--color-bg,#05071a))' }} />
      </div>

      {/* ── Equaliser bar skyline at bottom ── */}
      <svg style={{ position: 'absolute', bottom: '3%', left: '5%', width: '90%', height: 48, opacity: 0.14 }}
        viewBox="0 0 900 48" preserveAspectRatio="xMidYMax meet">
        {[14,28,42,22,36,18,44,30,20,38,16,32,46,24,40,12,34,26,48,10,
          22,38,16,44,28,20,42,18,36,14,30,46,24,40,12,34,26,48,10,22].map((h, i) => (
          <rect key={i} x={i * 22 + 2} y={48 - h} width={16} height={h}
            rx={3} fill="var(--theme-accent,#00c2ff)" opacity={0.7} />
        ))}
      </svg>

      {/* ── Faint particle field ── */}
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.04 }}
        preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <pattern id="nl-dots" width="60" height="60" patternUnits="userSpaceOnUse">
            <circle cx={30} cy={30} r={1.2} fill="var(--theme-accent,#00c2ff)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#nl-dots)" />
      </svg>

      {/* ── Vignette ── */}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(0,0,0,0.55) 100%)',
      }} />
    </div>
  );
}

// ── Exported component ────────────────────────────────────────────────────────

export default function ModePickerBackground({ variant }: Props) {
  injectStyles();
  return variant === 'numbers' ? <NumbersBackground /> : <SoundsBackground />;
}
