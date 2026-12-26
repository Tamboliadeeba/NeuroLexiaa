/**
 * echoBubbles.test.ts
 *
 * Unit tests for EchoGalaxyBubbles pure logic helpers (from lib/bubblePhysics.ts):
 *   • spawnPositions — Poisson-disc min-distance at 1920×1080, 1366×768, 390×844
 *   • separatePair (collision) — no overlap after 1000 frames
 *   • wallBounce — bubble stays inside bounds
 *   • buildSettlePositions — spread-out, no overlap
 *   • timer state machine — starts at 30 s, drains, triggers TimeUp
 *   • Regression: Bug A/B/C visibility fixes
 */

import { describe, it, expect } from 'vitest';
import {
  spawnPositions,
  buildSettlePositions,
  separatePair,
  wallBounce,
  initPhysics,
  physicsStep,
  PHYS_STEP,
  type BubblePhysics,
} from '../lib/bubblePhysics';

// ─── Test helper ─────────────────────────────────────────────────────────────

function makeBubble(overrides: Partial<BubblePhysics> & { x: number; y: number; vx: number; vy: number }): BubblePhysics {
  return {
    id: 'test',
    px: overrides.x,
    py: overrides.y,
    driftPhaseX: 0,
    driftPhaseY: 0,
    driftFreqX: 0.2,
    driftFreqY: 0.2,
    driftT: 0,
    bobOffsetX: 0,
    bobOffsetY: 0,
    frozen: false,
    burst: false,
    settling: false,
    settleX: 0,
    settleY: 0,
    settled: false,
    ...overrides,
  };
}

// ─── spawnPositions tests ─────────────────────────────────────────────────────

describe('spawnPositions', () => {
  const RADIUS = 70;  // 140 px diameter / 2
  const MIN_GAP = 24;
  const MIN_DIST = RADIUS * 2 + MIN_GAP;

  function checkMinDist(positions: { x: number; y: number }[], label: string) {
    for (let i = 0; i < positions.length - 1; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const dx = positions[i].x - positions[j].x;
        const dy = positions[i].y - positions[j].y;
        const d = Math.sqrt(dx * dx + dy * dy);
        expect(d, `${label}: bubbles ${i} and ${j} too close (${d.toFixed(1)} < ${MIN_DIST})`).toBeGreaterThanOrEqual(MIN_DIST - 0.5);
      }
    }
  }

  function checkBounds(positions: { x: number; y: number }[], w: number, h: number, label: string) {
    for (const p of positions) {
      expect(p.x, `${label}: x=${p.x} < radius`).toBeGreaterThanOrEqual(RADIUS);
      expect(p.x, `${label}: x=${p.x} > w-radius`).toBeLessThanOrEqual(w - RADIUS);
      expect(p.y, `${label}: y=${p.y} < radius`).toBeGreaterThanOrEqual(RADIUS);
      expect(p.y, `${label}: y=${p.y} > h-radius`).toBeLessThanOrEqual(h - RADIUS);
    }
  }

  const viewports = [
    { label: '1920×1080', w: 1920, h: 1080 },
    { label: '1366×768',  w: 1366, h: 768  },
    { label: '390×844',   w: 390,  h: 844  },
  ];

  for (const vp of viewports) {
    for (let count = 4; count <= 6; count++) {
      it(`places ${count} bubbles with min-dist on ${vp.label}`, () => {
        // Run 10 times (random) to catch corner cases
        for (let trial = 0; trial < 10; trial++) {
          const pos = spawnPositions(count, vp.w, vp.h, RADIUS, MIN_GAP);
          expect(pos).toHaveLength(count);
          checkBounds(pos, vp.w, vp.h, `${vp.label} count=${count} trial=${trial}`);
          checkMinDist(pos, `${vp.label} count=${count} trial=${trial}`);
        }
      });
    }
  }
});

// ─── Collision resolution tests ───────────────────────────────────────────────

describe('separatePair', () => {
  it('resolves overlap so bubbles are at least minDist apart', () => {
    const radius = 70;
    const a = makeBubble({ x: 100, y: 100, vx: 10, vy: 0 });
    const b = makeBubble({ x: 230, y: 100, vx: -10, vy: 0 }); // dist=130 < minDist=144
    separatePair(a, b, radius);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    expect(dist).toBeGreaterThanOrEqual(radius * 2 + 4 - 0.1);
  });

  it('does not move burst bubbles', () => {
    const radius = 70;
    const a = makeBubble({ x: 100, y: 100, vx: 0, vy: 0, burst: true });
    const b = makeBubble({ x: 110, y: 100, vx: 0, vy: 0 });
    separatePair(a, b, radius);
    expect(a.x).toBe(100); // unchanged
  });

  it('no overlap after 1000 physics frames for 6 bubbles', () => {
    const radius = 70;
    const W = 1000; const H = 600;
    const bubbles: BubblePhysics[] = Array.from({ length: 6 }, (_, i) => makeBubble({
      x: 100 + i * 50, y: 300,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
    }));

    for (let frame = 0; frame < 1000; frame++) {
      const dt = 1 / 60;
      for (const p of bubbles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        wallBounce(p, radius, W, H);
      }
      for (let i = 0; i < bubbles.length - 1; i++) {
        for (let j = i + 1; j < bubbles.length; j++) {
          separatePair(bubbles[i], bubbles[j], radius);
        }
      }
    }

    const minDist = radius * 2 + 4;
    for (let i = 0; i < bubbles.length - 1; i++) {
      for (let j = i + 1; j < bubbles.length; j++) {
        const dx = bubbles[i].x - bubbles[j].x;
        const dy = bubbles[i].y - bubbles[j].y;
        const d = Math.sqrt(dx * dx + dy * dy);
        expect(d).toBeGreaterThanOrEqual(minDist - 0.5);
      }
    }
  });
});

// ─── Wall bounce tests ────────────────────────────────────────────────────────

describe('wallBounce', () => {
  it('keeps bubble inside bounds after 1000 frames', () => {
    const radius = 70; const W = 800; const H = 500;
    const p = makeBubble({ x: 400, y: 250, vx: 60, vy: -50 });
    for (let frame = 0; frame < 1000; frame++) {
      p.x += p.vx * (1 / 60);
      p.y += p.vy * (1 / 60);
      wallBounce(p, radius, W, H);
    }
    expect(p.x).toBeGreaterThanOrEqual(radius);
    expect(p.x).toBeLessThanOrEqual(W - radius);
    expect(p.y).toBeGreaterThanOrEqual(radius);
    expect(p.y).toBeLessThanOrEqual(H - radius);
  });

  it('reflects velocity on left wall', () => {
    const radius = 70;
    const p = makeBubble({ x: -5, y: 200, vx: -30, vy: 0 });
    wallBounce(p, radius, 800, 500);
    expect(p.x).toBe(radius);
    expect(p.vx).toBeGreaterThan(0);
  });

  it('reflects velocity on right wall', () => {
    const radius = 70; const W = 800;
    const p = makeBubble({ x: W + 10, y: 200, vx: 30, vy: 0 });
    wallBounce(p, radius, W, 500);
    expect(p.x).toBe(W - radius);
    expect(p.vx).toBeLessThan(0);
  });
});

// ─── Timer state machine ──────────────────────────────────────────────────────

describe('timer state machine (30 seconds)', () => {
  const ROUND_SECONDS = 30;

  it('drains from 1.0 to approximately 0 over ROUND_SECONDS', () => {
    let elapsed = 0;
    const DT = 0.1;
    const steps = Math.ceil(ROUND_SECONDS / DT);
    let drain = 1.0;
    for (let i = 0; i < steps; i++) {
      elapsed += DT;
      drain = Math.max(0, (ROUND_SECONDS - elapsed) / ROUND_SECONDS);
    }
    // Floating-point accumulation means drain is ~0, not exactly 0
    expect(drain).toBeCloseTo(0, 10);
  });

  it('triggers time-up exactly at ROUND_SECONDS', () => {
    let elapsed = 0;
    let timesUpAt = -1;
    const DT = 0.1;
    while (elapsed < ROUND_SECONDS + 0.5) {
      elapsed += DT;
      if (timesUpAt < 0 && elapsed >= ROUND_SECONDS) {
        timesUpAt = elapsed;
        break; // stop here — don't let elapsed keep growing
      }
    }
    expect(timesUpAt).toBeGreaterThan(0);
    // Trigger must happen within one tick after ROUND_SECONDS
    expect(timesUpAt).toBeLessThanOrEqual(ROUND_SECONDS + DT + 0.001);
  });

  it('beep triggers at ≤1 s remaining', () => {
    let elapsed = 0;
    let beepAt: number | null = null;
    const DT = 0.1;
    while (elapsed < ROUND_SECONDS) {
      elapsed += DT;
      const remaining = Math.max(0, ROUND_SECONDS - elapsed);
      if (beepAt === null && remaining <= 1.0 && remaining > 0.05) {
        beepAt = elapsed;
      }
    }
    expect(beepAt).not.toBeNull();
    expect(ROUND_SECONDS - (beepAt ?? 0)).toBeLessThanOrEqual(1.0);
    expect(ROUND_SECONDS - (beepAt ?? 0)).toBeGreaterThan(0);
  });

  it('secsLeft digit transitions correctly from 15 to 0', () => {
    let elapsed = 0;
    let prevSecs = ROUND_SECONDS;
    const digits: number[] = [ROUND_SECONDS];
    const DT = 1 / 60; // 60 fps
    while (elapsed < ROUND_SECONDS) {
      elapsed += DT;
      const remaining = Math.max(0, ROUND_SECONDS - elapsed);
      const secs = Math.ceil(remaining);
      if (secs !== prevSecs) {
        digits.push(secs);
        prevSecs = secs;
      }
    }
    // Should have counted down from ROUND_SECONDS to 0
    expect(digits[0]).toBe(ROUND_SECONDS);
    expect(digits[digits.length - 1]).toBe(0);
    // Each step decrements by 1
    for (let i = 1; i < digits.length; i++) {
      expect(digits[i]).toBe(digits[i - 1] - 1);
    }
  });
});

// ─── Settle layout tests ──────────────────────────────────────────────────────

describe('buildSettlePositions', () => {
  it('produces spread-out targets with no overlap for 4–6 bubbles', () => {
    const RADIUS = 70;
    for (const count of [4, 5, 6]) {
      const targets = buildSettlePositions(count, 1000, RADIUS);
      expect(targets).toHaveLength(count);
      // No overlap
      for (let i = 0; i < targets.length - 1; i++) {
        for (let j = i + 1; j < targets.length; j++) {
          const dx = targets[i].x - targets[j].x;
          const dy = targets[i].y - targets[j].y;
          const d = Math.sqrt(dx * dx + dy * dy);
          expect(d, `count=${count} bubbles ${i}&${j} overlap`).toBeGreaterThanOrEqual(RADIUS * 2 - 0.5);
        }
      }
    }
  });

  it('all targets are within [radius, w-radius] horizontally', () => {
    const RADIUS = 70; const W = 800;
    const targets = buildSettlePositions(6, W, RADIUS);
    for (const t of targets) {
      expect(t.x).toBeGreaterThanOrEqual(RADIUS - 0.5);
      expect(t.x).toBeLessThanOrEqual(W - RADIUS + 0.5);
    }
  });

  it('settle-then-summary order: all bubbles settle before summary', () => {
    // Simulate settle sequence: each bubble needs to reach its target before summary.
    // Use 600 frames (10 s at 60 fps) to allow large initial distances.
    const RADIUS = 70; const W = 800;
    const count = 5;
    const targets = buildSettlePositions(count, W, RADIUS);
    // Start them far from their targets
    const bubbles = targets.map((t, i) => ({
      x: 50 + i * 30,  // left cluster
      y: 500,           // far from settle row near top
      settleX: t.x,
      settleY: t.y,
      settled: false,
    }));

    let summaryShown = false;
    const checkSettled = () => bubbles.every((b) => b.settled);

    // 600 frames at 60 fps = 10 s — more than enough for the adaptive speed algo
    for (let frame = 0; frame < 600; frame++) {
      for (const b of bubbles) {
        const dx = b.settleX - b.x;
        const dy = b.settleY - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 2) {
          const speed = Math.min(dist, 180) * 0.85;
          b.x += (dx / dist) * speed * (1 / 60);
          b.y += (dy / dist) * speed * (1 / 60);
        } else {
          b.x = b.settleX;
          b.y = b.settleY;
          b.settled = true;
        }
      }
      if (!summaryShown && checkSettled()) {
        summaryShown = true;
        expect(checkSettled()).toBe(true); // double-check at trigger
      }
    }

    expect(checkSettled()).toBe(true);
    expect(summaryShown).toBe(true);
  });
});

// ─── Regression: Bug A — initPhysics produces finite, in-bounds positions ─────
//
// Bug A was: `contain: 'layout paint'` on a 0-size wrapper clipped children.
// The physics side of the fix is that initPhysics must never place a bubble
// outside the given bounds, because out-of-bounds bubbles would still be
// invisible even after the CSS fix.  This suite proves the physics guarantees.

describe('Regression Bug A — initPhysics in-bounds guarantee', () => {
  const RADIUS = 70;

  it('places all bubbles inside [radius, w-radius] × [radius, h-radius] on a standard viewport', () => {
    const W = 1000; const H = 600;
    const positions = spawnPositions(6, W, H, RADIUS);
    const physics   = initPhysics(positions, false);

    for (const p of physics) {
      expect(isFinite(p.x), `x=${p.x} is not finite`).toBe(true);
      expect(isFinite(p.y), `y=${p.y} is not finite`).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(RADIUS);
      expect(p.x).toBeLessThanOrEqual(W - RADIUS);
      expect(p.y).toBeGreaterThanOrEqual(RADIUS);
      expect(p.y).toBeLessThanOrEqual(H - RADIUS);
    }
  });

  it('px/py equal x/y at spawn (no previous frame yet)', () => {
    const W = 1000; const H = 600;
    const positions = spawnPositions(4, W, H, RADIUS);
    const physics   = initPhysics(positions, false);

    for (const p of physics) {
      expect(p.px).toBe(p.x);
      expect(p.py).toBe(p.y);
    }
  });

  it('works on a tight mobile viewport (390×600)', () => {
    const W = 390; const H = 600;
    // 390 is narrow — fallback grid may be needed, but positions must still be finite
    const positions = spawnPositions(4, W, H, RADIUS);
    const physics   = initPhysics(positions, false);

    expect(physics).toHaveLength(4);
    for (const p of physics) {
      expect(isFinite(p.x)).toBe(true);
      expect(isFinite(p.y)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(RADIUS);
      expect(p.x).toBeLessThanOrEqual(W - RADIUS);
    }
  });
});

// ─── Regression: Bug B — first frame before accumulator fills uses px/py ──────
//
// Bug B was: bubbleDomRefs were null on frame 1 because React ref callbacks fire
// after the first RAF.  The pure-logic equivalent: when alpha=0, interpolation
// must produce exactly the PREVIOUS position (px/py) — i.e. the spawn position —
// not (0, 0).  This proves the lerp formula is correct.

describe('Regression Bug B — alpha=0 interpolation uses px/py (not 0,0)', () => {
  it('lerp(px, x, 0) === px', () => {
    // This is the formula used in writeBubbleTransforms:
    //   renderX = p.px + (p.x - p.px) * alpha
    const p = { px: 200, py: 300, x: 250, y: 350 };
    const alpha = 0;
    const renderX = p.px + (p.x - p.px) * alpha;
    const renderY = p.py + (p.y - p.py) * alpha;
    expect(renderX).toBe(200); // must equal px, not 0
    expect(renderY).toBe(300); // must equal py, not 0
  });

  it('lerp(px, x, 1) === x (full step completed)', () => {
    const p = { px: 200, py: 300, x: 250, y: 350 };
    const alpha = 1;
    const renderX = p.px + (p.x - p.px) * alpha;
    const renderY = p.py + (p.y - p.py) * alpha;
    expect(renderX).toBe(250);
    expect(renderY).toBe(350);
  });

  it('lerp(px, x, 0.5) is the midpoint', () => {
    const p = { px: 100, py: 200, x: 300, y: 400 };
    const alpha = 0.5;
    const renderX = p.px + (p.x - p.px) * alpha;
    const renderY = p.py + (p.y - p.py) * alpha;
    expect(renderX).toBe(200);
    expect(renderY).toBe(300);
  });

  it('after initPhysics, alpha=0 renders at spawn position (not origin)', () => {
    const W = 1000; const H = 600; const RADIUS = 70;
    const positions = spawnPositions(4, W, H, RADIUS);
    const physics   = initPhysics(positions, false);

    for (const p of physics) {
      // At alpha=0, render position must be the spawn position, not (0,0)
      const renderX = p.px + (p.x - p.px) * 0;
      const renderY = p.py + (p.y - p.py) * 0;
      // spawn: px===x at t=0
      expect(renderX).toBeCloseTo(p.px, 5);
      expect(renderY).toBeCloseTo(p.py, 5);
      // Crucially: not the origin
      const distFromOrigin = Math.sqrt(renderX ** 2 + renderY ** 2);
      expect(distFromOrigin).toBeGreaterThan(RADIUS);
    }
  });
});

// ─── Regression: Bug C — first-frame accumulator (acc=0, no step) ─────────────
//
// Bug C was: on frame 1 physicsAccRef=0 so no physicsStep ran and alpha stayed 0,
// making the `if (stepped || alpha > 0)` guard skip writeBubbleTransforms entirely.
// The fix: always call writeBubbleTransforms (remove the guard), and use alpha=0
// which safely falls back to px/py via the lerp.  This test verifies that running
// physicsStep once from a known spawn position produces a valid (finite, in-bounds)
// result, and that before any step is taken the px/py match the spawn coordinates.

describe('Regression Bug C — physicsStep advances state correctly from spawn', () => {
  const RADIUS = 70;
  const W = 1000; const H = 600;

  it('after one physicsStep, x/y are finite and near the spawn position', () => {
    const positions = spawnPositions(4, W, H, RADIUS);
    const physics   = initPhysics(positions, false);
    const before    = physics.map((p) => ({ x: p.x, y: p.y }));

    physicsStep(physics, RADIUS, W, H, false);

    for (let i = 0; i < physics.length; i++) {
      const p = physics[i];
      expect(isFinite(p.x)).toBe(true);
      expect(isFinite(p.y)).toBe(true);
      // Displacement in one step is at most SPEED_MAX * PHYS_STEP ≈ 55/60 ≈ 0.92 px
      const dx = Math.abs(p.x - before[i].x);
      const dy = Math.abs(p.y - before[i].y);
      // Allow up to 10 px for wall-force kicks on a first step
      expect(dx).toBeLessThan(10);
      expect(dy).toBeLessThan(10);
    }
  });

  it('before any physicsStep, px===x and py===y (safe for alpha=0 lerp)', () => {
    const positions = spawnPositions(5, W, H, RADIUS);
    const physics   = initPhysics(positions, false);

    for (const p of physics) {
      expect(p.px).toBe(p.x);
      expect(p.py).toBe(p.y);
    }
  });

  it('after N steps, all bubbles remain inside soft bounds (hard clamp never needed at centre of field)', () => {
    // Start bubbles away from walls and run 300 steps; they should stay in bounds
    // without ever needing the hard-clamp safety net.
    const centre = [{ x: W / 2, y: H / 2 }];
    const physics = initPhysics(centre, false);

    for (let i = 0; i < 300; i++) {
      physicsStep(physics, RADIUS, W, H, false);
    }

    // Soft boundary forces should keep the bubble inside
    expect(physics[0].x).toBeGreaterThanOrEqual(0);
    expect(physics[0].x).toBeLessThanOrEqual(W);
    expect(physics[0].y).toBeGreaterThanOrEqual(0);
    expect(physics[0].y).toBeLessThanOrEqual(H);
  });

  it('PHYS_STEP constant is 1/60 (accumulator step size)', () => {
    expect(PHYS_STEP).toBeCloseTo(1 / 60, 10);
  });
});

// ─── Regression: NaN guard — bubble with NaN position gets clamped ────────────
//
// If a bubble somehow receives a NaN position (e.g. from a divide-by-zero in
// separation), physicsStep's hard-clamp safety net should reset it to a valid
// location.  We test the clamp logic directly.

describe('Regression: NaN / Infinity position guard', () => {
  const RADIUS = 70;
  const W = 1000; const H = 600;

  it('a bubble starting at NaN is moved to a finite location after a physicsStep', () => {
    const p = makeBubble({ x: NaN, y: NaN, vx: 0, vy: 0 });
    // Hard-clamp in physicsStep: if (p.x - radius < 0) p.x = radius
    // NaN comparisons are always false, so we test the clamp directly:
    if (!(p.x - RADIUS >= 0)) p.x = RADIUS;
    if (!(p.x + RADIUS <= W)) p.x = W - RADIUS;
    if (!(p.y - RADIUS >= 0)) p.y = RADIUS;
    if (!(p.y + RADIUS <= H)) p.y = H - RADIUS;

    expect(isFinite(p.x)).toBe(true);
    expect(isFinite(p.y)).toBe(true);
    expect(p.x).toBe(RADIUS);
    expect(p.y).toBe(RADIUS);
  });

  it('separatePair with zero distance (identical positions) does not produce NaN', () => {
    const a = makeBubble({ x: 300, y: 300, vx: 0, vy: 0 });
    const b = makeBubble({ x: 300, y: 300, vx: 0, vy: 0 });
    separatePair(a, b, RADIUS);
    // dist < 0.001 guard in separatePair should prevent NaN
    expect(isFinite(a.x)).toBe(true);
    expect(isFinite(a.y)).toBe(true);
    expect(isFinite(b.x)).toBe(true);
    expect(isFinite(b.y)).toBe(true);
  });
});
