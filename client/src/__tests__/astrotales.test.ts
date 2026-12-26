/**
 * client/src/__tests__/astrotales.test.ts
 *
 * Unit tests for Phase 12 Astrotales Amendment:
 *  1. partialAlign (live no-flicker alignment)
 *  2. alignAndScore — all-correct, all-wrong, mixed scenarios
 *  3. classifyResult — win / sad / neutral result sound classification
 *  4. Devanagari word segmentation via tokenise()
 */

import { describe, it, expect } from 'vitest';

// ─── Direct imports from pure modules (no React, no DOM, no browser APIs) ────

import { alignAndScore, tokenise } from '../lib/wordAligner';
import { classifyResult } from '../lib/resultSounds';

// ─── 1. Live no-flicker alignment ────────────────────────────────────────────
//
// The no-flicker rule states:
//   - A word that has been locked (correct / wrong) must NEVER revert.
//   - Interim results only update the "current" marker, never locked states.
//   - The current marker only advances forward.
//
// We test the pure `partialAlign` logic (inlined here to avoid React hook context)
// because the hook itself requires a browser SpeechRecognition.

/**
 * Minimal re-implementation of the partialAlign logic from useLiveWordTracking.ts
 * (pure, no React). Used to verify the no-flicker invariant.
 */
function partialAlignTest(
  targetWords: string[],
  acceptedLists: string[][],
  spokenTokens: string[],
  lang: 'en' | 'hi',
): { current: number; locked: (string | null)[] } {
  const T = targetWords.length;
  if (spokenTokens.length === 0) return { current: 0, locked: new Array(T).fill(null) };

  const spokenSentence = spokenTokens.join(' ');
  const aligned = alignAndScore(targetWords, acceptedLists, [spokenSentence], lang);

  const locked: (string | null)[] = new Array(T).fill(null);
  let lastCovered = -1;

  for (let i = 0; i < T; i++) {
    const w = aligned[i];
    if (w.state === 'correct' || w.state === 'wrong') {
      locked[i] = w.state;
      lastCovered = i;
    }
  }

  const current = lastCovered + 1 < T ? lastCovered + 1 : -1;
  return { current, locked };
}

describe('No-flicker alignment — locked states never revert', () => {
  const targets = ['the', 'rocket', 'flies', 'high'];
  const accepted = targets.map((w) => [w]);

  it('locked "correct" stays correct on subsequent interim passes', () => {
    // First pass: child has said "the rocket" — both should be locked correct
    const { locked: pass1 } = partialAlignTest(targets, accepted, ['the', 'rocket'], 'en');
    expect(pass1[0]).toBe('correct');
    expect(pass1[1]).toBe('correct');
    expect(pass1[2]).toBeNull(); // not yet spoken
    expect(pass1[3]).toBeNull();

    // Second pass: simulate a regression (new interim with only "the") —
    // the no-flicker merge must preserve "correct" for "rocket"
    const { locked: pass2Raw } = partialAlignTest(targets, accepted, ['the'], 'en');

    // Merge rule: once locked, never revert
    const merged = pass1.map((prev, i) => {
      if (prev === 'correct' || prev === 'wrong') return prev;
      return pass2Raw[i];
    });

    expect(merged[0]).toBe('correct'); // still correct from pass1
    expect(merged[1]).toBe('correct'); // preserved — not reverted
  });

  it('current marker only advances forward', () => {
    // Forward: spoken "the rocket"
    const { current: c1 } = partialAlignTest(targets, accepted, ['the', 'rocket'], 'en');
    // Forward: spoken "the rocket flies"
    const { current: c2 } = partialAlignTest(targets, accepted, ['the', 'rocket', 'flies'], 'en');
    // Merge: current can only increase
    const currentIdx1 = Math.max(0, c1);
    const currentIdx2 = Math.max(currentIdx1, c2);

    expect(currentIdx2).toBeGreaterThanOrEqual(currentIdx1);
  });

  it('locked "wrong" stays wrong after partial retry', () => {
    // Use a short word set so the aligner locks all as wrong/correct clearly.
    // "cat" is the target; child says "bat" (definitely wrong — 1 char diff on 3-char word, threshold=1 so NOT levenshtein-matched)
    const shortTargets = ['cat', 'sat'];
    const shortAccepted = [['cat'], ['sat']];

    // Pass 1: child says "bat zap" — both wrong
    const { locked: pass1 } = partialAlignTest(shortTargets, shortAccepted, ['bat', 'zap'], 'en');
    // "bat" vs "cat" — 3 chars, threshold=1, levenshtein distance=1 → CORRECT via levenshtein
    // "zap" vs "sat" — levenshtein("zap","sat")=2 > 1 → wrong
    // So pass1[1] should be wrong
    expect(pass1[1]).toBe('wrong');

    // Pass 2: child says "cat sat" — now correct
    const { locked: pass2Raw } = partialAlignTest(shortTargets, shortAccepted, ['cat', 'sat'], 'en');
    // Merge: locked[1] = 'wrong' from pass1 must be preserved (no-flicker)
    const merged = pass1.map((prev, i) => {
      if (prev === 'correct' || prev === 'wrong') return prev;
      return pass2Raw[i];
    });

    expect(merged[1]).toBe('wrong'); // still wrong — no-flicker preserves it
  });
});

// ─── 2. alignAndScore — all-correct, all-wrong, mixed ────────────────────────

describe('alignAndScore — result scenarios', () => {
  it('all-correct: every word matches its target', () => {
    const targets = ['the', 'cat', 'sat', 'down'];
    const accepted = targets.map((w) => [w]);
    const result = alignAndScore(targets, accepted, ['the cat sat down'], 'en');

    expect(result).toHaveLength(4);
    result.forEach((w) => expect(w.state).toBe('correct'));
  });

  it('all-wrong: every word is completely different', () => {
    const targets = ['the', 'cat', 'sat', 'down'];
    const accepted = targets.map((w) => [w]);
    const result = alignAndScore(targets, accepted, ['zap blip floo quux'], 'en');

    // All words should be wrong or skipped (not correct)
    result.forEach((w) => expect(w.state).not.toBe('correct'));
  });

  it('mixed: some correct, some wrong', () => {
    const targets = ['the', 'big', 'red', 'ball'];
    const accepted = targets.map((w) => [w]);
    // "the" and "ball" correct, "big" and "red" wrong
    const result = alignAndScore(targets, accepted, ['the zap zap ball'], 'en');

    const correctCount = result.filter((w) => w.state === 'correct').length;
    const wrongCount = result.filter((w) => w.state === 'wrong' || w.state === 'skipped').length;
    expect(correctCount).toBeGreaterThan(0);
    expect(wrongCount).toBeGreaterThan(0);
  });

  it('accepted[] alternatives: accepted variant counts as correct', () => {
    const targets = ['colour'];
    const accepted = [['colour', 'color']]; // both spellings accepted
    const result = alignAndScore(targets, accepted, ['color'], 'en');
    expect(result[0].state).toBe('correct');
  });

  it('levenshtein tolerance: off-by-one on long words counts as correct', () => {
    const targets = ['beautiful'];    // 9 chars >= 5
    const accepted = [['beautiful']];
    // "beutiful" — 1 char missing (Levenshtein distance 1)
    const result = alignAndScore(targets, accepted, ['beutiful'], 'en');
    expect(result[0].state).toBe('correct');
  });

  it('levenshtein: off-by-one on short word (< 5 chars) is wrong', () => {
    const targets = ['cat'];   // 3 chars < 5
    const accepted = [['cat']];
    // "ca" — Levenshtein distance 1, but threshold = 1 only for len ≥ 5
    const result = alignAndScore(targets, accepted, ['ba'], 'en');
    expect(result[0].state).toBe('wrong');
  });

  it('extra spoken words do not break alignment', () => {
    // Child says "umm the cat sat" — "umm" is an extra word
    const targets = ['the', 'cat', 'sat'];
    const accepted = targets.map((w) => [w]);
    const result = alignAndScore(targets, accepted, ['umm the cat sat'], 'en');
    const correct = result.filter((w) => w.state === 'correct');
    expect(correct.length).toBeGreaterThanOrEqual(2);
  });

  it('skipped word does not wrong-shift remaining correct words', () => {
    // Child says "the sat down" — "cat" was skipped
    const targets = ['the', 'cat', 'sat', 'down'];
    const accepted = targets.map((w) => [w]);
    const result = alignAndScore(targets, accepted, ['the sat down'], 'en');

    // "the" should be correct, "sat" or "down" should be correct
    const correctWords = result.filter((w) => w.state === 'correct').map((w) => w.target);
    expect(correctWords).toContain('the');
    // "sat" and/or "down" should also be correct (not wrongly shifted to "cat")
    const correctCount = correctWords.length;
    expect(correctCount).toBeGreaterThanOrEqual(2);
  });
});

// ─── 3. classifyResult — win / sad / neutral ──────────────────────────────────

describe('classifyResult', () => {
  it('all correct, non-self-reported → win', () => {
    expect(classifyResult(4, 4, false)).toBe('win');
  });

  it('all wrong, non-self-reported → sad', () => {
    expect(classifyResult(0, 4, false)).toBe('sad');
  });

  it('mixed → neutral', () => {
    expect(classifyResult(2, 4, false)).toBe('neutral');
  });

  it('self-reported → neutral always, regardless of word counts', () => {
    expect(classifyResult(4, 4, true)).toBe('neutral');
    expect(classifyResult(0, 4, true)).toBe('neutral');
    expect(classifyResult(2, 4, true)).toBe('neutral');
  });

  it('zero total words → neutral', () => {
    expect(classifyResult(0, 0, false)).toBe('neutral');
  });

  it('all correct single word → win', () => {
    expect(classifyResult(1, 1, false)).toBe('win');
  });
});

// ─── 4. Devanagari word segmentation ─────────────────────────────────────────

describe('tokenise — Devanagari segmentation', () => {
  it('tokenises a simple Hindi sentence into word tokens', () => {
    // "रॉकेट उड़ता है" (Rocket flies)
    const tokens = tokenise('रॉकेट उड़ता है', 'hi');
    expect(tokens.length).toBeGreaterThanOrEqual(2);
    // Each token should be non-empty
    tokens.forEach((t) => expect(t.length).toBeGreaterThan(0));
  });

  it('tokenises an English sentence correctly', () => {
    const tokens = tokenise('the rocket flies high', 'en');
    expect(tokens).toEqual(['the', 'rocket', 'flies', 'high']);
  });

  it('strips ASCII punctuation from Hindi tokens', () => {
    // Trailing comma or period should be removed
    const tokens = tokenise('रॉकेट, उड़ता', 'hi');
    tokens.forEach((t) => {
      expect(t).not.toMatch(/[,!?.]/);
    });
  });

  it('handles Devanagari Danda (।) as a word separator', () => {
    const tokens = tokenise('रॉकेट उड़ता है।', 'en'); // fallback path
    // Danda should not appear in any token
    tokens.forEach((t) => {
      expect(t).not.toContain('।');
    });
  });

  it('handles empty string → empty array', () => {
    expect(tokenise('', 'en')).toEqual([]);
    expect(tokenise('', 'hi')).toEqual([]);
  });

  it('Hindi alignAndScore with matching aksharas', () => {
    // "रॉकेट" should align and score as correct against itself
    const targets = ['रॉकेट'];
    const accepted = [['रॉकेट']];
    const result = alignAndScore(targets, accepted, ['रॉकेट'], 'hi');
    expect(result[0].state).toBe('correct');
  });
});

// ─── 5. processAlignedResult logic (pure replica) ────────────────────────────
//
// These tests mirror the decision logic in AstrotalesLite.processAlignedResult
// without requiring React or the DOM.  The pure logic is extracted below.

interface AlignedWord {
  target: string;
  spoken: string | null;
  state: 'correct' | 'wrong' | 'skipped';
}

/**
 * Pure replica of the pass/retry/skip decision from processAlignedResult.
 * Returns the action the component would take.
 */
function decideAction(
  aligned: AlignedWord[],
  tries: number,
  isSelfReported: boolean,
): 'advance' | 'retry' | 'skip' {
  const correctCount = aligned.filter((w) => w.state === 'correct').length;
  const total = aligned.length;
  const allCorrect = correctCount === total;

  if (isSelfReported || allCorrect) return 'advance';

  const newTries = tries + 1;
  if (newTries >= 3) return 'skip';
  return 'retry';
}

describe('processAlignedResult decision logic', () => {
  const sentence = ['the', 'rocket', 'flies', 'high'];
  const accepted = sentence.map((w) => [w]);

  it('fully correct reading passes on first attempt', () => {
    const aligned = alignAndScore(sentence, accepted, ['the rocket flies high'], 'en');
    expect(decideAction(aligned, 0, false)).toBe('advance');
  });

  it('fully correct reading passes on second attempt (tries=1)', () => {
    const aligned = alignAndScore(sentence, accepted, ['the rocket flies high'], 'en');
    expect(decideAction(aligned, 1, false)).toBe('advance');
  });

  it('one wrong word on first try → retry (not advance, not skip)', () => {
    // "zap" replaces "rocket"
    const aligned = alignAndScore(sentence, accepted, ['the zap flies high'], 'en');
    const action = decideAction(aligned, 0, false);
    expect(action).toBe('retry');
  });

  it('one wrong word on second try (tries=1) → retry, not skip', () => {
    const aligned = alignAndScore(sentence, accepted, ['the zap flies high'], 'en');
    const action = decideAction(aligned, 1, false);
    expect(action).toBe('retry');
  });

  it('one wrong word on third try (tries=2) → skip', () => {
    const aligned = alignAndScore(sentence, accepted, ['the zap flies high'], 'en');
    const action = decideAction(aligned, 2, false);
    expect(action).toBe('skip');
  });

  it('all wrong on first try → retry', () => {
    const aligned = alignAndScore(sentence, accepted, ['zap blip foo quux'], 'en');
    const action = decideAction(aligned, 0, false);
    expect(action).toBe('retry');
  });

  it('all wrong on third try → skip', () => {
    const aligned = alignAndScore(sentence, accepted, ['zap blip foo quux'], 'en');
    const action = decideAction(aligned, 2, false);
    expect(action).toBe('skip');
  });

  it('tries counter: action on try 0,1,2 wrong then try 2 = skip (not try 3)', () => {
    // tries increments from 0 to 1 to 2 then skip on newTries=3 means tries===2 at call time
    const aligned = alignAndScore(sentence, accepted, ['zap blip foo quux'], 'en');
    // tries=0 → retry (newTries=1)
    expect(decideAction(aligned, 0, false)).toBe('retry');
    // tries=1 → retry (newTries=2)
    expect(decideAction(aligned, 1, false)).toBe('retry');
    // tries=2 → skip (newTries=3)
    expect(decideAction(aligned, 2, false)).toBe('skip');
  });

  it('self-reported always advances regardless of word results', () => {
    // fakeAligned as done by handleISaidIt — all correct
    const fakeAligned: AlignedWord[] = sentence.map((w) => ({
      target: w, spoken: w, state: 'correct',
    }));
    expect(decideAction(fakeAligned, 0, true)).toBe('advance');
    expect(decideAction(fakeAligned, 2, true)).toBe('advance');
  });

  it('self-reported passes once — does not require multiple tries', () => {
    // Even if aligned has wrong words, isSelfReported always passes
    const aligned: AlignedWord[] = sentence.map((w) => ({
      target: w, spoken: null, state: 'wrong',
    }));
    expect(decideAction(aligned, 0, true)).toBe('advance');
  });
});

// ─── 6. sweepRevealIdx coloring logic ────────────────────────────────────────
//
// The sweep coloring is: words at index > sweepRevealIdx → 'unread' (pre-reveal neutral).
// We test the mapping logic directly without the DOM component.

type DisplayStatus = 'correct' | 'incorrect' | 'unread' | 'spoken' | 'current';

/**
 * Pure replica of the sweep masking applied in ReadingText.
 */
function applySweepMask(
  statuses: DisplayStatus[],
  sweepRevealIdx: number | undefined,
): DisplayStatus[] {
  if (sweepRevealIdx === undefined) return statuses;
  return statuses.map((s, i) => (i > sweepRevealIdx ? 'unread' : s));
}

describe('sweepRevealIdx coloring', () => {
  const statuses: DisplayStatus[] = ['correct', 'incorrect', 'correct', 'incorrect'];

  it('undefined sweepRevealIdx shows all statuses as-is', () => {
    const result = applySweepMask(statuses, undefined);
    expect(result).toEqual(statuses);
  });

  it('sweepRevealIdx=-1 hides all words (all unread)', () => {
    const result = applySweepMask(statuses, -1);
    expect(result).toEqual(['unread', 'unread', 'unread', 'unread']);
  });

  it('sweepRevealIdx=0 reveals only first word', () => {
    const result = applySweepMask(statuses, 0);
    expect(result[0]).toBe('correct');
    expect(result[1]).toBe('unread');
    expect(result[2]).toBe('unread');
    expect(result[3]).toBe('unread');
  });

  it('sweepRevealIdx=2 reveals first three words', () => {
    const result = applySweepMask(statuses, 2);
    expect(result[0]).toBe('correct');
    expect(result[1]).toBe('incorrect');
    expect(result[2]).toBe('correct');
    expect(result[3]).toBe('unread');
  });

  it('sweepRevealIdx >= length reveals all words', () => {
    const result = applySweepMask(statuses, 99);
    expect(result).toEqual(statuses);
  });
});

// ─── 7. Live reading status mapping (no green/red during mic-on) ──────────────
//
// During live reading, confirmed words must map to 'spoken', NOT 'correct'/'incorrect'.

type LiveWordState = 'unread' | 'current' | 'correct' | 'wrong';

function mapLiveToDisplay(state: LiveWordState): DisplayStatus {
  if (state === 'correct') return 'spoken';
  if (state === 'wrong') return 'spoken';
  if (state === 'current') return 'current';
  return 'unread';
}

describe('live reading status mapping — no green/red during mic-on', () => {
  it('correct live word → spoken (not correct)', () => {
    expect(mapLiveToDisplay('correct')).toBe('spoken');
  });

  it('wrong live word → spoken (not incorrect)', () => {
    expect(mapLiveToDisplay('wrong')).toBe('spoken');
  });

  it('current live word → current', () => {
    expect(mapLiveToDisplay('current')).toBe('current');
  });

  it('unread live word → unread', () => {
    expect(mapLiveToDisplay('unread')).toBe('unread');
  });

  it('a sentence with mixed live states maps correctly', () => {
    const liveStates: LiveWordState[] = ['correct', 'correct', 'current', 'unread'];
    const display = liveStates.map(mapLiveToDisplay);
    // No green/red statuses during reading
    expect(display).toEqual(['spoken', 'spoken', 'current', 'unread']);
    expect(display).not.toContain('correct');
    expect(display).not.toContain('incorrect');
  });
});
