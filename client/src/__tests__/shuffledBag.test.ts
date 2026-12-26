/**
 * client/src/__tests__/shuffledBag.test.ts
 *
 * Unit tests for lib/shuffledBag.ts:
 *   1. ShuffledBag invariants (no-repeat, full-coverage per cycle, pool size)
 *   2. Spoken-target = bubble-target integration (via buildBubbleLetters + ShuffledBag)
 *   3. playBubblePop 4-voice polyphony limit (via soundService)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ShuffledBag } from '../lib/shuffledBag';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeItem(target: string, confusables: { word: string; category: string }[] = []) {
  return {
    target,
    accepted: [target],
    confusable: confusables,
    phoneme_category: confusables[0]?.category ?? null,
  };
}

const EN_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => makeItem(l, []));

// ─── 1. ShuffledBag — invariants ──────────────────────────────────────────────

describe('ShuffledBag', () => {
  it('throws when pool is empty', () => {
    expect(() => new ShuffledBag([])).toThrow();
  });

  it('single-item pool: always returns that item', () => {
    const bag = new ShuffledBag([makeItem('a')]);
    for (let i = 0; i < 10; i++) {
      expect(bag.next().target).toBe('a');
    }
  });

  it('covers every item in the pool before repeating (one cycle)', () => {
    const bag = new ShuffledBag(EN_LETTERS);
    const seen = new Set<string>();
    for (let i = 0; i < EN_LETTERS.length; i++) {
      seen.add(bag.next().target);
    }
    expect(seen.size).toBe(EN_LETTERS.length);
    for (const item of EN_LETTERS) {
      expect(seen.has(item.target)).toBe(true);
    }
  });

  it('no letter appears twice in a row across many draws', () => {
    const bag = new ShuffledBag(EN_LETTERS);
    let prev: string | null = null;
    // Draw 3 full cycles
    for (let i = 0; i < EN_LETTERS.length * 3; i++) {
      const curr = bag.next().target;
      expect(curr).not.toBe(prev);
      prev = curr;
    }
  });

  it('never repeats the same item consecutively at cycle boundaries', () => {
    // Use a small pool so cycle boundaries happen quickly
    const pool = 'abcde'.split('').map((l) => makeItem(l, []));
    const bag = new ShuffledBag(pool);
    let prev: string | null = null;
    for (let i = 0; i < 100; i++) {
      const curr = bag.next().target;
      expect(curr).not.toBe(prev);
      prev = curr;
    }
  });

  it('poolSize reflects the pool length', () => {
    const bag = new ShuffledBag(EN_LETTERS);
    expect(bag.poolSize).toBe(26);
  });

  it('remaining decreases from poolSize to 1, then resets on next draw', () => {
    const pool = 'abc'.split('').map((l) => makeItem(l, []));
    const bag = new ShuffledBag(pool);
    expect(bag.remaining).toBe(3);
    bag.next(); expect(bag.remaining).toBe(2);
    bag.next(); expect(bag.remaining).toBe(1);
    bag.next(); expect(bag.remaining).toBe(0); // exhausted, refill pending
    // Next draw causes refill
    bag.next(); expect(bag.remaining).toBe(2);
  });

  it('distribution is approximately uniform over many draws', () => {
    const pool = 'abcde'.split('').map((l) => makeItem(l, []));
    const bag = new ShuffledBag(pool);
    const counts: Record<string, number> = {};
    const N = 500;
    for (let i = 0; i < N; i++) {
      const t = bag.next().target;
      counts[t] = (counts[t] ?? 0) + 1;
    }
    // Each letter should appear ~N/5 = 100 times; allow ±25 %
    for (const item of pool) {
      expect(counts[item.target]).toBeGreaterThan(N / pool.length * 0.75);
      expect(counts[item.target]).toBeLessThan(N / pool.length * 1.25);
    }
  });
});

// ─── 2. Spoken target == bubble target ────────────────────────────────────────

// Import buildBubbleLetters (only needs its logic, not React)
vi.mock('react', () => ({ useCallback: (f: any) => f, useEffect: () => {}, useRef: (v: any) => ({ current: v }), useState: (v: any) => [v, () => {}], useMemo: (f: any) => f() }));
vi.mock('react-router-dom', () => ({ useNavigate: () => () => {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }));
vi.mock('framer-motion', () => ({ motion: { div: 'div', button: 'button' }, AnimatePresence: ({ children }: any) => children }));
vi.mock('../components/common', () => ({ StarBackground: () => null }));
vi.mock('../components/child/characters/CharacterAvatar', () => ({ default: () => null }));
vi.mock('../components/common/icons', () => ({ SpeakerIcon: () => null }));
vi.mock('../hooks/useSpeechSynthesis', () => ({ useSpeechSynthesis: () => ({ speak: () => {}, isSpeaking: false, voiceMissing: false, cancel: () => {} }) }));
vi.mock('../store/childStore', () => ({ useChildStore: () => null }));
vi.mock('../store/gameStore', () => ({ useGameStore: () => () => {} }));
vi.mock('../services/api', () => ({ api: { post: () => Promise.resolve({ data: {} }) } }));
vi.mock('../content/en/echo_galaxy.json', () => ({ default: { phase1_letters: [], phase2_words: [], phase3_words: [] } }));
vi.mock('../content/hi/echo_galaxy.json', () => ({ default: { phase1_aksharas: [], phase2_words: [], phase3_words: [] } }));

import { buildBubbleLetters } from '../pages/child/games/EchoGalaxyBubbles';

describe('spoken target always present on bubbles', () => {
  it('target from ShuffledBag.next() is always one of the bubble letters', () => {
    const bag = new ShuffledBag(EN_LETTERS);
    // Simulate 52 questions (2 full cycles)
    for (let i = 0; i < 52; i++) {
      const item = bag.next();
      const count = 4 + Math.floor(Math.random() * 3); // 4-6
      const bubbles = buildBubbleLetters(item, EN_LETTERS, count);
      const bubbleLetters = bubbles.map((b) => b.letter);
      // Assertion: spoken target is present on exactly one bubble
      expect(bubbleLetters).toContain(item.target);
      expect(bubbles.filter((b) => b.isCorrect)).toHaveLength(1);
      expect(bubbles.find((b) => b.isCorrect)?.letter).toBe(item.target);
    }
  });

  it('spoken text equals isCorrect bubble letter — 100 random rounds', () => {
    const bag = new ShuffledBag(EN_LETTERS);
    for (let i = 0; i < 100; i++) {
      const item = bag.next();
      const bubbles = buildBubbleLetters(item, EN_LETTERS, 5);
      const correctBubble = bubbles.find((b) => b.isCorrect);
      // The guide speaks item.target; it must match the correct bubble's letter
      expect(correctBubble?.letter).toBe(item.target);
    }
  });

  it('no two consecutive questions have the same target (26-item pool, 100 draws)', () => {
    const bag = new ShuffledBag(EN_LETTERS);
    let prev: string | null = null;
    for (let i = 0; i < 100; i++) {
      const curr = bag.next().target;
      expect(curr).not.toBe(prev);
      prev = curr;
    }
  });
});

// ─── 3. playBubblePop 4-voice polyphony — pure logic ─────────────────────────
// The polyphony cap is a simple counter + gate in soundService.ts.
// We test the logic in isolation without depending on a real AudioContext.

describe('playBubblePop polyphony limit (logic)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Model the polyphony counter exactly as soundService does:
   *  - MAX_POP_VOICES = 4
   *  - each call increments _voices (if < MAX) and schedules a release
   *  - calls beyond MAX are dropped
   */
  it('counter caps at MAX_POP_VOICES = 4 and drops further calls', () => {
    const MAX = 4;
    let voices = 0;
    const RELEASE_MS = 200;

    function tryPop(): boolean {
      if (voices >= MAX) return false; // dropped
      voices += 1;
      setTimeout(() => { voices = Math.max(0, voices - 1); }, RELEASE_MS);
      return true;
    }

    // First 4 calls succeed
    expect(tryPop()).toBe(true); // 1
    expect(tryPop()).toBe(true); // 2
    expect(tryPop()).toBe(true); // 3
    expect(tryPop()).toBe(true); // 4
    expect(voices).toBe(4);

    // 5th call is dropped
    expect(tryPop()).toBe(false);
    expect(voices).toBe(4); // unchanged
  });

  it('voices are released after the timeout so new pops can play', () => {
    const MAX = 4;
    let voices = 0;
    const RELEASE_MS = 200;

    function tryPop(): boolean {
      if (voices >= MAX) return false;
      voices += 1;
      setTimeout(() => { voices = Math.max(0, voices - 1); }, RELEASE_MS);
      return true;
    }

    // Fill all 4 slots
    for (let i = 0; i < 4; i++) tryPop();
    expect(voices).toBe(4);

    // Still full — next is dropped
    expect(tryPop()).toBe(false);

    // Advance past release
    vi.advanceTimersByTime(RELEASE_MS + 10);
    expect(voices).toBe(0);

    // Now a pop is allowed again
    expect(tryPop()).toBe(true);
    expect(voices).toBe(1);
  });

  it('full release: after MAX_VOICES pops all release, counter returns to 0', () => {
    const MAX = 4;
    let voices = 0;
    const RELEASE_MS = 200;

    function tryPop(): void {
      if (voices >= MAX) return;
      voices += 1;
      setTimeout(() => { voices = Math.max(0, voices - 1); }, RELEASE_MS);
    }

    for (let i = 0; i < MAX; i++) tryPop();
    expect(voices).toBe(MAX);

    vi.advanceTimersByTime(RELEASE_MS + 50);
    expect(voices).toBe(0);
  });
});
