/**
 * wordAlignment.test.ts — Unit tests for lib/wordAlignment.ts
 *
 * Tests cover:
 *  - Standard word-by-word advance
 *  - Slow speech (multi-final results, progressive confirm)
 *  - Fast speech (single final covers multiple words)
 *  - Interim: no lock, only marker advance
 *  - Repeated words (by position)
 *  - Skipped word (mark incorrect, continue)
 *  - Inserted word (extra spoken word ignored)
 *  - Contractions and punctuation normalisation
 *  - Alt-only match (3rd alternative matches, not best)
 *  - Transcript reset detection (processedTokenCount)
 *  - Silence (no tokens = no movement)
 *  - Hindi via Intl.Segmenter
 *  - finalizeState: locks all remaining unread/current as incorrect
 *  - createInitialState: first word = current, rest = unread
 */

import { describe, it, expect } from 'vitest';
import {
  normalizeWord,
  expandAlternatives,
  tokenize,
  wordMatches,
  createInitialState,
  alignTranscript,
  finalizeState,
  type AlignmentState,
} from '../lib/wordAlignment';

// ─── normalizeWord ─────────────────────────────────────────────────────────────

describe('normalizeWord', () => {
  it('lowercases', () => {
    expect(normalizeWord('Hello')).toBe('hello');
  });

  it('strips ASCII punctuation (including apostrophes via normalise)', () => {
    // normalise() from matchingUtils strips ALL ASCII punctuation including ' '
    // So "don't!" → "dont" (apostrophe and ! both stripped)
    expect(normalizeWord("don't!")).toBe("dont");
    expect(normalizeWord('word.')).toBe('word');
  });

  it('converts curly apostrophes to straight before normalisation', () => {
    // After normaliseWord: curly apostrophe becomes straight, then normalise()
    // from matchingUtils strips ASCII punctuation including apostrophes.
    // So the result is the word without apostrophe.
    expect(normalizeWord('can\u2019t')).toBe("cant");
    // \u2019s becomes 's, then ' is stripped → 's'
    expect(normalizeWord('\u2019s')).toBe("s");
  });

  it('NFC normalises', () => {
    // composed vs decomposed ñ
    const composed = '\u00F1';
    const decomposed = 'n\u0303';
    expect(normalizeWord(decomposed)).toBe(composed);
  });
});

// ─── expandAlternatives ────────────────────────────────────────────────────────

describe('expandAlternatives', () => {
  it('includes the original word', () => {
    expect(expandAlternatives('cat')).toContain('cat');
  });

  it("expands can't → cannot, can not", () => {
    const result = expandAlternatives("can't");
    expect(result).toContain('cannot');
    expect(result).toContain('can not');
  });

  it("reverse-maps 'cannot' → \"can't\"", () => {
    const result = expandAlternatives('cannot');
    expect(result).toContain("can't");
  });

  it("doesn't expand an unknown word", () => {
    expect(expandAlternatives('apple')).toEqual(['apple']);
  });
});

// ─── tokenize ─────────────────────────────────────────────────────────────────

describe('tokenize', () => {
  it('splits English on whitespace', () => {
    expect(tokenize('the cat sat', 'en')).toEqual(['the', 'cat', 'sat']);
  });

  it('strips punctuation from tokens', () => {
    expect(tokenize('Hello, world!', 'en')).toEqual(['hello', 'world']);
  });

  it('handles multiple spaces', () => {
    expect(tokenize('a  b   c', 'en')).toEqual(['a', 'b', 'c']);
  });

  it('returns empty array for blank input', () => {
    expect(tokenize('', 'en')).toEqual([]);
    expect(tokenize('   ', 'en')).toEqual([]);
  });
});

// ─── wordMatches ──────────────────────────────────────────────────────────────

describe('wordMatches', () => {
  it('matches exact spoken word', () => {
    expect(wordMatches(['cat'], 'cat', ['cat'], 'en')).toBe(true);
  });

  it('matches accepted variant', () => {
    expect(wordMatches(['kitty'], 'cat', ['cat', 'kitty'], 'en')).toBe(true);
  });

  it('fuzzy match ≤1 levenshtein for 5+ grapheme word', () => {
    // 'water' (5 chars) → 'wter' (missing 'a') = levenshtein distance 1
    expect(wordMatches(['wter'], 'water', ['water'], 'en')).toBe(true);
  });

  it('no fuzzy match for short word', () => {
    // 'cat' (3 chars) — levenshtein NOT applied
    expect(wordMatches(['caz'], 'cat', ['cat'], 'en')).toBe(false);
  });

  it('matches via contraction expansion (normalised inputs)', () => {
    // wordMatches receives already-normalised inputs.
    // "can't" normalised = "cant", "cannot" normalised = "cannot"
    // CONTRACTION_MAP: normalise("can't") = "cant" → expanded forms ["cannot","can not"]
    // So accepted=["cant"] triggers adding "cannot" to allAccepted → match!
    expect(wordMatches(["cannot"], "cant", ["cant"], 'en')).toBe(true);
  });

  it('rejects non-matching word', () => {
    expect(wordMatches(['dog'], 'cat', ['cat'], 'en')).toBe(false);
  });

  it('checks all alternatives before failing', () => {
    // First 2 alts wrong, 3rd matches
    expect(wordMatches(['dawg', 'doug', 'dog'], 'dog', ['dog'], 'en')).toBe(true);
  });
});

// ─── createInitialState ────────────────────────────────────────────────────────

describe('createInitialState', () => {
  it('sets first word to current', () => {
    const state = createInitialState(3);
    expect(state.statuses[0]).toBe('current');
    expect(state.statuses[1]).toBe('unread');
    expect(state.statuses[2]).toBe('unread');
  });

  it('sets pendingIndex to 0', () => {
    expect(createInitialState(3).pendingIndex).toBe(0);
  });

  it('sets confirmedIndex to -1', () => {
    expect(createInitialState(3).confirmedIndex).toBe(-1);
  });

  it('handles empty sentence', () => {
    const state = createInitialState(0);
    expect(state.statuses).toEqual([]);
    expect(state.pendingIndex).toBe(-1);
  });

  it('sets processedTokenCount to 0', () => {
    expect(createInitialState(3).processedTokenCount).toBe(0);
  });
});

// ─── alignTranscript — helpers ────────────────────────────────────────────────

const EN = 'en' as const;
const HI = 'hi' as const;

function mkState(wordCount: number, overrides?: Partial<AlignmentState>): AlignmentState {
  return { ...createInitialState(wordCount), ...overrides };
}

function run(
  words: string[],
  accepted: string[][],
  state: AlignmentState,
  transcript: string,
  isFinal = true,
  lang: 'en' | 'hi' = 'en',
) {
  return alignTranscript(words, accepted, state, {
    alternatives: [transcript],
    isFinal,
    lang,
  });
}

// ─── alignTranscript — standard order ─────────────────────────────────────────

describe('alignTranscript: standard order', () => {
  const words = ['the', 'cat', 'sat'];
  const accepted = [['the'], ['cat'], ['sat']];

  it('confirms all words on single final result', () => {
    const state = createInitialState(3);
    const { state: next } = run(words, accepted, state, 'the cat sat');
    expect(next.statuses).toEqual(['correct', 'correct', 'correct']);
    expect(next.confirmedIndex).toBe(2);
  });

  it('advances marker on interim without locking', () => {
    const state = createInitialState(3);
    const { state: next } = run(words, accepted, state, 'the cat', false);
    // Interim: no word should be locked as correct
    expect(next.statuses[0]).not.toBe('correct');
    expect(next.statuses[1]).not.toBe('correct');
  });

  it('is a pure function — does not mutate input state', () => {
    const state = createInitialState(3);
    const originalStatuses = [...state.statuses];
    run(words, accepted, state, 'the cat sat');
    expect(state.statuses).toEqual(originalStatuses);
  });
});

// ─── alignTranscript — slow speech (progressive final results) ────────────────

describe('alignTranscript: slow speech', () => {
  const words = ['the', 'big', 'cat', 'sat'];
  const accepted = words.map((w) => [w]);

  it('progressively locks words across multiple final results', () => {
    let state = createInitialState(4);
    // First final result: Chrome sends cumulative transcript so far = "the big"
    ({ state } = run(words, accepted, state, 'the big'));
    expect(state.statuses[0]).toBe('correct');
    expect(state.statuses[1]).toBe('correct');
    // processedTokenCount should be 2 now
    expect(state.processedTokenCount).toBe(2);
    // Second final result: Chrome sends cumulative transcript = "the big cat sat"
    // Our code slices off first 2 tokens (already processed), leaving "cat sat"
    ({ state } = run(words, accepted, state, 'the big cat sat'));
    expect(state.statuses[2]).toBe('correct');
    expect(state.statuses[3]).toBe('correct');
  });

  it('never reverts a previously confirmed correct word', () => {
    let state = createInitialState(4);
    ({ state } = run(words, accepted, state, 'the big'));
    const lockedStatuses = state.statuses.slice(0, 2);
    // Even if we pass garbage in the second result
    ({ state } = run(words, accepted, state, 'zzz qqq'));
    expect(state.statuses[0]).toBe('correct');
    expect(state.statuses[1]).toBe('correct');
    void lockedStatuses; // suppress lint
  });
});

// ─── alignTranscript — fast speech ────────────────────────────────────────────

describe('alignTranscript: fast speech', () => {
  it('handles single final covering whole sentence', () => {
    const words = ['she', 'sells', 'seashells'];
    const accepted = words.map((w) => [w]);
    const state = createInitialState(3);
    const { state: next } = run(words, accepted, state, 'she sells seashells');
    expect(next.statuses.every((s) => s === 'correct')).toBe(true);
  });
});

// ─── alignTranscript — interim no-flicker ─────────────────────────────────────

describe('alignTranscript: interim no-flicker', () => {
  it('does not change confirmed words on interim', () => {
    const words = ['one', 'two', 'three'];
    const accepted = words.map((w) => [w]);
    let state = createInitialState(3);
    // Lock first word via final
    ({ state } = run(words, accepted, state, 'one'));
    expect(state.statuses[0]).toBe('correct');
    // Interim result with different transcript — first word should stay correct
    ({ state } = run(words, accepted, state, 'one two', false));
    expect(state.statuses[0]).toBe('correct');
  });
});

// ─── alignTranscript — repeated words ────────────────────────────────────────

describe('alignTranscript: repeated words', () => {
  it('handles repeated word by position', () => {
    const words = ['go', 'go', 'go'];
    const accepted = words.map((w) => [w]);
    const state = createInitialState(3);
    const { state: next } = run(words, accepted, state, 'go go go');
    expect(next.statuses.every((s) => s === 'correct')).toBe(true);
  });
});

// ─── alignTranscript — skipped word ──────────────────────────────────────────

describe('alignTranscript: skipped word', () => {
  it('marks skipped word incorrect and continues', () => {
    const words = ['the', 'quick', 'fox'];
    const accepted = words.map((w) => [w]);
    const state = createInitialState(3);
    // Child says "the fox" — skips "quick"
    const { state: next } = run(words, accepted, state, 'the fox');
    // 'the' should be correct, 'fox' correct after skip, 'quick' incorrect
    expect(next.statuses[0]).toBe('correct'); // the
    expect(next.statuses[1]).toBe('incorrect'); // quick — skipped
    expect(next.statuses[2]).toBe('correct'); // fox
  });
});

// ─── alignTranscript — inserted word (extra spoken word) ─────────────────────

describe('alignTranscript: inserted spoken word', () => {
  it('absorbs extra spoken word without confusion', () => {
    const words = ['cat', 'sat'];
    const accepted = words.map((w) => [w]);
    const state = createInitialState(2);
    // Child adds "the" before "cat"
    const { state: next } = run(words, accepted, state, 'the cat sat');
    // Both target words should still be confirmed correct
    expect(next.statuses[0]).toBe('correct');
    expect(next.statuses[1]).toBe('correct');
  });
});

// ─── alignTranscript — contractions / punctuation ────────────────────────────

describe('alignTranscript: contractions and punctuation', () => {
  it("matches target \"can't\" when spoken as \"cannot\" (accepted list includes cannot)", () => {
    // In real content JSON, accepted[] includes normalised forms.
    // "can't" normalised → "cant"; "cannot" stays "cannot"
    const words = ["can't", 'do', 'it'];
    // accepted[] as they come from content JSON (raw)
    const accepted = [["can't", 'cannot', 'can not'], ['do'], ['it']];
    const state = createInitialState(3);
    const { state: next } = run(words, accepted, state, 'cannot do it');
    // "cannot" is in accepted list → correct match
    expect(next.statuses[0]).toBe('correct');
    expect(next.statuses[1]).toBe('correct');
    expect(next.statuses[2]).toBe('correct');
  });

  it('strips trailing period from spoken token', () => {
    const words = ['hello', 'world'];
    const accepted = words.map((w) => [w]);
    const state = createInitialState(2);
    const { state: next } = run(words, accepted, state, 'hello world.');
    expect(next.statuses[0]).toBe('correct');
    expect(next.statuses[1]).toBe('correct');
  });
});

// ─── alignTranscript — alt-only match ────────────────────────────────────────

describe('alignTranscript: alt-only match (3rd alternative)', () => {
  it('uses 3rd alternative when best does not match', () => {
    const words = ['dog'];
    const accepted = [['dog']];
    const state = createInitialState(1);
    // Alternatives: first two wrong, third correct
    const { state: next } = alignTranscript(words, accepted, state, {
      alternatives: ['dawg', 'dogg', 'dog'],
      isFinal: true,
      lang: 'en',
    });
    expect(next.statuses[0]).toBe('correct');
  });
});

// ─── alignTranscript — transcript reset ──────────────────────────────────────

describe('alignTranscript: transcript reset (processedTokenCount)', () => {
  it('skips already-consumed tokens when processedTokenCount > 0', () => {
    const words = ['one', 'two', 'three'];
    const accepted = words.map((w) => [w]);
    // Simulate: first final result already processed "one two" (2 tokens)
    const state: AlignmentState = {
      ...createInitialState(3),
      confirmedIndex: 1,
      pendingIndex: 2,
      statuses: ['correct', 'correct', 'current'],
      processedTokenCount: 2,
    };
    // Chrome sends cumulative transcript "one two three".
    // We slice off the first 2 (processedTokenCount=2), leaving "three".
    const { state: next } = run(words, accepted, state, 'one two three');
    expect(next.statuses[2]).toBe('correct');
  });
});

// ─── alignTranscript — silence (empty transcript) ────────────────────────────

describe('alignTranscript: silence', () => {
  it('returns unchanged state when no tokens spoken', () => {
    const words = ['hello', 'world'];
    const accepted = words.map((w) => [w]);
    const state = createInitialState(2);
    const { state: next, advanced } = run(words, accepted, state, '');
    expect(advanced).toBe(false);
    expect(next.confirmedIndex).toBe(-1);
    expect(next.statuses).toEqual(state.statuses);
  });
});

// ─── alignTranscript — Hindi (Intl.Segmenter or fallback) ────────────────────

describe('alignTranscript: Hindi', () => {
  it('processes Hindi words correctly (exact match)', () => {
    const words = ['मेरा', 'नाम'];
    const accepted = [['मेरा'], ['नाम']];
    const state = createInitialState(2);
    const { state: next } = alignTranscript(words, accepted, state, {
      alternatives: ['मेरा नाम'],
      isFinal: true,
      lang: 'hi',
    });
    expect(next.statuses[0]).toBe('correct');
    expect(next.statuses[1]).toBe('correct');
  });
});

// ─── finalizeState ────────────────────────────────────────────────────────────

describe('finalizeState', () => {
  it('locks unread words as incorrect', () => {
    const state = createInitialState(3);
    const finalized = finalizeState(state);
    // All were unread/current — should all become incorrect
    expect(finalized.statuses.every((s) => s === 'incorrect')).toBe(true);
  });

  it('preserves already-locked correct words', () => {
    const state: AlignmentState = {
      confirmedIndex: 1,
      pendingIndex: 2,
      statuses: ['correct', 'correct', 'current'],
      processedTokenCount: 2,
    };
    const finalized = finalizeState(state);
    expect(finalized.statuses[0]).toBe('correct');
    expect(finalized.statuses[1]).toBe('correct');
    expect(finalized.statuses[2]).toBe('incorrect');
  });

  it('sets pendingIndex to -1', () => {
    const finalized = finalizeState(createInitialState(3));
    expect(finalized.pendingIndex).toBe(-1);
  });

  it('does not mutate input state', () => {
    const state = createInitialState(3);
    const orig = [...state.statuses];
    finalizeState(state);
    expect(state.statuses).toEqual(orig);
  });
});
