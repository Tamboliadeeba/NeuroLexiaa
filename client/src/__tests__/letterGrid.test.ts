/**
 * client/src/__tests__/letterGrid.test.ts
 *
 * Unit tests for:
 *   1. buildRows() — layout helper
 *   2. Grid box-state logic — correct, skipped, self-reported rules
 */

import { describe, it, expect } from 'vitest';
import { buildRows } from '../lib/letterGrid';

// ─── 1. buildRows ─────────────────────────────────────────────────────────────

describe('buildRows', () => {
  it('26 items → [10, 10, 6]', () => {
    expect(buildRows(26, 10)).toEqual([10, 10, 6]);
  });

  it('13 items → [10, 3] (Hindi phase 1)', () => {
    expect(buildRows(13, 10)).toEqual([10, 3]);
  });

  it('20 items → [10, 10] (no partial last row)', () => {
    expect(buildRows(20, 10)).toEqual([10, 10]);
  });

  it('5 items → [5] (single partial row)', () => {
    expect(buildRows(5, 10)).toEqual([5]);
  });

  it('10 items → [10] (exactly one full row)', () => {
    expect(buildRows(10, 10)).toEqual([10]);
  });

  it('0 items → []', () => {
    expect(buildRows(0, 10)).toEqual([]);
  });

  it('1 item → [1]', () => {
    expect(buildRows(1, 10)).toEqual([1]);
  });

  it('row widths sum to totalItems for all counts 1–30', () => {
    for (let n = 1; n <= 30; n++) {
      const rows = buildRows(n, 10);
      const sum = rows.reduce((a, b) => a + b, 0);
      expect(sum).toBe(n);
    }
  });

  it('no row exceeds colsPerRow', () => {
    for (let n = 1; n <= 30; n++) {
      const rows = buildRows(n, 10);
      for (const r of rows) {
        expect(r).toBeLessThanOrEqual(10);
        expect(r).toBeGreaterThan(0);
      }
    }
  });

  it('last partial row is always < colsPerRow or == colsPerRow (never empty)', () => {
    const rows26 = buildRows(26, 10);
    expect(rows26[rows26.length - 1]).toBe(6); // partial

    const rows20 = buildRows(20, 10);
    expect(rows20[rows20.length - 1]).toBe(10); // full last row — no partial

    const rows10 = buildRows(10, 10);
    expect(rows10).toHaveLength(1);
    expect(rows10[0]).toBe(10);
  });

  it('works with colsPerRow = 5', () => {
    expect(buildRows(12, 5)).toEqual([5, 5, 2]);
    expect(buildRows(10, 5)).toEqual([5, 5]);
  });
});

// ─── 2. Grid box-state logic ──────────────────────────────────────────────────
// These tests model the state derivation in LetterProgressGrid exactly.

type BoxState = 'pending' | 'current' | 'done' | 'skipped';

function deriveState(
  idx: number,
  currentIdx: number,
  completedIdxs: Set<number>,
  skippedIdxs: Set<number>,
): BoxState {
  if (completedIdxs.has(idx)) return 'done';
  if (skippedIdxs.has(idx)) return 'skipped';
  if (idx === currentIdx) return 'current';
  return 'pending';
}

describe('Grid box-state logic', () => {
  it('verified-correct result marks ONLY that box done', () => {
    const completed = new Set([3]);
    const skipped   = new Set<number>();

    expect(deriveState(3, 4, completed, skipped)).toBe('done');
    expect(deriveState(0, 4, completed, skipped)).toBe('pending');
    expect(deriveState(4, 4, completed, skipped)).toBe('current');
    expect(deriveState(5, 4, completed, skipped)).toBe('pending');
  });

  it('skipped item (3 tries) shows as skipped, not done', () => {
    const completed = new Set<number>();
    const skipped   = new Set([2]);

    expect(deriveState(2, 3, completed, skipped)).toBe('skipped');
  });

  it('self-reported item shows as skipped, not done', () => {
    const completed = new Set<number>();
    const skipped   = new Set([1]); // "I said it" maps to skippedIdxs

    expect(deriveState(1, 2, completed, skipped)).toBe('skipped');
  });

  it('override-PIN success shows as skipped, not done', () => {
    const completed = new Set<number>();
    const skipped   = new Set([5]); // override PIN also maps to skippedIdxs

    expect(deriveState(5, 6, completed, skipped)).toBe('skipped');
  });

  it('done takes priority over skipped if both are set (should never happen, but guard)', () => {
    const completed = new Set([2]);
    const skipped   = new Set([2]);

    // done wins because it is checked first
    expect(deriveState(2, 3, completed, skipped)).toBe('done');
  });

  it('current box is highlighted on the active idx', () => {
    const completed = new Set<number>();
    const skipped   = new Set<number>();

    expect(deriveState(7, 7, completed, skipped)).toBe('current');
    expect(deriveState(6, 7, completed, skipped)).toBe('pending');
    expect(deriveState(8, 7, completed, skipped)).toBe('pending');
  });

  it('no box shows as done after a skip', () => {
    const completed = new Set<number>();
    const skipped   = new Set([0, 1, 2]);

    for (let i = 0; i < 10; i++) {
      const state = deriveState(i, 3, completed, skipped);
      expect(state).not.toBe('done');
    }
  });

  it('no box shows green check for self-reported', () => {
    // All self-reported land in skippedIdxs, never completedIdxs
    const completed = new Set<number>();
    const skipped   = new Set([0, 1, 2, 3]);

    for (let i = 0; i < 10; i++) {
      const state = deriveState(i, 4, completed, skipped);
      expect(state).not.toBe('done');
    }
  });

  it('multiple correct answers mark multiple boxes done', () => {
    const completed = new Set([0, 2, 5]);
    const skipped   = new Set<number>();

    expect(deriveState(0, 6, completed, skipped)).toBe('done');
    expect(deriveState(2, 6, completed, skipped)).toBe('done');
    expect(deriveState(5, 6, completed, skipped)).toBe('done');
    expect(deriveState(1, 6, completed, skipped)).toBe('pending');
    expect(deriveState(3, 6, completed, skipped)).toBe('pending');
    expect(deriveState(6, 6, completed, skipped)).toBe('current');
  });

  it('grid resets correctly on phase change (empty sets)', () => {
    // Simulate phase reset: new empty sets
    const completed = new Set<number>();
    const skipped   = new Set<number>();

    for (let i = 0; i < 26; i++) {
      const state = deriveState(i, 0, completed, skipped);
      if (i === 0) expect(state).toBe('current');
      else expect(state).toBe('pending');
    }
  });
});
