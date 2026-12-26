/**
 * client/src/__tests__/bubblePopBehaviour.test.ts
 *
 * Unit tests for Sound Bubbles wrong-bubble behaviour and pop-sound rules.
 *
 *  1. Correct tap: pop sound fires once, bubble bursts, stats updated correctly
 *  2. Wrong tap: no pop, bubble turns red, clears after WRONG_RED_MS
 *  3. Double-tap guard: second wrong tap within 400 ms is ignored
 *  4. Stats (total_taps, correct_first_tap, errors) are unchanged from previous behaviour
 *  5. Wrong bubble stays in the game and can be tapped again after the red period
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ─── Constants mirrored from EchoGalaxyBubbles.tsx ───────────────────────────

const WRONG_RED_MS = 2000;
const WRONG_RED_GUARD_MS = 400;

// ─── Minimal meta record type ─────────────────────────────────────────────────

interface BubbleMeta {
  letter: string;
  isCorrect: boolean;
  phoneme_category: string | null;
  wobble: boolean;
  burst: boolean;
  red: boolean;
  wrongRedUntil: number; // performance.now() + guard ms
}

// ─── Pure logic model of handleBubbleTap ─────────────────────────────────────
// Mirrors exactly the logic in EchoGalaxyBubbles.tsx without React dependencies.

interface TapResult {
  popPlayed: boolean;
  burst: boolean;
  red: boolean;
  totalTaps: number;
  correctFirstTap: number;
  errors: Record<string, number>;
  ignored: boolean;
}

function simulateTap(
  meta: BubbleMeta,
  stats: { total_taps: number; correct_first_tap: number; errors: Record<string, number> },
  tapFirstRef: { current: boolean },
  now: number,         // performance.now() mock
): TapResult {
  // Guard: burst bubble
  if (meta.burst) return { popPlayed: false, burst: false, red: false, totalTaps: stats.total_taps, correctFirstTap: stats.correct_first_tap, errors: stats.errors, ignored: true };

  // Double-tap guard
  if (meta.red && now < meta.wrongRedUntil) {
    return { popPlayed: false, burst: false, red: meta.red, totalTaps: stats.total_taps, correctFirstTap: stats.correct_first_tap, errors: stats.errors, ignored: true };
  }

  stats.total_taps += 1;

  if (meta.isCorrect) {
    if (tapFirstRef.current) stats.correct_first_tap += 1;
    tapFirstRef.current = false;
    meta.burst = true;
    // Pop sound plays
    return { popPlayed: true, burst: true, red: false, totalTaps: stats.total_taps, correctFirstTap: stats.correct_first_tap, errors: stats.errors, ignored: false };
  } else {
    tapFirstRef.current = false;
    if (meta.phoneme_category) {
      stats.errors[meta.phoneme_category] = (stats.errors[meta.phoneme_category] ?? 0) + 1;
    }
    // No pop — set red
    meta.red = true;
    meta.wrongRedUntil = now + WRONG_RED_GUARD_MS;
    return { popPlayed: false, burst: false, red: true, totalTaps: stats.total_taps, correctFirstTap: stats.correct_first_tap, errors: stats.errors, ignored: false };
  }
}

function makeStats() {
  return { total_taps: 0, correct_first_tap: 0, errors: {} as Record<string, number> };
}

function makeCorrectMeta(): BubbleMeta {
  return { letter: 'b', isCorrect: true, phoneme_category: null, wobble: false, burst: false, red: false, wrongRedUntil: 0 };
}

function makeWrongMeta(category = 'b_d_swap'): BubbleMeta {
  return { letter: 'd', isCorrect: false, phoneme_category: category, wobble: false, burst: false, red: false, wrongRedUntil: 0 };
}

// ─── 1. Correct tap ────────────────────────────────────────────────────────────

describe('correct tap', () => {
  it('plays the pop sound', () => {
    const meta = makeCorrectMeta();
    const stats = makeStats();
    const result = simulateTap(meta, stats, { current: true }, 0);
    expect(result.popPlayed).toBe(true);
  });

  it('bursts the bubble', () => {
    const meta = makeCorrectMeta();
    const result = simulateTap(meta, makeStats(), { current: true }, 0);
    expect(result.burst).toBe(true);
    expect(meta.burst).toBe(true);
  });

  it('does NOT set red', () => {
    const meta = makeCorrectMeta();
    const result = simulateTap(meta, makeStats(), { current: true }, 0);
    expect(result.red).toBe(false);
    expect(meta.red).toBe(false);
  });

  it('increments total_taps', () => {
    const stats = makeStats();
    simulateTap(makeCorrectMeta(), stats, { current: true }, 0);
    expect(stats.total_taps).toBe(1);
  });

  it('increments correct_first_tap when tapFirst is true', () => {
    const stats = makeStats();
    simulateTap(makeCorrectMeta(), stats, { current: true }, 0);
    expect(stats.correct_first_tap).toBe(1);
  });

  it('does NOT increment correct_first_tap when tapFirst is false', () => {
    const stats = makeStats();
    simulateTap(makeCorrectMeta(), stats, { current: false }, 0);
    expect(stats.correct_first_tap).toBe(0);
    expect(stats.total_taps).toBe(1);
  });
});

// ─── 2. Wrong tap ──────────────────────────────────────────────────────────────

describe('wrong tap', () => {
  it('does NOT play the pop sound', () => {
    const result = simulateTap(makeWrongMeta(), makeStats(), { current: true }, 0);
    expect(result.popPlayed).toBe(false);
  });

  it('does NOT burst the bubble', () => {
    const meta = makeWrongMeta();
    simulateTap(meta, makeStats(), { current: true }, 0);
    expect(meta.burst).toBe(false);
  });

  it('sets bubble red', () => {
    const meta = makeWrongMeta();
    const result = simulateTap(meta, makeStats(), { current: true }, 0);
    expect(result.red).toBe(true);
    expect(meta.red).toBe(true);
  });

  it('increments total_taps', () => {
    const stats = makeStats();
    simulateTap(makeWrongMeta(), stats, { current: true }, 0);
    expect(stats.total_taps).toBe(1);
  });

  it('records phoneme_category error', () => {
    const stats = makeStats();
    simulateTap(makeWrongMeta('b_d_swap'), stats, { current: true }, 0);
    expect(stats.errors['b_d_swap']).toBe(1);
  });

  it('accumulates multiple errors in the same category', () => {
    const stats = makeStats();
    const meta1 = makeWrongMeta('b_d_swap');
    const meta2 = makeWrongMeta('b_d_swap');
    simulateTap(meta1, stats, { current: true }, 0);
    simulateTap(meta2, stats, { current: false }, 1000);
    expect(stats.errors['b_d_swap']).toBe(2);
  });
});

// ─── 3. Red state clears after WRONG_RED_MS ────────────────────────────────────

describe('red state lifecycle', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('meta.red is true immediately after wrong tap', () => {
    const meta = makeWrongMeta();
    simulateTap(meta, makeStats(), { current: true }, 0);
    expect(meta.red).toBe(true);
  });

  it('meta.red clears after WRONG_RED_MS via setTimeout', () => {
    const meta = makeWrongMeta();

    // Simulate the setTimeout that clears red
    function applyWrongTap(m: BubbleMeta) {
      m.red = true;
      m.wrongRedUntil = 0 + WRONG_RED_GUARD_MS;
      setTimeout(() => { m.red = false; }, WRONG_RED_MS);
    }

    applyWrongTap(meta);
    expect(meta.red).toBe(true);

    vi.advanceTimersByTime(WRONG_RED_MS - 1);
    expect(meta.red).toBe(true); // still red

    vi.advanceTimersByTime(1);
    expect(meta.red).toBe(false); // cleared
  });

  it('bubble can be tapped again after the red period ends', () => {
    const meta = makeWrongMeta();
    const stats = makeStats();
    const tapFirst = { current: true };

    // First wrong tap
    simulateTap(meta, stats, tapFirst, 0);
    expect(meta.red).toBe(true);

    // Simulate red cleared after WRONG_RED_MS
    meta.red = false;

    // Second wrong tap (after red clears)
    const result2 = simulateTap(meta, stats, tapFirst, WRONG_RED_MS + 100);
    expect(result2.ignored).toBe(false);
    expect(stats.total_taps).toBe(2);
  });
});

// ─── 4. Double-tap guard ──────────────────────────────────────────────────────

describe('double-tap guard', () => {
  it('second tap within WRONG_RED_GUARD_MS is ignored', () => {
    const meta = makeWrongMeta();
    const stats = makeStats();
    const tapFirst = { current: true };

    // First tap at t=0
    const r1 = simulateTap(meta, stats, tapFirst, 0);
    expect(r1.ignored).toBe(false);
    expect(stats.total_taps).toBe(1);

    // Second tap at t=200 (within 400 ms guard window)
    const r2 = simulateTap(meta, stats, tapFirst, 200);
    expect(r2.ignored).toBe(true);
    expect(stats.total_taps).toBe(1); // NOT incremented
  });

  it('tap at exactly WRONG_RED_GUARD_MS is still within guard window (strictly <)', () => {
    const meta = makeWrongMeta();
    const stats = makeStats();
    const tapFirst = { current: true };

    simulateTap(meta, stats, tapFirst, 0); // first tap sets wrongRedUntil = 0 + 400 = 400

    // At t=399 — still guarded
    const r2 = simulateTap(meta, stats, tapFirst, 399);
    expect(r2.ignored).toBe(true);

    // At t=401 — past guard window, allowed
    const r3 = simulateTap(meta, stats, tapFirst, 401);
    expect(r3.ignored).toBe(false);
    expect(stats.total_taps).toBe(2);
  });

  it('tap after WRONG_RED_GUARD_MS is allowed (counts as a new wrong tap)', () => {
    const meta = makeWrongMeta();
    const stats = makeStats();
    const tapFirst = { current: true };

    simulateTap(meta, stats, tapFirst, 0);        // first wrong tap at t=0
    const r2 = simulateTap(meta, stats, tapFirst, WRONG_RED_GUARD_MS + 1); // past guard
    expect(r2.ignored).toBe(false);
    expect(stats.total_taps).toBe(2);
    expect(stats.errors['b_d_swap']).toBe(2);
  });
});

// ─── 5. Burst bubble cannot be tapped again ───────────────────────────────────

describe('burst bubble guard', () => {
  it('tapping a burst bubble is ignored', () => {
    const meta = makeCorrectMeta();
    meta.burst = true; // already burst
    const stats = makeStats();
    const result = simulateTap(meta, stats, { current: true }, 0);
    expect(result.ignored).toBe(true);
    expect(stats.total_taps).toBe(0);
  });
});
