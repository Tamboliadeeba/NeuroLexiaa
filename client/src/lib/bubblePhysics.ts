/**
 * bubblePhysics.ts
 *
 * Pure physics and spawn helpers for EchoGalaxyBubbles.
 * No DOM, no React, no API dependencies — safe to import in unit tests.
 *
 * Motion design
 * ─────────────
 * Each bubble has a slowly-changing target velocity driven by two low-frequency
 * sine waves (per-bubble phases), giving a "breathing drift" that is completely
 * smooth and never abrupt.  The actual velocity eases toward the target with an
 * exponential-decay steering weight so sharp direction changes are impossible.
 *
 * Boundary behaviour: a soft repulsion force pushes bubbles away from walls
 * with a 1/d² profile inside a margin band.  No hard reflect — the velocity
 * vector is never negated.
 *
 * Collision: bubbles are pushed apart positionally only (no velocity swap).
 * The subsequent steering will naturally take them in different directions.
 *
 * The consumer runs a fixed physics step (PHYS_STEP s) with an accumulator,
 * and uses the interpolation alpha returned by physicsStep() to blend render
 * positions between the previous and current physics states.
 *
 * Exported:
 *   BubblePhysics          — state type
 *   spawnPositions         — Poisson-disc rejection sampling
 *   buildSettlePositions   — spread-out grid at top of play area
 *   initPhysics            — build initial physics state
 *   physicsStep            — advance one fixed step; returns render alpha
 *   separatePair           — position-only separation (mutates pair)
 *   randBetween            — utility
 *   SPEED_MIN / SPEED_MAX / SPEED_REDUCED
 *   PHYS_STEP              — fixed time-step constant (seconds)
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BubblePhysics {
  id: string;
  // Simulation positions (updated by physicsStep)
  x: number;
  y: number;
  vx: number;
  vy: number;
  // Previous simulation positions (for render interpolation)
  px: number;
  py: number;
  // Per-bubble drift phases (radians, different for each bubble)
  driftPhaseX: number;
  driftPhaseY: number;
  driftFreqX: number;  // rad/s
  driftFreqY: number;
  driftT: number;      // seconds elapsed since spawn
  // Visual-only bob offset (written at render time, never used in physics)
  bobOffsetX: number;
  bobOffsetY: number;
  frozen: boolean;
  burst: boolean;
  settling: boolean;
  settleX: number;
  settleY: number;
  settled: boolean;
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const SPEED_MIN    = 30;   // px/s minimum cruise speed
export const SPEED_MAX    = 55;   // px/s maximum cruise speed  (narrower = calmer)
export const SPEED_REDUCED = 8;   // px/s for prefers-reduced-motion

/** Fixed physics time-step (seconds). Consumers should accumulate rawDt. */
export const PHYS_STEP = 1 / 60;

/** Steering stiffness: velocity eases toward target with this time-constant (s). */
const STEER_K = 2.2;

/** Boundary soft-force margin (px from wall at which repulsion begins). */
const WALL_MARGIN = 60;

/** Boundary force strength (px/s² per px of penetration into margin). */
const WALL_FORCE = 380;

/** Visual-bob amplitude (px) and base periods — actual period varies per bubble. */
const BOB_AMP_X = 8;
const BOB_AMP_Y = 10;

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function randBetween(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

// ─── Spawn ────────────────────────────────────────────────────────────────────

/**
 * Poisson-disc / rejection sampling.
 * Places `count` circles of `radius` px inside [0..w]×[0..h] with minGap between edges.
 */
export function spawnPositions(
  count: number,
  w: number,
  h: number,
  radius: number,
  minGap = 24,
): { x: number; y: number }[] {
  const minDist = radius * 2 + minGap;
  let placed: { x: number; y: number }[] = [];
  const MAX_ATTEMPTS = 800;
  const MAX_LAYOUTS = 50;

  // On small screens the first few bubbles can leave no room for the rest,
  // so start the whole layout again when one does not fit.
  for (let layout = 1; layout < MAX_LAYOUTS && placed.length < count; layout++) {
    placed = [];
    for (let i = 0; i < count; i++) {
      for (let attempts = 0; attempts < MAX_ATTEMPTS && placed.length === i; attempts++) {
        const x = radius + Math.random() * (w - radius * 2);
        const y = radius + Math.random() * (h - radius * 2);
        if (placed.every((p) => Math.hypot(x - p.x, y - p.y) >= minDist)) placed.push({ x, y });
      }
      if (placed.length === i) break;
    }
  }
  if (placed.length === count) return placed;
  placed = [];

  for (let i = 0; i < count; i++) {
    let attempts = 0;
    while (attempts < MAX_ATTEMPTS) {
      const x = radius + Math.random() * (w - radius * 2);
      const y = radius + Math.random() * (h - radius * 2);
      let ok = true;
      for (const p of placed) {
        const dx = x - p.x; const dy = y - p.y;
        if (Math.sqrt(dx * dx + dy * dy) < minDist) { ok = false; break; }
      }
      if (ok) { placed.push({ x, y }); break; }
      attempts++;
    }
    if (placed.length <= i) {
      // Evenly-spread fallback using minDist as step so bubbles never overlap.
      // Clamp to [radius, w-radius] × [radius, h-radius] so bubbles are always visible.
      const cols = Math.max(1, Math.floor((w - radius * 2) / minDist));
      const col = i % cols;
      const row = Math.floor(i / cols);
      placed.push({
        x: Math.min(radius + col * minDist, w - radius),
        y: Math.min(radius + row * minDist, h - radius),
      });
    }
  }
  return placed;
}

/**
 * Build spread-out settle targets near the top of the play area.
 */
export function buildSettlePositions(
  count: number,
  w: number,
  radius: number,
): { x: number; y: number }[] {
  const cols = Math.min(count, 4);
  const gapX = Math.max(radius * 2 + 12, w / (cols + 1));
  const startX = (w - (cols - 1) * gapX) / 2;
  const topY = radius + 10;
  const gapY = radius * 2 + 12;

  return Array.from({ length: count }, (_, i) => ({
    x: startX + (i % cols) * gapX,
    y: topY + Math.floor(i / cols) * gapY,
  }));
}

/**
 * Initialise physics state for a set of spawn positions.
 */
export function initPhysics(
  positions: { x: number; y: number }[],
  reduced: boolean,
): BubblePhysics[] {
  return positions.map((pos) => {
    const angle = Math.random() * Math.PI * 2;
    const speed = reduced
      ? randBetween(SPEED_REDUCED / 2, SPEED_REDUCED)
      : randBetween(SPEED_MIN, SPEED_MAX);
    return {
      id: crypto.randomUUID(),
      x: pos.x,  y: pos.y,
      px: pos.x, py: pos.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      // Unique drift phases so bubbles never move in sync
      driftPhaseX: Math.random() * Math.PI * 2,
      driftPhaseY: Math.random() * Math.PI * 2,
      // Drift frequencies in a slow range: ~0.18–0.32 rad/s (~20–35 s period)
      driftFreqX: randBetween(0.18, 0.32),
      driftFreqY: randBetween(0.18, 0.32),
      driftT: Math.random() * 100, // start at a random phase offset in time
      bobOffsetX: 0,
      bobOffsetY: 0,
      frozen: false,
      burst: false,
      settling: false,
      settleX: 0,
      settleY: 0,
      settled: false,
    };
  });
}

// ─── Single fixed-step physics update ─────────────────────────────────────────

/**
 * Advance all bubbles by exactly PHYS_STEP seconds.
 * Call this inside an accumulator loop.
 *
 * @param physics  Mutable array of bubble states
 * @param radius   Bubble radius in px
 * @param w        Play-area width in px
 * @param h        Play-area height in px
 * @param reduced  prefers-reduced-motion flag
 */
export function physicsStep(
  physics: BubblePhysics[],
  radius: number,
  w: number,
  h: number,
  reduced: boolean,
): void {
  const dt = PHYS_STEP;
  const speed = reduced ? SPEED_REDUCED : SPEED_MAX;

  for (const p of physics) {
    if (p.burst || p.frozen) continue;

    // Save previous position for render interpolation
    p.px = p.x;
    p.py = p.y;

    if (p.settling) {
      // Move toward settle target
      const dx = p.settleX - p.x;
      const dy = p.settleY - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 2) {
        const settleSpeed = Math.min(dist, 200) * 0.9;
        p.x += (dx / dist) * settleSpeed * dt;
        p.y += (dy / dist) * settleSpeed * dt;
      } else {
        p.x = p.settleX;
        p.y = p.settleY;
        p.settled = true;
      }
      continue;
    }

    // ── Smooth drift: target velocity from slow sine waves ──────────────────
    p.driftT += dt;
    const targetVx = Math.sin(p.driftT * p.driftFreqX + p.driftPhaseX) * speed;
    const targetVy = Math.cos(p.driftT * p.driftFreqY + p.driftPhaseY) * speed;

    // Exponential-decay steering: velocity eases toward target
    const alpha = 1 - Math.exp(-STEER_K * dt);
    p.vx += (targetVx - p.vx) * alpha;
    p.vy += (targetVy - p.vy) * alpha;

    // ── Soft boundary repulsion (no hard reflect) ───────────────────────────
    const left   = p.x - radius;
    const right  = w - (p.x + radius);
    const top    = p.y - radius;
    const bottom = h - (p.y + radius);

    if (left   < WALL_MARGIN) p.vx += WALL_FORCE * (1 - left   / WALL_MARGIN) * dt;
    if (right  < WALL_MARGIN) p.vx -= WALL_FORCE * (1 - right  / WALL_MARGIN) * dt;
    if (top    < WALL_MARGIN) p.vy += WALL_FORCE * (1 - top    / WALL_MARGIN) * dt;
    if (bottom < WALL_MARGIN) p.vy -= WALL_FORCE * (1 - bottom / WALL_MARGIN) * dt;

    // Hard clamp only as a safety net (should almost never trigger)
    if (p.x - radius < 0)  p.x = radius;
    if (p.x + radius > w)  p.x = w - radius;
    if (p.y - radius < 0)  p.y = radius;
    if (p.y + radius > h)  p.y = h - radius;

    // ── Integrate ───────────────────────────────────────────────────────────
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // ── Visual bob (written for render use, not used in collision) ──────────
    // Two independent sine waves per axis with per-bubble phases
    p.bobOffsetX = reduced ? 0 : Math.sin(p.driftT * 1.1 + p.driftPhaseX) * BOB_AMP_X;
    p.bobOffsetY = reduced ? 0 : Math.sin(p.driftT * 0.9 + p.driftPhaseY) * BOB_AMP_Y;
  }

  // ── Position-only bubble–bubble separation ────────────────────────────────
  for (let i = 0; i < physics.length - 1; i++) {
    for (let j = i + 1; j < physics.length; j++) {
      separatePair(physics[i], physics[j], radius);
    }
  }
}

/**
 * Circle–circle separation: push two overlapping bubbles apart positionally only.
 * No velocity exchange — steering will naturally diverge them.
 * No-op if either is burst or settling.
 */
export function separatePair(
  a: BubblePhysics,
  b: BubblePhysics,
  radius: number,
): void {
  if (a.burst || b.burst || a.settling || b.settling) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const minDist = radius * 2 + 4;
  if (dist < minDist && dist > 0.001) {
    const overlap = (minDist - dist) / 2;
    const nx = dx / dist;
    const ny = dy / dist;
    a.x -= nx * overlap;  a.y -= ny * overlap;
    b.x += nx * overlap;  b.y += ny * overlap;
  }
}

// ─── Kept for backward compat (tests still import these) ─────────────────────

/** @deprecated Use physicsStep instead. */
export function wallBounce(
  p: BubblePhysics,
  radius: number,
  w: number,
  h: number,
): void {
  if (p.x - radius < 0)  { p.x = radius;     p.vx =  Math.abs(p.vx); }
  if (p.x + radius > w)  { p.x = w - radius;  p.vx = -Math.abs(p.vx); }
  if (p.y - radius < 0)  { p.y = radius;     p.vy =  Math.abs(p.vy); }
  if (p.y + radius > h)  { p.y = h - radius;  p.vy = -Math.abs(p.vy); }
}
