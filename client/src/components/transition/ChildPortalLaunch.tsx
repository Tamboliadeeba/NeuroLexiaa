/**
 * ChildPortalLaunch.tsx
 *
 * Full-screen overlay transition played ONLY when the user clicks the
 * "Child Portal" button on the landing page.
 *
 * Architecture
 * ────────────
 * - Rendered via ReactDOM.createPortal into document.body so it sits above
 *   everything (z-index: 9999) without affecting layout.
 * - A canvas draws the starfield background (DPR-aware, capped at 2×).
 * - The rocket is a plain <div> containing a hand-built SVG; its position is
 *   written directly via style.transform — no React state per frame.
 * - Particles (cartoon puffs + sparks) are pooled canvas objects drawn in the
 *   same RAF loop.
 * - The portal ring is a CSS div animated with the Web Animations API.
 * - The state machine (idle→launching→swapped→revealing→idle) is tracked with
 *   a ref so the RAF callback always sees the current value without re-renders.
 *
 * Accessibility
 * ────────────
 * - aria-hidden="true" on the entire overlay.
 * - A polite aria-live region announces the launch in the active language.
 * - The app root gets inert while the overlay is active.
 * - Focus goes to the child portal's main heading after reveal.
 * - A bilingual Skip button appears after SKIP_SHOW_AT_MS.
 *
 * prefers-reduced-motion
 * ──────────────────────
 * A simple 300 ms cross-fade is used; no rocket, no particles, no sound.
 *
 * @see childPortalLaunchConfig.ts for all tunables.
 * @see childPortalLaunchAudio.ts  for synthesised sounds.
 */

import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  TOTAL_MS,
  LAUNCH_MS,
  PORTAL_OPEN_AT_MS,
  WARP_START_MS,
  PAGE_SWAP_AT_MS,
  WARP_END_MS,
  REVEAL_MS,
  ROCKET_SIZE_VH,
  ROCKET_START,
  ROCKET_END,
  ROCKET_ANGLE_MODE,
  PORTAL_SIZE_VMIN,
  PORTAL_COLORS,
  SHOW_PORTAL_RING,
  PARTICLE_POOL_SIZE,
  WATCHDOG_MS,
  ROUTE_READY_TIMEOUT_MS,
  SKIP_SHOW_AT_MS,
} from './childPortalLaunchConfig';
import { buildLaunchAudio, type LaunchAudio } from './childPortalLaunchAudio';

// ─── Types ────────────────────────────────────────────────────────────────────

type LaunchState = 'idle' | 'launching' | 'swapped' | 'revealing';

interface Particle {
  active: boolean;
  x: number; y: number;
  vx: number; vy: number;
  life: number;          // 0..1, decreases each frame
  decay: number;         // life lost per second
  size: number;
  rot: number;
  rotV: number;
  type: 'puff' | 'spark';
  /** Purple tint amount 0..1 (exhaust gets a hint of portal colour near ring) */
  tint: number;
}

// ─── Rocket SVG ───────────────────────────────────────────────────────────────
// Flat-style cartoon rocket: red nose, white body, blue window, red fins,
// flickering flame. Thick outlines, simple highlights. No emojis.

function CartoonRocketSvg() {
  return (
    <svg
      viewBox="0 0 80 160"
      width="100%"
      height="100%"
      aria-hidden="true"
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        <radialGradient id="cpl-win" cx="36%" cy="28%" r="68%">
          <stop offset="0%"   stopColor="#d0eeff" />
          <stop offset="48%"  stopColor="#2a7cff" />
          <stop offset="100%" stopColor="#06184a" />
        </radialGradient>
        <linearGradient id="cpl-body" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor="#d0d4e8" />
          <stop offset="50%"  stopColor="#ffffff" />
          <stop offset="100%" stopColor="#b0b6cc" />
        </linearGradient>
        <radialGradient id="cpl-flame" cx="50%" cy="0%" r="100%">
          <stop offset="0%"   stopColor="#fff7a0" />
          <stop offset="40%"  stopColor="#ff9200" />
          <stop offset="100%" stopColor="#ff3200" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ── Left fin ── */}
      <path d="M22 108 L6 138 L26 118 Z"
            fill="#e02020" stroke="#8a0000" strokeWidth="2.2" strokeLinejoin="round" />
      {/* ── Right fin ── */}
      <path d="M58 108 L74 138 L54 118 Z"
            fill="#e02020" stroke="#8a0000" strokeWidth="2.2" strokeLinejoin="round" />
      {/* ── Centre fin (small) ── */}
      <path d="M36 118 L40 140 L44 118 Z"
            fill="#c81414" stroke="#8a0000" strokeWidth="1.8" strokeLinejoin="round" />

      {/* ── Nozzle ── */}
      <path d="M30 124 Q28 136 40 140 Q52 136 50 124 Z"
            fill="#383858" stroke="#1a1a30" strokeWidth="1.8" />

      {/* ── Body ── */}
      <path d="M22 118 Q18 96 18 68 Q18 34 40 8 Q62 34 62 68 Q62 96 58 118 Z"
            fill="url(#cpl-body)" stroke="#6870a0" strokeWidth="2.4" strokeLinejoin="round" />

      {/* ── Highlight stripe ── */}
      <rect x="27" y="104" width="26" height="4" rx="2"
            fill="#ffd700" stroke="#e09000" strokeWidth="1" opacity="0.9" />

      {/* ── Nose (red) ── */}
      <path d="M22 70 Q20 44 40 8 Q60 44 58 70 Z"
            fill="#e02020" stroke="#8a0000" strokeWidth="2.2" strokeLinejoin="round" />
      {/* Nose highlight */}
      <path d="M26 66 Q24 48 40 14 Q44 30 42 52 Z"
            fill="#ff7050" opacity="0.30" />

      {/* ── Window ── */}
      <circle cx="40" cy="80" r="13" fill="#6870a0" stroke="#3c3a70" strokeWidth="2.4" />
      <circle cx="40" cy="80" r="11" fill="url(#cpl-win)" />
      {/* Window glint */}
      <ellipse cx="35.5" cy="74.5" rx="3.5" ry="2.4"
               fill="white" opacity="0.42" transform="rotate(-25 35.5 74.5)" />

      {/* ── Flame (behind nozzle, flickering via CSS animation) ── */}
      <ellipse cx="40" cy="145" rx="10" ry="16"
               fill="url(#cpl-flame)"
               style={{ transformOrigin: '40px 140px', animation: 'cpl-flame-flicker 0.12s ease-in-out infinite alternate' }}
               opacity="0.92" />
      <ellipse cx="40" cy="140" rx="5.5" ry="9"
               fill="#fff7c0"
               style={{ transformOrigin: '40px 138px', animation: 'cpl-flame-flicker 0.09s ease-in-out infinite alternate-reverse' }}
               opacity="0.78" />
    </svg>
  );
}

// ─── Particle pool helpers ────────────────────────────────────────────────────

function createPool(n: number): Particle[] {
  return Array.from({ length: n }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0,
    life: 0, decay: 1, size: 8, rot: 0, rotV: 0, type: 'puff' as const, tint: 0,
  }));
}

function acquire(pool: Particle[]): Particle | null {
  for (let i = 0; i < pool.length; i++) if (!pool[i].active) return pool[i];
  return null;
}

// ─── Starfield builder ────────────────────────────────────────────────────────

interface Star {
  x: number; y: number; r: number; opacity: number; warpPhase: number;
}

function buildStars(count: number, W: number, H: number): Star[] {
  return Array.from({ length: count }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 0.6 + Math.random() * 1.4,
    opacity: 0.3 + Math.random() * 0.7,
    warpPhase: Math.random(),
  }));
}

// ─── Linear interpolation ─────────────────────────────────────────────────────

function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }

// ─── Easing ───────────────────────────────────────────────────────────────────

/** Cubic ease-in — accelerates throughout the flight. */
function easeIn(t: number): number { return t * t * t; }

// ─── Path helpers ─────────────────────────────────────────────────────────────

/** Compute the rocket's centre position in px for normalised t ∈ [0,1]. */
function rocketPos(t: number, W: number, H: number): [number, number] {
  const e = easeIn(Math.max(0, Math.min(1, t)));
  const x = lerp(ROCKET_START[0] * W, ROCKET_END[0] * W, e);
  const y = lerp(ROCKET_START[1] * H, ROCKET_END[1] * H, e);
  return [x, y];
}

/**
 * Return the angle (degrees) the rocket should be rotated so its nose
 * points along the direction of travel.
 * The SVG is drawn nose-up (pointing toward y=0), so 0° = nose-up.
 * We add 180° because the SVG's "forward" visual direction is up.
 */
function rocketAngle(t: number, W: number, H: number): number {
  if (typeof ROCKET_ANGLE_MODE === 'number') return ROCKET_ANGLE_MODE;
  const eps = 0.005;
  const t1 = Math.max(eps, Math.min(1 - eps, t));
  const [x0, y0] = rocketPos(t1 - eps, W, H);
  const [x1, y1] = rocketPos(t1 + eps, W, H);
  // atan2 gives angle from +x axis; we want from +y axis (north), rotated to SVG
  const deg = Math.atan2(y1 - y0, x1 - x0) * (180 / Math.PI);
  // +90 because SVG nose is "up" (270° from +x = -y direction)
  return deg + 90;
}

// ─── Canvas draw ──────────────────────────────────────────────────────────────

function drawFrame(
  ctx: CanvasRenderingContext2D,
  W: number, H: number,
  stars: Star[],
  pool: Particle[],
  dt: number,
  flightT: number,           // 0..1, raw elapsed / LAUNCH_MS
  warpAmount: number,        // 0..1 — star stretch intensity
  overlayAlpha: number,      // 0..1 — dim the bg (used in reveal phase)
) {
  // Background: deep space radial gradient
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.4, Math.max(W, H));
  bg.addColorStop(0, '#0d0840');
  bg.addColorStop(1, '#050210');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Stars (with warp streaks)
  for (const s of stars) {
    ctx.globalAlpha = s.opacity * (0.5 + overlayAlpha * 0.5);
    if (warpAmount > 0.01) {
      // Streak toward top-right (direction of travel)
      const streakLen = 4 + warpAmount * Math.max(W, H) * 0.35 * s.r;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = s.r * 0.9;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      // Warp direction: same as rocket travel (bottom-left → top-right)
      ctx.lineTo(s.x + streakLen * 0.7, s.y - streakLen * 0.7);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Particles
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (!p.active) continue;

    p.life -= p.decay * dt;
    if (p.life <= 0) { p.active = false; continue; }

    p.x += p.vx * dt * 60;
    p.y += p.vy * dt * 60;
    p.vy += 0.03 * dt * 60; // gentle gravity
    p.rot += p.rotV * dt;

    const age = 1 - p.life;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.life * (p.type === 'spark' ? 1 : 0.55);

    if (p.type === 'spark') {
      // Spark: tiny bright dot with slight yellow
      ctx.fillStyle = '#ffe080';
      ctx.beginPath();
      ctx.arc(0, 0, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Puff: expanding circle — mix exhaust colour with purple tint
      const expand = 1 + age * 4;
      const r = p.size * expand;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      if (p.tint > 0.1) {
        g.addColorStop(0, `rgba(180,130,255,${0.45 * p.tint})`);
        g.addColorStop(1, 'rgba(80,40,140,0)');
      } else {
        g.addColorStop(0, 'rgba(210,200,240,0.45)');
        g.addColorStop(1, 'rgba(80,80,130,0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Overlay dim during reveal
  if (overlayAlpha > 0.01) {
    ctx.globalAlpha = overlayAlpha;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  void flightT; // unused but satisfies linter
}

// ─── Portal ring (rendered as DOM elements, animated with Web Animations API) ─

interface PortalRingProps {
  open: boolean;
  cx: number;
  cy: number;
  diameter: number;
}

function PortalRing({ open, cx, cy, diameter }: PortalRingProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const { t, i18n } = useTranslation('common');
  const isHindi = i18n.language === 'hi' || i18n.language.startsWith('hi');

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    const label = labelRef.current;
    if (!outer || !inner || !label) return;

    if (open) {
      // Pop open with overshoot: scale 0 → 1.08 → 1
      // Durations scaled ×2.17 to match 5 s total sequence.
      outer.animate(
        [
          { transform: 'scale(0)', opacity: '0' },
          { transform: 'scale(1.08)', opacity: '1', offset: 0.7 },
          { transform: 'scale(1)', opacity: '1' },
        ],
        { duration: 870, easing: 'ease-out', fill: 'forwards' },
      );
      inner.animate(
        [
          { transform: 'scale(0)', opacity: '0' },
          { transform: 'scale(1.08)', opacity: '1', offset: 0.7 },
          { transform: 'scale(1)', opacity: '1' },
        ],
        { duration: 870, delay: 130, easing: 'ease-out', fill: 'forwards' },
      );
      label.animate(
        [{ opacity: '0', transform: 'translateY(12px)' },
         { opacity: '1', transform: 'translateY(0)' }],
        { duration: 695, delay: 608, easing: 'ease-out', fill: 'forwards' },
      );
    } else {
      // Fade out (during warp)
      // Durations scaled ×2.17 so the ring dissolves at the same proportional moment.
      const kf = [{ opacity: '1', transform: 'scale(1)' },
                   { opacity: '0', transform: 'scale(1.6)' }];
      outer.animate(kf, { duration: 1085, easing: 'ease-in', fill: 'forwards' });
      inner.animate(kf, { duration: 1085, delay: 87, easing: 'ease-in', fill: 'forwards' });
      label.animate(
        [{ opacity: '1' }, { opacity: '0' }],
        { duration: 652, easing: 'ease-in', fill: 'forwards' },
      );
    }
  }, [open]);

  const r = diameter / 2;
  const [outerColor, innerColor] = PORTAL_COLORS;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: cx,
        top: cy,
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
        zIndex: 2,
      }}
    >
      {/* Outer ring — spins clockwise */}
      <div
        ref={outerRef}
        style={{
          position: 'absolute',
          width: diameter,
          height: diameter,
          left: -r,
          top: -r,
          borderRadius: '50%',
          border: `${Math.max(4, diameter * 0.045)}px solid ${outerColor}`,
          boxShadow: `0 0 ${diameter * 0.18}px ${diameter * 0.1}px ${outerColor}88`,
          animation: 'cpl-spin-cw 2.4s linear infinite',
          opacity: 0,
          willChange: 'transform, opacity',
        }}
      />
      {/* Inner ring — spins counter-clockwise */}
      <div
        ref={innerRef}
        style={{
          position: 'absolute',
          width: diameter * 0.70,
          height: diameter * 0.70,
          left: -r * 0.70,
          top: -r * 0.70,
          borderRadius: '50%',
          border: `${Math.max(3, diameter * 0.032)}px solid ${innerColor}`,
          boxShadow: `0 0 ${diameter * 0.14}px ${diameter * 0.08}px ${innerColor}88`,
          animation: 'cpl-spin-ccw 1.6s linear infinite',
          opacity: 0,
          willChange: 'transform, opacity',
        }}
      />
      {/* Bright core */}
      <div
        style={{
          position: 'absolute',
          width: diameter * 0.28,
          height: diameter * 0.28,
          left: -r * 0.28,
          top: -r * 0.28,
          borderRadius: '50%',
          background: `radial-gradient(circle, #ffffff 0%, ${innerColor}88 55%, transparent 100%)`,
          opacity: 0.80,
        }}
      />
      {/* Label below ring */}
      <div
        ref={labelRef}
        style={{
          position: 'absolute',
          top: r + diameter * 0.08,
          left: -r * 1.5,
          width: diameter * 3,
          textAlign: 'center',
          opacity: 0,
        }}
      >
        <div style={{
          color: '#b8a8ff',
          fontSize: Math.max(12, diameter * 0.09),
          fontWeight: 700,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
          fontFamily: 'var(--font-family, system-ui, sans-serif)',
        }}>
          {isHindi ? 'प्रवेश' : t('portal_entering', { defaultValue: 'ENTERING' })}
        </div>
        <div style={{
          color: '#ffffff',
          fontSize: Math.max(11, diameter * 0.075),
          fontWeight: 600,
          letterSpacing: '0.06em',
          marginTop: '0.2em',
          fontFamily: isHindi
            ? '"Noto Sans Devanagari", "Noto Sans", system-ui, sans-serif'
            : 'var(--font-family, system-ui, sans-serif)',
        }}>
          {isHindi ? 'बाल पोर्टल' : t('child_portal', { defaultValue: 'Child Portal' })}
        </div>
      </div>
    </div>
  );
}

// ─── Main overlay component ───────────────────────────────────────────────────

interface ChildPortalLaunchOverlayProps {
  /** Called when the overlay should unmount itself. */
  onDone: () => void;
  /** The route to navigate to. */
  destination: string;
  /** Reduced-motion: skip animation, just fade. */
  reducedMotion: boolean;
  /** Internal state notification (used by the hook for the lock). */
  onStateChange: (s: LaunchState) => void;
}

function ChildPortalLaunchOverlay({
  onDone,
  destination,
  reducedMotion,
  onStateChange,
}: ChildPortalLaunchOverlayProps) {
  const navigate     = useNavigate();
  const { t, i18n } = useTranslation('common');
  const isHindi = i18n.language === 'hi' || i18n.language.startsWith('hi');

  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const rocketRef    = useRef<HTMLDivElement>(null);
  const overlayRef   = useRef<HTMLDivElement>(null);
  const rafRef       = useRef<number>(0);
  const stateRef     = useRef<LaunchState>('launching');
  const audioRef     = useRef<LaunchAudio | null>(null);
  const watchdogRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipRef      = useRef(false);

  // Show skip button after SKIP_SHOW_AT_MS
  const [showSkip, setShowSkip] = useState(false);
  // Portal ring open/closed state
  const [portalOpen, setPortalOpen]       = useState(false);
  const [portalVisible, setPortalVisible] = useState(false);
  // Portal ring position + size (computed from viewport)
  const [portalCx, setPortalCx] = useState(0);
  const [portalCy, setPortalCy] = useState(0);
  const [portalDiam, setPortalDiam] = useState(200);
  // Error state
  const [error, setError] = useState<string | null>(null);

  /** Update stateRef and notify the hook */
  function setState(s: LaunchState) {
    stateRef.current = s;
    onStateChange(s);
  }

  /** Immediate cleanup: cancel RAF, stop audio, clear watchdog, restore DOM */
  function cleanup() {
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
    audioRef.current?.dispose();
    audioRef.current = null;
    if (watchdogRef.current) { clearTimeout(watchdogRef.current); watchdogRef.current = null; }
    // Restore app-root inert
    const appRoot = document.getElementById('root');
    if (appRoot) appRoot.removeAttribute('inert');
    // Restore scroll
    document.body.style.overflow = '';
  }

  /** Skip: jump to page-swap immediately then quick fade */
  function handleSkip() {
    skipRef.current = true;
  }

  useEffect(() => {
    // ── Reduced-motion: simple 300 ms cross-fade ─────────────────────────────
    if (reducedMotion) {
      const el = overlayRef.current;
      if (el) {
        el.style.opacity = '1';
        setTimeout(() => {
          navigate(destination, { replace: true });
          el.animate([{ opacity: '1' }, { opacity: '0' }], {
            duration: 300, fill: 'forwards',
          }).onfinish = () => { setState('idle'); onDone(); };
        }, 50);
      }
      return;
    }

    // ── Full animation ────────────────────────────────────────────────────────
    const canvas  = canvasRef.current!;
    const rocket  = rocketRef.current!;
    const overlay = overlayRef.current!;
    const appRoot = document.getElementById('root');

    // Lock scroll + mark app-root inert
    document.body.style.overflow = 'hidden';
    if (appRoot) appRoot.setAttribute('inert', '');

    const DPR = Math.min(window.devicePixelRatio ?? 1, 2);
    let W = window.innerWidth;
    let H = window.innerHeight;
    const mob = W < 640;
    const poolSize = mob ? PARTICLE_POOL_SIZE.MOBILE : PARTICLE_POOL_SIZE.DESKTOP;
    const pool = createPool(poolSize);

    // Rocket size
    const rH = Math.round(mob ? H * ROCKET_SIZE_VH.MOBILE : H * ROCKET_SIZE_VH.DESKTOP);
    const rW = Math.round(rH * 0.50);
    rocket.style.width  = `${rW}px`;
    rocket.style.height = `${rH}px`;

    // Portal position + size
    const vmin = Math.min(W, H);
    const diam = Math.round(vmin * PORTAL_SIZE_VMIN);
    setPortalCx(W / 2);
    setPortalCy(H * 0.45);
    setPortalDiam(diam);

    // Canvas
    function resizeCanvas() {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width  = W * DPR;
      canvas.height = H * DPR;
      canvas.style.width  = `${W}px`;
      canvas.style.height = `${H}px`;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(DPR, DPR);
      // Rebuild stars
      starsRef.current = buildStars(mob ? 80 : 160, W, H);
    }

    canvas.width  = W * DPR;
    canvas.height = H * DPR;
    canvas.style.width  = `${W}px`;
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(DPR, DPR);

    const starsRef = { current: buildStars(mob ? 80 : 160, W, H) };
    window.addEventListener('resize', resizeCanvas, { passive: true });

    // Audio
    audioRef.current = buildLaunchAudio();
    audioRef.current?.playLaunch();

    // Skip-button timer
    const skipTimer = setTimeout(() => setShowSkip(true), SKIP_SHOW_AT_MS);

    // Portal ring
    if (SHOW_PORTAL_RING) {
      setTimeout(() => {
        setPortalVisible(true);
        setPortalOpen(true);
        audioRef.current?.playPortal();
      }, PORTAL_OPEN_AT_MS);
    }

    // Watchdog
    watchdogRef.current = setTimeout(() => {
      console.warn('[ChildPortalLaunch] watchdog fired');
      cleanup();
      setState('idle');
      onDone();
    }, WATCHDOG_MS);

    // Timing
    const start    = performance.now();
    let last       = start;
    let swapped    = false;
    let warpPlayed = false;

    function emitExhaust(nx: number, ny: number, angle: number, t: number) {
      const count = Math.round(2 + t * 4);
      const exhaustAngle = angle + Math.PI; // behind the rocket
      for (let i = 0; i < count; i++) {
        const p = acquire(pool);
        if (!p) break;
        const spread = 0.35;
        const a = exhaustAngle + (Math.random() - 0.5) * spread;
        const spd = 0.8 + Math.random() * 1.2;
        p.active = true;
        p.x = nx + (Math.random() - 0.5) * 6;
        p.y = ny + (Math.random() - 0.5) * 6;
        p.vx = Math.cos(a) * spd;
        p.vy = Math.sin(a) * spd;
        p.life = 1;
        // Decay scaled ÷2.17 so particle lifetimes match the slower flight.
        p.decay = (0.9 + Math.random() * 0.8) / 2.17;
        p.size = 4 + Math.random() * 6;
        p.rot = Math.random() * Math.PI * 2;
        p.rotV = (Math.random() - 0.5) * 2;
        p.type = Math.random() < 0.3 ? 'spark' : 'puff';
        // Near the portal centre, tint exhaust purple
        const portalDist = Math.hypot(nx - W / 2, ny - H * 0.45);
        p.tint = Math.max(0, 1 - portalDist / (diam * 0.8));
      }
    }

    function frame(now: number) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const elapsed = now - start;

      // Skip requested?
      if (skipRef.current && !swapped) {
        // Jump straight to page-swap
        navigate(destination, { replace: true });
        swapped = true;
        setState('swapped');
        // Quick fade out
        overlay.animate([{ opacity: '1' }, { opacity: '0' }], {
          duration: 250, fill: 'forwards',
        }).onfinish = () => {
          cleanup();
          setState('idle');
          window.removeEventListener('resize', resizeCanvas);
          onDone();
        };
        return;
      }

      // Tab hidden — finish navigation immediately
      if (document.hidden && !swapped) {
        navigate(destination, { replace: true });
        cleanup();
        setState('idle');
        window.removeEventListener('resize', resizeCanvas);
        onDone();
        return;
      }

      // ── Flight phase ───────────────────────────────────────────────────────
      const flightT = Math.min(1, elapsed / LAUNCH_MS);
      const [rx, ry] = rocketPos(flightT, W, H);
      const angle    = rocketAngle(flightT, W, H);
      const angleRad = angle * (Math.PI / 180);

      // Rocket SVG: nose points along travel, slightly bigger near centre (1.0→1.25→1.0)
      const scaleMid = 1 + Math.sin(flightT * Math.PI) * 0.25;
      rocket.style.transform =
        `translate(${rx - rW / 2}px, ${ry - rH / 2}px) rotate(${angle}deg) scale(${scaleMid})`;
      rocket.style.opacity = flightT < 0.02 ? String(flightT * 50) : '1';

      // Exhaust nozzle position (bottom of rocket SVG = nose is up, nozzle at bottom)
      // Rocket is rotated so "nose up" (y-) → top. Nozzle is at the tail.
      const tailX = rx - Math.sin(angleRad) * rH * 0.5 * scaleMid;
      const tailY = ry + Math.cos(angleRad) * rH * 0.5 * scaleMid;
      emitExhaust(tailX, tailY, angleRad, flightT);

      // ── Warp phase ─────────────────────────────────────────────────────────
      const warpT = elapsed >= WARP_START_MS
        ? Math.min(1, (elapsed - WARP_START_MS) / (WARP_END_MS - WARP_START_MS))
        : 0;

      if (elapsed >= WARP_START_MS && !warpPlayed) {
        warpPlayed = true;
        audioRef.current?.playWarp();
        // Close portal ring
        setPortalOpen(false);
      }

      // ── Page swap ─────────────────────────────────────────────────────────
      if (elapsed >= PAGE_SWAP_AT_MS && !swapped) {
        swapped = true;
        setState('swapped');
        // §4 verification: page swap should occur at ≈ PAGE_SWAP_AT_MS (3050 ms)
        if (import.meta.env.DEV) {
          console.debug(`[ChildPortalLaunch] page swap at ${Math.round(elapsed)} ms (target ${PAGE_SWAP_AT_MS} ms)`);
        }
        navigate(destination, { replace: true });

        // Wait for route to mount, then reveal
        const routeReadyStart = performance.now();
        let revealRequested = false;

        function requestReveal() {
          if (revealRequested) return;
          revealRequested = true;
          audioRef.current?.playReveal();
        }

        // Poll for route readiness (heading or main element)
        const readyCheck = setInterval(() => {
          const heading = document.querySelector('h1, [data-child-portal]');
          const waited  = performance.now() - routeReadyStart;
          if (heading || waited >= ROUTE_READY_TIMEOUT_MS) {
            clearInterval(readyCheck);
            requestReveal();
          }
        }, 80);
        // Schedule reveal sound regardless
        setTimeout(() => { clearInterval(readyCheck); requestReveal(); }, ROUTE_READY_TIMEOUT_MS);
      }

      // ── Reveal / overlay fade ──────────────────────────────────────────────
      let overlayAlpha = 1;
      if (elapsed >= WARP_END_MS) {
        const revealT = Math.min(1, (elapsed - WARP_END_MS) / REVEAL_MS);
        overlayAlpha = 1 - revealT;
        overlay.style.opacity = String(overlayAlpha);

        if (revealT >= 1) {
          // §4 verification: total duration should be ≈ TOTAL_MS (5000 ms ±100 ms)
          if (import.meta.env.DEV) {
            const total = Math.round(performance.now() - start);
            console.debug(`[ChildPortalLaunch] transition complete in ${total} ms (target ${TOTAL_MS} ms)`);
          }
          cleanup();
          setState('idle');
          window.removeEventListener('resize', resizeCanvas);
          // Focus child portal heading
          requestAnimationFrame(() => {
            const h = document.querySelector<HTMLElement>('[data-child-portal] h1, h1');
            h?.focus();
          });
          onDone();
          return;
        }
      } else {
        overlay.style.opacity = '1';
      }

      // Draw canvas
      drawFrame(ctx, W, H, starsRef.current, pool, dt, flightT, warpT, 0);

      rafRef.current = requestAnimationFrame(frame);
    }

    rafRef.current = requestAnimationFrame(frame);

    return () => {
      clearTimeout(skipTimer);
      window.removeEventListener('resize', resizeCanvas);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Error retry ─────────────────────────────────────────────────────────────
  function handleRetry() {
    setError(null);
    navigate(destination, { replace: true });
    setTimeout(() => { cleanup(); setState('idle'); onDone(); }, 300);
  }

  if (reducedMotion) {
    // Minimal fade overlay
    return createPortal(
      <div
        ref={overlayRef}
        id="warp"
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0,
          background: '#050210',
          zIndex: 9999,
          opacity: 0,
          transition: 'opacity 300ms ease',
          pointerEvents: 'all',
        }}
      />,
      document.body,
    );
  }

  return createPortal(
    <>
      {/* Flame flicker + ring spin keyframes */}
      <style>{`
        @keyframes cpl-flame-flicker {
          from { transform: scaleX(1) scaleY(1); opacity: 0.92; }
          to   { transform: scaleX(0.88) scaleY(1.08); opacity: 0.78; }
        }
        @keyframes cpl-spin-cw  { to { transform: rotate(360deg);  } }
        @keyframes cpl-spin-ccw { to { transform: rotate(-360deg); } }
      `}</style>

      <div
        ref={overlayRef}
        id="warp"
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0,
          width: '100dvw', height: '100dvh',
          background: '#050210',
          overflow: 'hidden',
          zIndex: 9999,
          pointerEvents: 'all',
        }}
      >
        {/* Starfield canvas */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0 }}
        />

        {/* Portal ring */}
        {SHOW_PORTAL_RING && portalVisible && (
          <PortalRing
            open={portalOpen}
            cx={portalCx}
            cy={portalCy}
            diameter={portalDiam}
          />
        )}

        {/* Rocket */}
        <div
          ref={rocketRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: 0, left: 0,
            opacity: 0,
            transformOrigin: 'center center',
            willChange: 'transform, opacity',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        >
          <CartoonRocketSvg />
        </div>

        {/* Skip button */}
        {showSkip && !error && (
          <button
            onClick={handleSkip}
            aria-label={isHindi ? 'छोड़ें' : t('rocket_skip', { defaultValue: 'Skip' })}
            style={{
              position: 'fixed',
              bottom: '2rem',
              right: '2rem',
              zIndex: 10,
              padding: '0.75rem 1.5rem',
              background: 'rgba(10,8,40,0.88)',
              color: '#c8c0ff',
              border: '1.5px solid rgba(180,160,255,0.45)',
              borderRadius: '9999px',
              fontSize: '1rem',
              fontWeight: 700,
              cursor: 'pointer',
              minHeight: '48px',
              minWidth: '80px',
              backdropFilter: 'blur(6px)',
              letterSpacing: '0.04em',
              fontFamily: isHindi
                ? '"Noto Sans Devanagari", "Noto Sans", system-ui, sans-serif'
                : 'inherit',
            }}
          >
            {isHindi ? 'छोड़ें' : t('rocket_skip', { defaultValue: 'Skip' })}
          </button>
        )}

        {/* Error state */}
        {error && (
          <div
            role="alert"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '1rem',
              color: '#e8e0ff',
              fontFamily: 'system-ui, sans-serif',
              textAlign: 'center',
              padding: '2rem',
              zIndex: 5,
            }}
          >
            <p style={{ fontSize: '1.1rem', maxWidth: 320 }}>{error}</p>
            <button
              onClick={handleRetry}
              style={{
                padding: '0.65rem 1.5rem',
                background: '#7c5cd8',
                color: '#fff',
                border: 'none',
                borderRadius: '9999px',
                fontSize: '1rem',
                fontWeight: 700,
                cursor: 'pointer',
                minHeight: '48px',
              }}
            >
              {isHindi ? 'फिर कोशिश करें' : t('retry', { defaultValue: 'Retry' })}
            </button>
          </div>
        )}
      </div>

      {/* Polite live region — not inside aria-hidden overlay */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        style={{
          position: 'absolute', width: 1, height: 1,
          overflow: 'hidden', clip: 'rect(0,0,0,0)',
          whiteSpace: 'nowrap', border: 0,
        }}
      >
        {isHindi
          ? 'बाल पोर्टल में जा रहे हैं'
          : t('rocket_launch_status', { defaultValue: 'Launching to the child portal' })}
      </div>
    </>,
    document.body,
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * useChildPortalLaunch()
 *
 * Returns launchToChildPortal() — call it on the Child Portal button click.
 * Mounts <ChildPortalLaunchOverlay> as a React portal into document.body,
 * plays the cartoon rocket animation, then navigates to /child/login.
 *
 * Only fires for the child portal.  Parent portal uses plain navigate().
 * Does nothing if already on /child/* routes.
 * Ignores clicks while a transition is already running.
 */
export function useChildPortalLaunch(): { launchToChildPortal: () => void } {
  const location  = useLocation();
  const lockRef   = useRef(false);
  const [mounted, setMounted] = useState(false);
  const stateRef  = useRef<LaunchState>('idle');

  const launchToChildPortal = useCallback(() => {
    // Already on child portal
    if (location.pathname.startsWith('/child')) return;
    // Lock: ignore repeated clicks while animating
    if (lockRef.current) return;
    lockRef.current = true;

    // Cancel any in-progress speech
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }

    setMounted(true);
  }, [location.pathname]);

  const handleStateChange = useCallback((s: LaunchState) => {
    stateRef.current = s;
    if (s === 'idle') lockRef.current = false;
  }, []);

  const handleDone = useCallback(() => {
    setMounted(false);
  }, []);

  // Reduced motion detection
  const reducedMotion = typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    launchToChildPortal,
    // The overlay is rendered by ChildPortalLaunchPortal below
    _mounted: mounted,
    _reducedMotion: reducedMotion,
    _onDone: handleDone,
    _onStateChange: handleStateChange,
  } as { launchToChildPortal: () => void } & Record<string, unknown>;
}

// ─── Provider component ───────────────────────────────────────────────────────

/**
 * ChildPortalLaunchPortal
 *
 * Render this once near the top of the tree (inside BrowserRouter).
 * It conditionally mounts the overlay managed by useChildPortalLaunch().
 *
 * Usage in App.tsx:
 *   const launchState = useChildPortalLaunch();
 *   // pass launchState down or use context
 *   <ChildPortalLaunchPortal state={launchState} />
 */
interface LaunchState2 {
  _mounted: boolean;
  _reducedMotion: boolean;
  _onDone: () => void;
  _onStateChange: (s: LaunchState) => void;
}

export function ChildPortalLaunchPortal({ state }: { state: LaunchState2 }) {
  if (!state._mounted) return null;
  return (
    <ChildPortalLaunchOverlay
      destination="/child/login"
      reducedMotion={state._reducedMotion}
      onDone={state._onDone}
      onStateChange={state._onStateChange}
    />
  );
}

// Default export for convenience
export default ChildPortalLaunchOverlay;
