/**
 * RocketTransition.tsx — v2
 *
 * Cinematic rocket launch: bottom-left corner → top-right corner, full page.
 *
 * PARTICLE SYSTEM
 *   - Object pool (no per-frame allocation), delta-time physics
 *   - Flame: 3 layered sprites (white-blue core, yellow-orange mid, red outer)
 *     additive blending; length grows with speed; per-particle flicker
 *   - Smoke: 5 pre-rendered radial sprites, 3-5 s lifetime, expand 4-8×,
 *     noise-based drift; warm near nozzle, grey-blue further back
 *   - Sparks: fast bright embers, arc away, short lifetime
 *   - Ignition puff: large burst at start corner, rolls outward
 *   - Heat shimmer: semi-transparent offset gradient bands behind nozzle
 *   - Nozzle glow + warm halo on background
 *   - Desktop cap 1500, mobile cap 600; auto-throttle if frame >24 ms
 *
 * PATH
 *   - Cubic Bézier: (-10%,-10%) → two control pts → (110%, -10%)
 *   - Rocket height ≈ 20% of viewport height on desktop, 14% on mobile
 *   - Scale slightly (0→-20%) toward end for depth
 *   - Camera shake during ignition
 *
 * KEPT FROM V1
 *   - Navy background + static stars + parallax streaks on flight
 *   - Web Audio filtered-noise rumble
 *   - Skip button after 1 s (bilingual)
 *   - prefers-reduced-motion → 400 ms fade
 *   - aria-hidden canvas, sr status message
 *   - Full RAF/Audio/timer cleanup on unmount
 */

import { useEffect, useRef, useCallback, useState, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion, AnimatePresence } from 'framer-motion';

// ─────────────────────────────────────────────────────────────────────────────
// SVG Rocket (original design, no brand references)
// Viewbox 100×200 — nose at top, nozzle at bottom
// ─────────────────────────────────────────────────────────────────────────────

function RocketSvg({ w, h }: { w: number; h: number }) {
  return (
    <svg
      viewBox="0 0 100 200"
      width={w}
      height={h}
      aria-hidden="true"
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        <linearGradient id="rt2-body" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor="#8890b8" />
          <stop offset="26%"  stopColor="#eef0ff" />
          <stop offset="60%"  stopColor="#e0e4f8" />
          <stop offset="100%" stopColor="#6870a0" />
        </linearGradient>
        <linearGradient id="rt2-spec" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor="#fff" stopOpacity="0" />
          <stop offset="36%"  stopColor="#fff" stopOpacity="0.6" />
          <stop offset="58%"  stopColor="#fff" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="rt2-nose" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor="#aa1800" />
          <stop offset="42%"  stopColor="#ff5022" />
          <stop offset="100%" stopColor="#8a1400" />
        </linearGradient>
        <radialGradient id="rt2-port" cx="34%" cy="28%" r="70%">
          <stop offset="0%"   stopColor="#c0dcff" />
          <stop offset="52%"  stopColor="#1c3ca8" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#08122e" />
        </radialGradient>
        <linearGradient id="rt2-fin" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor="#6858e8" />
          <stop offset="100%" stopColor="#2a2480" />
        </linearGradient>
        <linearGradient id="rt2-nozzle" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%"   stopColor="#282640" />
          <stop offset="100%" stopColor="#08081a" />
        </linearGradient>
        <radialGradient id="rt2-nglow" cx="50%" cy="25%" r="70%">
          <stop offset="0%"   stopColor="#ff9040" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#ff3800" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rt2-stripe" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor="#ffd700" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#ff9000" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* Left swept fin */}
      <path d="M28 135 L14 172 L36 150 Z" fill="url(#rt2-fin)" opacity="0.97" />
      {/* Right swept fin */}
      <path d="M72 135 L86 172 L64 150 Z" fill="url(#rt2-fin)" opacity="0.97" />
      {/* Center fin */}
      <path d="M44 142 L50 170 L56 142 Z" fill="url(#rt2-fin)" opacity="0.68" />

      {/* Nozzle bell */}
      <path d="M36 160 Q34 178 50 182 Q66 178 64 160 Z" fill="url(#rt2-nozzle)" />
      <ellipse cx="50" cy="163" rx="11" ry="6" fill="url(#rt2-nglow)" opacity="0.9" />

      {/* Body */}
      <path d="M32 148 Q28 125 28 90 Q28 46 50 12 Q72 46 72 90 Q72 125 68 148 Z"
            fill="url(#rt2-body)" />
      {/* Specular */}
      <path d="M32 148 Q28 125 28 90 Q28 46 50 12 Q72 46 72 90 Q72 125 68 148 Z"
            fill="url(#rt2-spec)" opacity="0.52" />

      {/* Panel lines */}
      <line x1="50" y1="68" x2="50" y2="148" stroke="#8890c0" strokeWidth="0.55" opacity="0.4" />
      <line x1="36" y1="112" x2="64" y2="112" stroke="#8890c0" strokeWidth="0.5" opacity="0.32" />
      <line x1="35" y1="130" x2="65" y2="130" stroke="#8890c0" strokeWidth="0.5" opacity="0.3" />

      {/* Rivets */}
      {[90, 115].flatMap((y) => [34, 66].map((x) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" fill="#8890c0" opacity="0.55" />
      )))}

      {/* Gold stripe */}
      <rect x="31" y="133" width="38" height="4.5" rx="2.2" fill="url(#rt2-stripe)" opacity="0.92" />

      {/* Nose cone */}
      <path d="M32 72 Q30 52 50 12 Q70 52 68 72 Z" fill="url(#rt2-nose)" opacity="0.98" />
      <path d="M40 68 Q38 52 50 18 Q55 30 54 50 Z" fill="#ff7050" opacity="0.28" />

      {/* Porthole ring */}
      <circle cx="50" cy="98" r="14" fill="#b8c4e0" />
      <circle cx="50" cy="98" r="12" fill="#9aa0cc" />
      {/* Porthole glass */}
      <circle cx="50" cy="98" r="10" fill="url(#rt2-port)" />
      {/* Reflections */}
      <ellipse cx="45.5" cy="93" rx="3.8" ry="2.6"
               fill="white" opacity="0.44" transform="rotate(-22 45.5 93)" />
      <circle cx="55" cy="91" r="1.4" fill="white" opacity="0.26" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bézier helpers
// ─────────────────────────────────────────────────────────────────────────────

type Pt = [number, number];

/** Cubic Bézier point at t */
function cbez(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const mt = 1 - t;
  return [
    mt*mt*mt*p0[0] + 3*mt*mt*t*p1[0] + 3*mt*t*t*p2[0] + t*t*t*p3[0],
    mt*mt*mt*p0[1] + 3*mt*mt*t*p1[1] + 3*mt*t*t*p2[1] + t*t*t*p3[1],
  ];
}

/** Cubic Bézier tangent angle (degrees). Nose-up SVG → add 90° */
function cbezAngle(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): number {
  const eps = 0.0001;
  const t1  = Math.max(eps, Math.min(1 - eps, t));
  const [ax, ay] = cbez(p0, p1, p2, p3, t1 - eps);
  const [bx, by] = cbez(p0, p1, p2, p3, t1 + eps);
  return Math.atan2(by - ay, bx - ax) * (180 / Math.PI);
}

// ─────────────────────────────────────────────────────────────────────────────
// Particle pool
// ─────────────────────────────────────────────────────────────────────────────

type PType = 'flameCore' | 'flameMid' | 'flameOuter' | 'smoke' | 'spark' | 'puff';

interface Particle {
  active: boolean;
  x: number; y: number;
  vx: number; vy: number;
  life: number;   // 0→1 remaining
  decay: number;  // life units per second
  size: number;
  rot: number;    // radians (smoke/puff spin)
  rotV: number;   // spin velocity
  type: PType;
  warm: number;   // 0=cold grey, 1=warm orange (smoke near nozzle)
}

function createPool(maxSize: number): Particle[] {
  return Array.from({ length: maxSize }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0,
    life: 0, decay: 1, size: 10, rot: 0, rotV: 0,
    type: 'smoke' as PType, warm: 0,
  }));
}

function acquireParticle(pool: Particle[]): Particle | null {
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i].active) return pool[i];
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Sprite pre-rendering
// ─────────────────────────────────────────────────────────────────────────────

function makeRadialSprite(size: number, innerRgb: string, outerRgb: string, innerAlpha = 1, outerAlpha = 0): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0,   `rgba(${innerRgb},${innerAlpha})`);
  g.addColorStop(1,   `rgba(${outerRgb},${outerAlpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

interface Sprites {
  flameCore:  HTMLCanvasElement;   // white-blue core
  flameMid:   HTMLCanvasElement;   // yellow-orange
  flameOuter: HTMLCanvasElement;   // deep red
  smoke:      HTMLCanvasElement[]; // 5 variants
  spark:      HTMLCanvasElement;
  puff:       HTMLCanvasElement[];  // 3 variants (large)
}

function buildSprites(): Sprites {
  return {
    flameCore:  makeRadialSprite(28, '220,240,255', '255,120,30', 0.98, 0),
    flameMid:   makeRadialSprite(32, '255,230,80',  '255,60,0',   0.92, 0),
    flameOuter: makeRadialSprite(38, '255,80,20',   '120,10,0',   0.78, 0),
    smoke: [
      makeRadialSprite(72, '200,205,225', '80,90,130',  0.22, 0),
      makeRadialSprite(88, '190,198,218', '70,82,124',  0.19, 0),
      makeRadialSprite(64, '210,215,230', '90,98,140',  0.24, 0),
      makeRadialSprite(96, '185,194,215', '65,78,120',  0.16, 0),
      makeRadialSprite(80, '205,210,228', '85,94,135',  0.21, 0),
    ],
    spark:      makeRadialSprite(12, '255,240,140', '255,80,0',   1,    0),
    puff: [
      makeRadialSprite(120, '180,188,208', '60,72,110',  0.18, 0),
      makeRadialSprite(100, '170,180,200', '55,68,106',  0.20, 0),
      makeRadialSprite(140, '188,195,215', '65,76,115',  0.15, 0),
    ],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Particle emitter / drawer
// ─────────────────────────────────────────────────────────────────────────────

function emitParticles(
  pool: Particle[],
  sprites: Sprites,
  nozzleX: number,
  nozzleY: number,
  thrustDX: number,   // unit vector: direction the exhaust travels
  thrustDY: number,
  rawT: number,       // 0→1 raw time
  speed: number,      // current speed 0→1
  throttle: number,   // emission rate multiplier 0→1
) {
  const CONE = 0.21; // ~12 degrees half-angle in radians
  const base = thrustDX === 0 && thrustDY === 0 ? Math.PI / 2 : Math.atan2(thrustDY, thrustDX);

  function emit(type: PType, count: number) {
    for (let i = 0; i < Math.round(count * throttle); i++) {
      const p = acquireParticle(pool);
      if (!p) return;

      const angle  = base + (Math.random() - 0.5) * CONE * 2;
      const spread = type === 'spark' ? 0 : (Math.random() - 0.5) * CONE * 0.8;
      const finalA = angle + spread;

      let spd: number, decay: number, size: number;
      switch (type) {
        case 'flameCore':
          spd   = (1.8 + Math.random() * 1.4) * (0.4 + speed * 3.2);
          decay = 4.5 + Math.random() * 2.5;
          size  = 10 + Math.random() * 14 + speed * 22;
          break;
        case 'flameMid':
          spd   = (1.4 + Math.random() * 1.2) * (0.35 + speed * 2.8);
          decay = 3.5 + Math.random() * 2.0;
          size  = 14 + Math.random() * 18 + speed * 28;
          break;
        case 'flameOuter':
          spd   = (1.0 + Math.random() * 1.0) * (0.3 + speed * 2.4);
          decay = 2.8 + Math.random() * 1.8;
          size  = 18 + Math.random() * 22 + speed * 34;
          break;
        case 'smoke':
          spd   = 0.4 + Math.random() * 1.0;
          decay = 0.22 + Math.random() * 0.18;
          size  = 14 + Math.random() * 20;
          break;
        case 'spark':
          spd   = (3 + Math.random() * 5) * (0.6 + speed * 1.4);
          decay = 2.0 + Math.random() * 2.0;
          size  = 4 + Math.random() * 6;
          break;
        case 'puff':
          spd   = 0.5 + Math.random() * 0.8;
          decay = 0.14 + Math.random() * 0.12;
          size  = 30 + Math.random() * 40;
          break;
        default:
          spd = 1; decay = 1; size = 10;
      }

      p.active = true;
      p.x      = nozzleX + (Math.random() - 0.5) * 8;
      p.y      = nozzleY + (Math.random() - 0.5) * 8;
      p.vx     = Math.cos(finalA) * spd;
      p.vy     = Math.sin(finalA) * spd;
      p.life   = 1;
      p.decay  = decay;
      p.size   = size;
      p.type   = type;
      p.rot    = Math.random() * Math.PI * 2;
      p.rotV   = (Math.random() - 0.5) * 1.4;
      p.warm   = rawT < 0.18 ? 0.9 : Math.max(0, 1 - speed * 0.6); // smoke warm near nozzle
    }
  }

  // Emission counts scale with speed
  const flameBase = 12 + speed * 28;
  emit('flameOuter', flameBase * 0.7);
  emit('flameMid',   flameBase * 0.65);
  emit('flameCore',  flameBase * 0.5);
  emit('smoke',     (10 + speed * 15));
  if (Math.random() < 0.65) emit('spark', 6 + speed * 9);
}

function updateAndDraw(
  ctx: CanvasRenderingContext2D,
  pool: Particle[],
  sprites: Sprites,
  W: number,
  H: number,
  dt: number,
  nozzleX: number,
  nozzleY: number,
  speed: number,
) {
  ctx.clearRect(0, 0, W, H);

  // ── Nozzle glow (drawn first, under everything) ──────────────────────────
  const glowR = 55 + Math.sin(Date.now() * 0.015) * 12 + speed * 90;
  const haloR = glowR * 3.5;

  // Warm background halo
  const halo = ctx.createRadialGradient(nozzleX, nozzleY, 0, nozzleX, nozzleY, haloR);
  halo.addColorStop(0,   `rgba(255,150,40,${0.06 + speed * 0.09})`);
  halo.addColorStop(0.4, `rgba(255,80,15,${0.03 + speed * 0.05})`);
  halo.addColorStop(1,   'rgba(255,40,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(nozzleX, nozzleY, haloR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Bright nozzle glow
  const nGlow = ctx.createRadialGradient(nozzleX, nozzleY, 0, nozzleX, nozzleY, glowR);
  nGlow.addColorStop(0,   `rgba(255,220,160,${0.75 + speed * 0.25})`);
  nGlow.addColorStop(0.25, `rgba(255,140,40,${0.45 + speed * 0.3})`);
  nGlow.addColorStop(1,   'rgba(255,50,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = nGlow;
  ctx.beginPath();
  ctx.arc(nozzleX, nozzleY, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ── Heat shimmer bands ────────────────────────────────────────────────────
  if (speed > 0.15) {
    for (let b = 0; b < 3; b++) {
      const off = (Math.sin(Date.now() * 0.008 + b * 2.1) * 6 + b * 10) * speed;
      const shimR = (20 + b * 18) * speed;
      const shim  = ctx.createRadialGradient(
        nozzleX + off, nozzleY + off, 0,
        nozzleX, nozzleY, shimR,
      );
      shim.addColorStop(0,   `rgba(255,200,100,${0.06 * speed})`);
      shim.addColorStop(1,   'rgba(255,100,0,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.22 * speed;
      ctx.fillStyle = shim;
      ctx.beginPath();
      ctx.arc(nozzleX, nozzleY, shimR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ── Collect living particles by layer ────────────────────────────────────
  const backSmoke:    Particle[] = [];
  const flames:       Particle[] = [];
  const frontWisps:   Particle[] = [];
  const sparks:       Particle[] = [];

  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (!p.active) continue;

    // Physics
    p.life -= p.decay * dt;
    if (p.life <= 0) { p.active = false; continue; }

    // Gravity
    const gravScale = p.type === 'spark' ? 0.18 : p.type === 'smoke' || p.type === 'puff' ? 0.04 : 0.08;
    p.vy += gravScale * dt * 60;

    // Drag
    const drag = p.type === 'flameCore' ? 0.96 : p.type === 'smoke' || p.type === 'puff' ? 0.985 : 0.975;
    p.vx *= Math.pow(drag, dt * 60);
    p.vy *= Math.pow(drag, dt * 60);

    // Turbulence
    const t = Date.now() * 0.001 + i * 0.3;
    const turbX = (Math.sin(t * 2.1 + i * 0.77) * 0.5 + Math.cos(t * 1.3 + i * 1.1) * 0.3);
    const turbY = (Math.cos(t * 1.8 + i * 0.55) * 0.4 + Math.sin(t * 2.4 + i * 0.9) * 0.25);
    const turbScale = p.type === 'smoke' || p.type === 'puff' ? 0.35 : 0.12;
    p.vx += turbX * turbScale;
    p.vy += turbY * turbScale;

    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.rotV * dt;

    // Layer sorting
    if (p.type === 'puff')            backSmoke.push(p);
    else if (p.type === 'smoke')      backSmoke.push(p);
    else if (p.type === 'flameOuter') flames.push(p);
    else if (p.type === 'flameMid')   flames.push(p);
    else if (p.type === 'flameCore')  flames.push(p);
    else if (p.type === 'spark')      sparks.push(p);
  }

  // ── Draw back smoke / puff ────────────────────────────────────────────────
  for (const p of backSmoke) {
    const ageT  = 1 - p.life;
    // Expand over lifetime
    const expand = p.type === 'puff' ? 1 + ageT * 7 : 1 + ageT * 5;
    const sz     = p.size * expand;
    const alpha  = p.life * (p.type === 'puff' ? 0.55 : 0.48);

    // Pick sprite variant
    const variants = p.type === 'puff' ? sprites.puff : sprites.smoke;
    const sIdx  = Math.abs(Math.round(p.rot * 2.1 + p.size * 0.07)) % variants.length;
    const spr   = variants[sIdx];

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);

    // Warm tint near nozzle: overlay an orange-tinted version
    if (p.warm > 0.1) {
      const distToNozzle = Math.hypot(p.x - nozzleX, p.y - nozzleY);
      const warmFactor   = p.warm * Math.max(0, 1 - distToNozzle / 250);
      if (warmFactor > 0.05) {
        ctx.fillStyle = `rgba(255,130,30,${warmFactor * alpha * 0.6})`;
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  }

  // ── Draw flames (additive) ────────────────────────────────────────────────
  // Sort flame particles: outer first, then mid, then core (painters order)
  flames.sort((a, b) => {
    const order: Record<PType, number> = {
      flameOuter: 0, flameMid: 1, flameCore: 2,
      smoke: 3, spark: 4, puff: 5,
    };
    return order[a.type] - order[b.type];
  });

  for (const p of flames) {
    const flicker = 0.85 + Math.sin(Date.now() * 0.03 + p.rot * 7) * 0.15;
    const sz      = p.size * p.life * flicker;
    const alpha   = p.life;

    let spr: HTMLCanvasElement;
    if (p.type === 'flameCore')  spr = sprites.flameCore;
    else if (p.type === 'flameMid') spr = sprites.flameMid;
    else spr = sprites.flameOuter;

    ctx.save();
    ctx.globalAlpha = alpha * 0.88;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(spr, p.x - sz / 2, p.y - sz / 2, sz, sz);
    ctx.restore();
  }

  // ── Draw sparks ───────────────────────────────────────────────────────────
  for (const p of sparks) {
    const sz = p.size * p.life;
    ctx.save();
    ctx.globalAlpha = p.life;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(sprites.spark, p.x - sz / 2, p.y - sz / 2, sz, sz);
    ctx.restore();
  }

  // Draw front wisps on top (re-use smoke pool entries marked front)
  for (const p of frontWisps) {
    ctx.save();
    ctx.globalAlpha = p.life * 0.3;
    ctx.globalCompositeOperation = 'source-over';
    const sz = p.size * (1 + (1 - p.life) * 3);
    ctx.drawImage(sprites.smoke[0], p.x - sz / 2, p.y - sz / 2, sz, sz);
    ctx.restore();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Web Audio: filtered-noise rumble
// ─────────────────────────────────────────────────────────────────────────────

function buildAudio(): (() => void) | null {
  try {
    const AC = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx  = new AC();
    const len  = ctx.sampleRate * 5;
    const buf  = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop   = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(100, ctx.currentTime);
    lp.frequency.linearRampToValueAtTime(500, ctx.currentTime + 4);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.07, ctx.currentTime + 0.5);
    gain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 1.4);
    gain.gain.linearRampToValueAtTime(0.10, ctx.currentTime + 3.4);
    gain.gain.linearRampToValueAtTime(0,    ctx.currentTime + 4.2);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    return () => {
      try { src.stop(); ctx.close(); } catch { /* already closed */ }
    };
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

export interface RocketTransitionProps {
  onComplete: () => void;
}

// Total animation duration for the flying phase
const DURATION_MS = 4000;
// Extra tail time: let smoke linger before calling onComplete
const TAIL_MS = 600;

export default function RocketTransition({ onComplete }: RocketTransitionProps) {
  const { t, i18n } = useTranslation('common');
  const noMotion    = useReducedMotion();
  const statusId    = useId();

  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const rocketRef    = useRef<HTMLDivElement>(null);
  const rafRef       = useRef<number>(0);
  const audioStopRef = useRef<(() => void) | null>(null);
  const doneRef      = useRef(false);

  const [showSkip,  setShowSkip]  = useState(false);
  const [showStreak, setShowStreak] = useState(false);

  const handleComplete = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    cancelAnimationFrame(rafRef.current);
    audioStopRef.current?.();
    window.speechSynthesis?.cancel();
    onComplete();
  }, [onComplete]);

  // Reduced-motion: simple fade
  useEffect(() => {
    if (!noMotion) return;
    window.speechSynthesis?.cancel();
    const id = setTimeout(handleComplete, 400);
    return () => clearTimeout(id);
  }, [noMotion, handleComplete]);

  // Skip button after 1 s
  useEffect(() => {
    if (noMotion) return;
    const id = setTimeout(() => setShowSkip(true), 1000);
    return () => clearTimeout(id);
  }, [noMotion]);

  // Main loop
  useEffect(() => {
    if (noMotion) return;

    const canvas    = canvasRef.current;
    const rocketEl  = rocketRef.current;
    if (!canvas || !rocketEl) return;

    // ── Viewport dimensions (recomputed once; resize handled on remount) ──
    const DPR = Math.min(window.devicePixelRatio ?? 1, 2);
    let W = window.innerWidth;
    let H = window.innerHeight;

    const isMobile = W < 640;

    // Rocket dimensions: ~20% of H on desktop, ~14% on mobile
    const rH   = Math.round(isMobile ? H * 0.14 : H * 0.20);
    const rW   = Math.round(rH * 0.5);   // aspect 100:200
    rocketEl.style.width  = `${rW}px`;
    rocketEl.style.height = `${rH}px`;

    // Canvas setup
    function resizeCanvas() {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas!.width  = W * DPR;
      canvas!.height = H * DPR;
      canvas!.style.width  = `${W}px`;
      canvas!.style.height = `${H}px`;
    }
    resizeCanvas();
    const ctx = canvas.getContext('2d')!;
    ctx.scale(DPR, DPR);

    window.addEventListener('resize', resizeCanvas);

    // ── Particle pool ──
    const maxP   = isMobile ? 600 : 1500;
    const pool   = createPool(maxP);
    const sprites = buildSprites();

    // ── Cancel speech ──
    window.speechSynthesis?.cancel();

    // ── Web Audio ──
    audioStopRef.current = buildAudio();

    // ── Bézier path (fractions of viewport) ──
    // P0 = start (bottom-left, off-screen)
    // P1, P2 = control points for the arc (slight upward bow)
    // P3 = end (top-right, off-screen)
    function pathPts(): [Pt, Pt, Pt, Pt] {
      return [
        [-0.10 * W, 1.10 * H],
        [ 0.10 * W, 0.28 * H],
        [ 0.72 * W, 0.10 * H],
        [ 1.10 * W,-0.10 * H],
      ];
    }

    let prevTime        = performance.now();
    const startTime     = prevTime;
    let   puffFired     = false;
    let   flightStarted = false;

    // Adaptive emission throttle
    let   frameTimes: number[] = [];
    let   throttle = 1.0;

    function easeInCubic(x: number) { return x * x * x; }
    function easeInQuad(x: number)  { return x * x; }

    function frame(now: number) {
      const elapsed = now - startTime;
      const rawT    = Math.min(elapsed / DURATION_MS, 1);

      // Adaptive throttle: track last 8 frame times
      const frameDt = now - prevTime;
      frameTimes.push(frameDt);
      if (frameTimes.length > 8) frameTimes.shift();
      const avgFrame = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      throttle = avgFrame > 24 ? Math.max(0.35, throttle - 0.05) : Math.min(1.0, throttle + 0.03);

      const dt = Math.min(frameDt / 1000, 0.05);
      prevTime = now;

      // ── Easing ──
      let easedT: number;
      if (rawT < 0.15) {
        easedT = 0; // hold on pad (ignition phase)
      } else if (rawT < 0.30) {
        easedT = easeInQuad((rawT - 0.15) / 0.15) * 0.06;
      } else {
        easedT = 0.06 + easeInCubic((rawT - 0.30) / 0.70) * 0.94;
      }

      // Speed (0→1, used for flame/smoke sizing)
      const speed = rawT < 0.15 ? 0 : rawT < 0.30
        ? easeInQuad((rawT - 0.15) / 0.15)
        : easeInCubic((rawT - 0.30) / 0.70);

      // ── Path position ──
      const [p0, p1, p2, p3] = pathPts();
      const [fx, fy] = cbez(p0, p1, p2, p3, Math.max(0.0001, easedT));

      // ── Tangent angle (nose always points forward) ──
      const tangentAngle = cbezAngle(p0, p1, p2, p3, Math.max(0.001, easedT));
      const rocketAngle  = tangentAngle + 90; // SVG nose is up

      // ── Depth scale ──
      const depthScale = 1.0 - easedT * 0.18;

      // ── Camera shake during ignition ──
      let shakeX = 0, shakeY = 0;
      if (rawT < 0.22) {
        const amp = rawT < 0.15
          ? 2.5
          : Math.max(0, (0.22 - rawT) / 0.07) * 1.6;
        shakeX = (Math.random() - 0.5) * amp * 2.2;
        shakeY = (Math.random() - 0.5) * amp * 1.6;
      }

      // ── Position rocket element ──
      if (rocketEl) {
        rocketEl.style.transform =
          `translate(${fx - rW / 2}px, ${fy - rH / 2}px)` +
          ` rotate(${rocketAngle}deg) scale(${depthScale})`;
        rocketEl.style.left = `${shakeX}px`;
        rocketEl.style.top  = `${shakeY}px`;
      }

      // ── Nozzle position (behind rocket, opposite to nose) ──
      const thrustAngle = tangentAngle + Math.PI; // exhaust goes backward
      const nozzleOffset = rH * 0.5 * depthScale; // half rocket height
      const nozzleX = fx + Math.cos(thrustAngle) * nozzleOffset;
      const nozzleY = fy + Math.sin(thrustAngle) * nozzleOffset;

      const thrustDX = Math.cos(thrustAngle);
      const thrustDY = Math.sin(thrustAngle);

      // ── Ignition puff ──
      if (!puffFired && rawT > 0.005) {
        puffFired = true;
        // Big ground burst
        for (let i = 0; i < 48; i++) {
          const p = acquireParticle(pool);
          if (!p) break;
          const a = (Math.random() - 0.5) * Math.PI * 1.4 + Math.PI / 2;
          const s = 1.2 + Math.random() * 2.2;
          p.active = true;
          p.x = fx; p.y = fy + rH * 0.4;
          p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 1.2;
          p.life = 1; p.decay = 0.12 + Math.random() * 0.10;
          p.size = 40 + Math.random() * 60;
          p.type = 'puff'; p.rot = Math.random() * Math.PI * 2;
          p.rotV = (Math.random() - 0.5) * 0.8; p.warm = 0.7;
        }
      }

      // ── Continuous emission during flight ──
      if (rawT >= 0.05) {
        emitParticles(pool, sprites, nozzleX, nozzleY, thrustDX, thrustDY, rawT, speed, throttle);
      }

      // ── Render ──
      updateAndDraw(ctx, pool, sprites, W, H, dt, nozzleX, nozzleY, speed);

      // ── Star streaks kick in mid-flight ──
      if (!flightStarted && rawT > 0.30) {
        flightStarted = true;
        setShowStreak(true);
      }

      // ── End of rocket path: wait for tail, then complete ──
      if (rawT >= 1) {
        // Keep running to let smoke trail dissipate
        setTimeout(() => handleComplete(), TAIL_MS);
        return;
      }

      rafRef.current = requestAnimationFrame(frame);
    }

    rafRef.current = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafRef.current);
      audioStopRef.current?.();
      window.removeEventListener('resize', resizeCanvas);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noMotion]);

  // ── Reduced-motion fallback ──
  if (noMotion) {
    return (
      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.4 }}
        style={{ position: 'fixed', inset: 0, background: '#05071a', zIndex: 9999, pointerEvents: 'none' }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: '#05071a', zIndex: 9999, overflow: 'hidden' }}
    >
      {/* SR status */}
      <p
        id={statusId}
        role="status"
        aria-live="polite"
        style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap' }}
      >
        {t('rocket_launch_status')}
      </p>

      {/* Background: stars + streaks */}
      <div
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, zIndex: 0, overflow: 'hidden' }}
      >
        {/* Static stars */}
        {Array.from({ length: 90 }, (_, i) => {
          const x   = (i * 137.5) % 100;
          const y   = (i * 97.3 + 13) % 100;
          const sz  = 0.9 + (i % 5) * 0.32;
          const op  = 0.3 + (i % 4) * 0.18;
          return (
            <div key={i} style={{
              position: 'absolute',
              left: `${x}%`, top: `${y}%`,
              width: sz, height: sz,
              borderRadius: '50%',
              background: '#fff',
              opacity: op,
            }} />
          );
        })}
        {/* Parallax streaks during flight */}
        {showStreak && Array.from({ length: 28 }, (_, i) => {
          const x   = (i * 141.7 + 5) % 98;
          const y   = (i * 83.1 + 7) % 98;
          const len = 8 + (i % 6) * 6;
          const op  = 0.14 + (i % 3) * 0.11;
          return (
            <div key={`sk${i}`} style={{
              position: 'absolute',
              left: `${x}%`, top: `${y}%`,
              width: len, height: 1.2,
              background: `rgba(255,255,255,${op})`,
              transform: 'rotate(-38deg)',
              animation: `nl-streak 0.75s linear ${(i * 0.07) % 0.55}s infinite`,
            }} />
          );
        })}
      </div>

      {/* Particle canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2 }}
      />

      {/* Rocket (positioned by JS) */}
      <div
        ref={rocketRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0, left: 0,
          transformOrigin: 'center center',
          zIndex: 3,
          pointerEvents: 'none',
          willChange: 'transform',
        }}
      >
        {/* Size set dynamically in useEffect; render at 100×200 viewBox */}
        <RocketSvg w={100} h={200} />
      </div>

      {/* Skip button */}
      <AnimatePresence>
        {showSkip && (
          <motion.button
            key="skip"
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={handleComplete}
            aria-label={t('rocket_skip')}
            style={{
              position: 'absolute',
              bottom: '2rem', right: '2rem',
              zIndex: 10,
              minHeight: '52px', minWidth: '80px',
              padding: '0.65rem 1.5rem',
              background: 'rgba(13,16,53,0.88)',
              border: '1.5px solid rgba(123,97,255,0.6)',
              borderRadius: '2rem',
              color: 'rgba(255,255,255,0.9)',
              fontSize: '1rem',
              fontWeight: 700,
              cursor: 'pointer',
              backdropFilter: 'blur(8px)',
              letterSpacing: '0.04em',
            }}
          >
            {t('rocket_skip')} ›
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
