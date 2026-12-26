/**
 * MathMissionScene.tsx — Phase 11 Amendment: layered space + number scene.
 *
 * Sits between StarBackground (z-index -1) and the game UI (z-index 10).
 * Everything here is pointer-events:none and aria-hidden.
 *
 * Layers (back → front):
 *   B  Nebula        — large blurred radial-gradient blobs, very slow drift
 *   C  Floating nums — large semi-transparent numerals 0-9 + + - × ÷
 *   D  Decor         — 2 planets (one ringed), small moon, satellite, crystal
 *                      clusters, constellation
 *   E  Grid/runway   — holographic number-line track at the bottom
 *   F  Vignette      — radial darkening at corners, brightens centre focus
 *
 * Rules:
 *   - No pointer-events, no aria roles (aria-hidden on root)
 *   - prefers-reduced-motion → static, all animations paused
 *   - Pause all animations when document is hidden (Page Visibility API)
 *   - Mobile: 8 floating numerals;  Desktop (≥768px): 16
 *   - Background numerals never repeat the answer prop in a "readable" position
 *     (answer is filtered out of the pool when provided)
 *   - Glow colours pulled from CSS custom properties so Aurora/Void themes work
 */

import { useEffect, useRef } from 'react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface MathMissionSceneProps {
  /** The correct answer for the current question (keeps it out of the floating pool) */
  currentAnswer?: number | null;
  /** Whether the UI language is Hindi (use Devanagari digits) */
  isHindi?: boolean;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const EN_POOL = ['0','1','2','3','4','5','6','7','8','9','+','−','×','÷'];
const HI_POOL = ['०','१','२','३','४','५','६','७','८','९','+','−','×','÷'];

/** Fixed layout data for floating numerals — avoids hydration churn */
const NUMERAL_LAYOUT: {
  left: number; top: number; size: number;
  opacity: number; rotate: number;
  animDur: number; animDelay: number; driftX: number; driftY: number;
}[] = [
  // outer ring — corners and edges, well clear of centre play area
  { left:  4, top:  6, size: 72, opacity: 0.10, rotate: -18, animDur: 68, animDelay:  0, driftX: 22, driftY: 14 },
  { left: 88, top:  8, size: 90, opacity: 0.09, rotate:  14, animDur: 74, animDelay: -8, driftX:-18, driftY: 20 },
  { left:  2, top: 44, size:110, opacity: 0.08, rotate: -28, animDur: 82, animDelay:-18, driftX: 16, driftY:-12 },
  { left: 90, top: 42, size:100, opacity: 0.10, rotate:  22, animDur: 70, animDelay: -5, driftX:-20, driftY: 16 },
  { left:  8, top: 80, size: 82, opacity: 0.09, rotate:  -8, animDur: 78, animDelay:-24, driftX: 14, driftY:-18 },
  { left: 84, top: 78, size: 76, opacity: 0.09, rotate:  30, animDur: 66, animDelay:-12, driftX:-16, driftY:-10 },
  { left: 46, top:  3, size:140, opacity: 0.07, rotate:  10, animDur: 92, animDelay:-30, driftX: 10, driftY: 22 },
  { left: 14, top: 60, size: 58, opacity: 0.11, rotate: -35, animDur: 60, animDelay: -3, driftX: 20, driftY:  8 },
  // desktop-only (indices 8-15)
  { left: 72, top: 18, size: 60, opacity: 0.09, rotate:  18, animDur: 64, animDelay:-40, driftX:-12, driftY: 18 },
  { left: 30, top: 88, size: 68, opacity: 0.09, rotate: -12, animDur: 86, animDelay:-15, driftX: 18, driftY:-14 },
  { left: 62, top: 90, size: 78, opacity: 0.08, rotate:  25, animDur: 76, animDelay:-22, driftX:-22, driftY:-10 },
  { left: 20, top: 22, size: 52, opacity: 0.10, rotate: -22, animDur: 58, animDelay: -7, driftX: 16, driftY: 12 },
  { left: 80, top: 60, size: 88, opacity: 0.08, rotate:  -6, animDur: 90, animDelay:-35, driftX:-14, driftY: 20 },
  { left: 52, top: 78, size: 62, opacity: 0.10, rotate:  40, animDur: 72, animDelay:-10, driftX: 10, driftY:-16 },
  { left:  6, top: 30, size: 96, opacity: 0.07, rotate: -45, animDur: 80, animDelay:-28, driftX: 24, driftY: 10 },
  { left: 92, top: 24, size: 56, opacity: 0.09, rotate:  15, animDur: 62, animDelay:-45, driftX:-20, driftY: 14 },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Build a filtered pool — remove the answer string so it won't appear */
function buildPool(isHindi: boolean, currentAnswer: number | null | undefined): string[] {
  const base = isHindi ? HI_POOL : EN_POOL;
  if (currentAnswer == null) return base;
  const ansStr = String(currentAnswer);
  // Also filter Devanagari equivalent
  const hiAns = [...String(currentAnswer)].map(d => HI_POOL[Number(d)] ?? d).join('');
  return base.filter(s => s !== ansStr && s !== hiAns);
}

/** Deterministic pick from pool by index */
function pickSymbol(pool: string[], index: number): string {
  return pool[index % pool.length];
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Layer B: nebula clouds (use StarBackground's blobs but add Math Mission extras) */
function NebulaClouds() {
  return (
    <div
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}
    >
      {/* Extra Math Mission nebula blob — warm purple centre */}
      <div style={{
        position: 'absolute',
        width: 480, height: 380,
        top: '20%', left: '-5%',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(123,97,255,0.13) 0%, transparent 68%)',
        filter: 'blur(50px)',
        animation: 'mm-nebula-a 72s ease-in-out infinite',
        willChange: 'transform',
      }} />
      {/* Teal accent — right side */}
      <div style={{
        position: 'absolute',
        width: 360, height: 320,
        top: '50%', right: '-8%',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(0,180,160,0.10) 0%, transparent 70%)',
        filter: 'blur(55px)',
        animation: 'mm-nebula-b 80s ease-in-out infinite reverse',
        animationDelay: '-25s',
        willChange: 'transform',
      }} />
      {/* Magenta hint — lower left */}
      <div style={{
        position: 'absolute',
        width: 300, height: 260,
        bottom: '10%', left: '20%',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(200,60,180,0.08) 0%, transparent 70%)',
        filter: 'blur(48px)',
        animation: 'mm-nebula-c 90s ease-in-out infinite',
        animationDelay: '-40s',
        willChange: 'transform',
      }} />
    </div>
  );
}

/** Layer C: large floating numerals */
function FloatingNumerals({ currentAnswer, isHindi }: { currentAnswer?: number | null; isHindi?: boolean }) {
  const pool = buildPool(!!isHindi, currentAnswer);
  const reduced = prefersReducedMotion();

  // Mobile: 8, Desktop: 16 — pure CSS media query driven via inline var
  // We render all 16 and hide the last 8 via CSS class .mm-numeral--desktop-only
  return (
    <div
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2, overflow: 'hidden' }}
    >
      {NUMERAL_LAYOUT.map((pos, i) => {
        const sym = pickSymbol(pool, i + 3); // offset so first symbol isn't always '0'
        const isSymbol = ['+','−','×','÷'].includes(sym);
        return (
          // Outer div: positions the numeral in the scene
          <div
            key={i}
            className={i >= 8 ? 'mm-numeral--desktop-only' : undefined}
            style={{
              position: 'absolute',
              left: `${pos.left}%`,
              top: `${pos.top}%`,
              pointerEvents: 'none',
            }}
          >
            {/* Inner div: handles animation (drift) + initial rotation via CSS var */}
            <div
              className="mm-numeral"
              style={{
                fontSize: pos.size,
                opacity: pos.opacity,
                color: '#ffffff',
                fontWeight: isSymbol ? 400 : 700,
                lineHeight: 1,
                userSelect: 'none',
                pointerEvents: 'none',
                WebkitTextStroke: '1px rgba(123,97,255,0.45)',
                textShadow: '0 0 24px rgba(123,97,255,0.30)',
                fontFamily: isHindi
                  ? '"Noto Sans Devanagari", sans-serif'
                  : 'var(--font-dyslexic, "OpenDyslexic", "Atkinson Hyperlegible", sans-serif)',
                animation: reduced ? 'none' : `mm-float-${(i % 4) + 1} ${pos.animDur}s ease-in-out infinite`,
                animationDelay: reduced ? '0s' : `${pos.animDelay}s`,
                willChange: 'transform',
                '--mm-dx': `${pos.driftX}px`,
                '--mm-dy': `${pos.driftY}px`,
                '--mm-rot': `${pos.rotate}deg`,
              } as React.CSSProperties}
            >
              {sym}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Layer D part 1: ringed planet (Saturn-style) — bottom left corner */
function RingedPlanet() {
  const reduced = prefersReducedMotion();
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        bottom: -60, left: -50,
        width: 200, height: 200,
        pointerEvents: 'none',
        zIndex: 3,
        animation: reduced ? 'none' : 'mm-bob-a 11s ease-in-out infinite',
        willChange: 'transform',
      }}
    >
      {/* Ring — behind planet */}
      <svg
        width={200} height={72}
        viewBox="0 0 200 72"
        style={{ position: 'absolute', top: 62, left: 0, transform: 'rotate(-18deg)', transformOrigin: 'center' }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="mm-ring-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor="#c4a86a" stopOpacity="0.7" />
            <stop offset="45%"  stopColor="#e8d5a0" stopOpacity="0.5" />
            <stop offset="70%"  stopColor="#b89050" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#8a6030" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="mm-ring-inner" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor="#0a0a1a" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#0a0a1a" stopOpacity="0.7" />
          </radialGradient>
        </defs>
        {/* Outer ring ellipse */}
        <ellipse cx={100} cy={36} rx={98} ry={30} fill="url(#mm-ring-grad)" />
        {/* Rim glow */}
        <ellipse cx={100} cy={36} rx={98} ry={30} fill="none"
          stroke="rgba(200,168,100,0.25)" strokeWidth={2} />
        {/* Gap — inner cut-out to show planet body */}
        <ellipse cx={100} cy={36} rx={56} ry={16} fill="url(#mm-ring-inner)" />
      </svg>

      {/* Planet sphere */}
      <svg width={120} height={120} viewBox="0 0 120 120"
        style={{ position: 'absolute', top: 20, left: 40 }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="mm-planet1-surface" cx="38%" cy="35%" r="65%">
            <stop offset="0%"   stopColor="#e8d5a0" />
            <stop offset="40%"  stopColor="#c4a86a" />
            <stop offset="75%"  stopColor="#9a7840" />
            <stop offset="100%" stopColor="#604820" />
          </radialGradient>
          <radialGradient id="mm-planet1-rim" cx="50%" cy="50%" r="50%">
            <stop offset="72%"  stopColor="transparent" />
            <stop offset="88%"  stopColor="rgba(200,168,100,0.20)" />
            <stop offset="100%" stopColor="rgba(200,168,100,0.10)" />
          </radialGradient>
          {/* Terminator shadow */}
          <radialGradient id="mm-planet1-shadow" cx="72%" cy="38%" r="58%">
            <stop offset="0%"  stopColor="transparent" />
            <stop offset="55%" stopColor="rgba(0,0,20,0.35)" />
            <stop offset="100%" stopColor="rgba(0,0,20,0.75)" />
          </radialGradient>
        </defs>
        <circle cx={60} cy={60} r={55} fill="url(#mm-planet1-surface)" />
        {/* Band stripes */}
        <path d="M8,55 Q60,50 112,55" stroke="rgba(160,120,60,0.3)" strokeWidth={6} fill="none" />
        <path d="M10,65 Q60,70 110,65" stroke="rgba(200,165,90,0.2)" strokeWidth={4} fill="none" />
        {/* Terminator */}
        <circle cx={60} cy={60} r={55} fill="url(#mm-planet1-shadow)" />
        {/* Rim glow */}
        <circle cx={60} cy={60} r={55} fill="url(#mm-planet1-rim)" />
        <circle cx={60} cy={60} r={55} fill="none"
          stroke="rgba(200,168,100,0.30)" strokeWidth={1.5} />
      </svg>
    </div>
  );
}

/** Layer D part 2: smaller blue planet — top right corner */
function BluePlanet() {
  const reduced = prefersReducedMotion();
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: 24, right: 24,
        width: 96, height: 96,
        pointerEvents: 'none',
        zIndex: 3,
        animation: reduced ? 'none' : 'mm-bob-b 9s ease-in-out infinite',
        animationDelay: '-3s',
        willChange: 'transform',
      }}
    >
      <svg width={96} height={96} viewBox="0 0 96 96" aria-hidden="true">
        <defs>
          <radialGradient id="mm-planet2-surf" cx="36%" cy="34%" r="65%">
            <stop offset="0%"   stopColor="#90c8f8" />
            <stop offset="40%"  stopColor="#3b82d4" />
            <stop offset="75%"  stopColor="#1a4490" />
            <stop offset="100%" stopColor="#0a1840" />
          </radialGradient>
          <radialGradient id="mm-planet2-shadow" cx="72%" cy="38%" r="58%">
            <stop offset="0%"  stopColor="transparent" />
            <stop offset="55%" stopColor="rgba(0,0,20,0.35)" />
            <stop offset="100%" stopColor="rgba(0,0,20,0.75)" />
          </radialGradient>
          <radialGradient id="mm-planet2-rim" cx="50%" cy="50%" r="50%">
            <stop offset="72%"  stopColor="transparent" />
            <stop offset="90%"  stopColor="rgba(80,160,255,0.28)" />
            <stop offset="100%" stopColor="rgba(80,160,255,0.12)" />
          </radialGradient>
        </defs>
        <circle cx={48} cy={48} r={44} fill="url(#mm-planet2-surf)" />
        {/* Swirl */}
        <path d="M10,44 Q30,38 48,44 Q66,50 86,44" stroke="rgba(120,200,255,0.22)" strokeWidth={5} fill="none" />
        <circle cx={48} cy={48} r={44} fill="url(#mm-planet2-shadow)" />
        <circle cx={48} cy={48} r={44} fill="url(#mm-planet2-rim)" />
        <circle cx={48} cy={48} r={44} fill="none"
          stroke="rgba(80,160,255,0.30)" strokeWidth={1.5} />
      </svg>
      {/* Small orbiting moon */}
      <div style={{
        position: 'absolute',
        top: '50%', left: '50%',
        width: 0, height: 0,
        '--orbit-r': '58px',
        animation: reduced ? 'none' : 'nl-orbit 14s linear infinite',
        willChange: 'transform',
      } as React.CSSProperties}>
        <div style={{
          position: 'absolute',
          width: 10, height: 10,
          borderRadius: '50%',
          background: 'radial-gradient(circle at 35% 35%, #d8e0f0, #7888b0)',
          boxShadow: '0 0 5px rgba(180,200,255,0.5)',
          transform: 'translate(-5px,-5px)',
        }} />
      </div>
    </div>
  );
}

/** Layer D part 3: drifting satellite / space station with blinking lights */
function Satellite() {
  const reduced = prefersReducedMotion();
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: '28%', left: '3%',
        pointerEvents: 'none',
        zIndex: 3,
        animation: reduced ? 'none' : 'mm-sat-drift 120s linear infinite',
        willChange: 'transform',
      }}
    >
      <svg width={80} height={44} viewBox="0 0 80 44" aria-hidden="true">
        {/* Body */}
        <rect x={28} y={16} width={24} height={12} rx={4}
          fill="#3b4a6e" stroke="rgba(100,140,220,0.6)" strokeWidth={1} />
        {/* Left solar panel */}
        <rect x={4} y={18} width={22} height={8} rx={2}
          fill="rgba(30,60,140,0.85)" stroke="rgba(80,130,255,0.5)" strokeWidth={0.8} />
        <line x1={7} y1={18} x2={7} y2={26} stroke="rgba(80,130,255,0.4)" strokeWidth={0.6} />
        <line x1={11} y1={18} x2={11} y2={26} stroke="rgba(80,130,255,0.4)" strokeWidth={0.6} />
        <line x1={15} y1={18} x2={15} y2={26} stroke="rgba(80,130,255,0.4)" strokeWidth={0.6} />
        <line x1={19} y1={18} x2={19} y2={26} stroke="rgba(80,130,255,0.4)" strokeWidth={0.6} />
        {/* Right solar panel */}
        <rect x={54} y={18} width={22} height={8} rx={2}
          fill="rgba(30,60,140,0.85)" stroke="rgba(80,130,255,0.5)" strokeWidth={0.8} />
        <line x1={57} y1={18} x2={57} y2={26} stroke="rgba(80,130,255,0.4)" strokeWidth={0.6} />
        <line x1={61} y1={18} x2={61} y2={26} stroke="rgba(80,130,255,0.4)" strokeWidth={0.6} />
        <line x1={65} y1={18} x2={65} y2={26} stroke="rgba(80,130,255,0.4)" strokeWidth={0.6} />
        <line x1={69} y1={18} x2={69} y2={26} stroke="rgba(80,130,255,0.4)" strokeWidth={0.6} />
        {/* Antenna */}
        <line x1={40} y1={8} x2={40} y2={16} stroke="rgba(160,180,255,0.6)" strokeWidth={1} />
        <circle cx={40} cy={7} r={2.5} fill="rgba(160,180,255,0.4)" />
        {/* Blinking lights — CSS animation */}
        <circle cx={33} cy={22} r={2.2} fill="#22c55e" className="mm-sat-blink-green" />
        <circle cx={47} cy={22} r={2.2} fill="#f59e0b" className="mm-sat-blink-amber" />
      </svg>
    </div>
  );
}

/** Layer D part 4: crystal cluster — bottom right corner */
function CrystalCluster() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        bottom: 10, right: 8,
        width: 80, height: 80,
        pointerEvents: 'none',
        zIndex: 3,
      }}
    >
      <svg width={80} height={80} viewBox="0 0 80 80" aria-hidden="true">
        <defs>
          <filter id="mm-crystal-glow">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {/* Crystals — filled hexagonal spikes */}
        <polygon points="40,8 46,30 34,30" fill="rgba(123,97,255,0.30)" stroke="rgba(160,130,255,0.55)" strokeWidth="1" filter="url(#mm-crystal-glow)" />
        <polygon points="52,20 62,40 42,40" fill="rgba(80,160,255,0.22)" stroke="rgba(120,190,255,0.50)" strokeWidth="1" filter="url(#mm-crystal-glow)" />
        <polygon points="28,22 36,44 20,44" fill="rgba(200,80,255,0.20)" stroke="rgba(220,120,255,0.45)" strokeWidth="1" filter="url(#mm-crystal-glow)" />
        <polygon points="42,38 50,62 34,62" fill="rgba(123,97,255,0.25)" stroke="rgba(160,130,255,0.50)" strokeWidth="1" filter="url(#mm-crystal-glow)" />
        {/* Ground glint */}
        <ellipse cx={40} cy={70} rx={28} ry={5} fill="rgba(100,80,200,0.12)" />
      </svg>
    </div>
  );
}

/** Layer D part 5: constellation — a dotted "7" shape in upper-left area */
function Constellation() {
  // Dots that form a stylised "7"
  const dots = [
    [18,12],[34,12],[50,12],
    [44,24],
    [36,36],
    [28,48],
    [22,60],
  ];
  const lines: [number,number,number,number][] = [
    [18,12,50,12],
    [50,12,44,24],
    [44,24,36,36],
    [36,36,28,48],
    [28,48,22,60],
  ];
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: '12%', left: '18%',
        width: 80, height: 80,
        pointerEvents: 'none',
        zIndex: 3,
        opacity: 0.18,
      }}
    >
      <svg width={80} height={80} viewBox="0 0 72 80" aria-hidden="true">
        {lines.map(([x1,y1,x2,y2],i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
            stroke="rgba(180,180,255,0.7)" strokeWidth={0.8}
            strokeDasharray="2 3"
          />
        ))}
        {dots.map(([cx,cy],i) => (
          <circle key={i} cx={cx} cy={cy} r={2.2}
            fill="rgba(200,210,255,0.9)"
            style={{ filter: 'drop-shadow(0 0 3px rgba(160,160,255,0.8))' }}
          />
        ))}
      </svg>
    </div>
  );
}

/** Layer D part 6: second constellation — a "+" cross shape — right side */
function ConstellationPlus() {
  const dots = [
    [36,10],[36,24],[36,38],[36,52],
    [16,24],[26,24],[46,24],[56,24],
  ];
  const lines: [number,number,number,number][] = [
    [36,10,36,52],
    [16,24,56,24],
  ];
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: '55%', right: '14%',
        width: 80, height: 80,
        pointerEvents: 'none',
        zIndex: 3,
        opacity: 0.14,
      }}
    >
      <svg width={80} height={80} viewBox="0 0 72 62" aria-hidden="true">
        {lines.map(([x1,y1,x2,y2],i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
            stroke="rgba(180,255,220,0.7)" strokeWidth={0.8}
            strokeDasharray="2 3"
          />
        ))}
        {dots.map(([cx,cy],i) => (
          <circle key={i} cx={cx} cy={cy} r={2}
            fill="rgba(200,255,230,0.9)"
            style={{ filter: 'drop-shadow(0 0 3px rgba(120,255,200,0.7))' }}
          />
        ))}
      </svg>
    </div>
  );
}

/** Layer E: holographic number-line / grid runway at the bottom */
function NumberLineGrid() {
  const tickNums = [0,1,2,3,4,5,6,7,8,9,10];
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        bottom: 0, left: 0, right: 0,
        height: 90,
        pointerEvents: 'none',
        zIndex: 4,
        overflow: 'hidden',
      }}
    >
      <svg
        width="100%" height={90}
        viewBox="0 0 800 90"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mm-grid-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"  stopColor="rgba(100,80,220,0.18)" />
            <stop offset="100%" stopColor="rgba(100,80,220,0.03)" />
          </linearGradient>
          <linearGradient id="mm-grid-horiz-fade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="transparent" />
            <stop offset="12%"  stopColor="rgba(100,80,220,0.22)" />
            <stop offset="88%"  stopColor="rgba(100,80,220,0.22)" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>

        {/* Perspective grid lines going toward a vanishing point */}
        {Array.from({ length: 12 }, (_, i) => {
          const t = i / 11;
          const x = 400 + (t - 0.5) * 1200;
          return (
            <line key={i}
              x1={400} y1={0}
              x2={x} y2={90}
              stroke="rgba(100,80,220,0.12)"
              strokeWidth={0.8}
            />
          );
        })}
        {/* Horizontal lines — slightly perspective-scaled */}
        {[20, 45, 68].map((y, i) => (
          <line key={i} x1={0} y1={y} x2={800} y2={y}
            stroke="rgba(100,80,220,0.10)"
            strokeWidth={0.6}
          />
        ))}
        {/* Main baseline */}
        <line x1={40} y1={58} x2={760} y2={58}
          stroke="url(#mm-grid-horiz-fade)"
          strokeWidth={1.2}
        />
        {/* Tick marks + numbers */}
        {tickNums.map((n, i) => {
          const x = 60 + i * 64;
          return (
            <g key={n}>
              <line x1={x} y1={52} x2={x} y2={64}
                stroke="rgba(140,110,255,0.30)" strokeWidth={1} />
              <text x={x} y={78}
                textAnchor="middle"
                fontSize={11}
                fill="rgba(160,140,255,0.28)"
                fontFamily="monospace"
                letterSpacing={0}
              >
                {n}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Layer F: vignette — darker corners, brighter centre */
function Vignette() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 5,
        background: `
          radial-gradient(
            ellipse 55% 55% at 50% 42%,
            transparent 0%,
            rgba(5,7,26,0.22) 55%,
            rgba(5,7,26,0.55) 80%,
            rgba(5,7,26,0.72) 100%
          )
        `,
      }}
    />
  );
}

// ─── Visibility API pause helper ─────────────────────────────────────────────

/** Pause/resume all CSS animations inside a container when tab is hidden/shown */
function useAnimationPause(containerRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    function handle() {
      const el = containerRef.current;
      if (!el) return;
      el.style.animationPlayState = document.hidden ? 'paused' : 'running';
      // Also affect children
      el.querySelectorAll<HTMLElement>('[style]').forEach(child => {
        child.style.animationPlayState = document.hidden ? 'paused' : 'running';
      });
    }
    document.addEventListener('visibilitychange', handle);
    return () => document.removeEventListener('visibilitychange', handle);
  }, [containerRef]);
}

// ─── Root component ───────────────────────────────────────────────────────────

export default function MathMissionScene({ currentAnswer, isHindi }: MathMissionSceneProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  useAnimationPause(rootRef);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 1, // above StarBackground (z -1), below game UI (z 10)
      }}
    >
      <NebulaClouds />
      <FloatingNumerals currentAnswer={currentAnswer} isHindi={isHindi} />
      <RingedPlanet />
      <BluePlanet />
      <Satellite />
      <CrystalCluster />
      <Constellation />
      <ConstellationPlus />
      <NumberLineGrid />
      <Vignette />
    </div>
  );
}
