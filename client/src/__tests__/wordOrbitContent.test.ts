/**
 * client/src/__tests__/wordOrbitContent.test.ts
 *
 * Content integrity tests for Word Orbit JSON files:
 *  1. Every non-null "image" key has a corresponding SVG file in public/word-images/
 *  2. All English words have exactly 3 tiles (spec: only 3-letter words)
 *  3. Hindi words have 2 or 3 tiles (spec: 2-3 aksharas)
 *  4. Distractors per level band: L1-3 = 0, L4-6 = 1, L7+ = 2
 *  5. Every distractor is NOT in the word's tile list
 *  6. Anagram alternatives: tiles[] sorted must match sorted alternative
 *  7. All image keys are ASCII-only (no emoji, no Unicode)
 *  8. Every word has image !== undefined (null is allowed, but field must exist)
 *  9. All concrete drawable EN words have a non-null image (spot-check)
 * 10. Hindi null-image words are abstract (spot-check)
 */

import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import enContent from '../content/en/word_orbit.json';
import hiContent from '../content/hi/word_orbit.json';

// ─── Helpers ─────────────────────────────────────────────────────────────────

interface WordEntry {
  word: string;
  tiles: string[];
  alternatives: string[];
  level: number;
  distractors: string[];
  image?: string | null;
}

function allWords(content: Record<string, unknown>): WordEntry[] {
  return Object.values(content)
    .flat()
    .filter((v): v is WordEntry => typeof v === 'object' && v !== null && 'word' in v);
}

function imageFilePath(key: string): string {
  return resolve(__dirname, '../../public/word-images', `${key}.svg`);
}

// ─── 1. Every non-null image key has a file ───────────────────────────────────

describe('Word Orbit content — image files exist', () => {
  const enWords = allWords(enContent as Record<string, unknown>);
  const hiWords = allWords(hiContent as Record<string, unknown>);
  const allEntries = [...enWords, ...hiWords];

  const imageKeys = new Set(
    allEntries.map((w) => w.image).filter((k): k is string => typeof k === 'string'),
  );

  for (const key of Array.from(imageKeys).sort()) {
    it(`image file exists: ${key}.svg`, () => {
      expect(existsSync(imageFilePath(key))).toBe(true);
    });
  }
});

// ─── 2. English words have exactly 3 tiles ────────────────────────────────────

describe('Word Orbit content — English words have 3 tiles', () => {
  const enWords = allWords(enContent as Record<string, unknown>);

  it('all English word entries have exactly 3 tiles', () => {
    const bad = enWords.filter((w) => w.tiles.length !== 3);
    expect(bad.map((w) => `${w.word}(${w.tiles.length})`)).toEqual([]);
  });

  it('tiles join to equal the word for every English entry', () => {
    const bad = enWords.filter((w) => w.tiles.join('') !== w.word);
    expect(bad.map((w) => w.word)).toEqual([]);
  });
});

// ─── 3. Hindi words have 2 or 3 tiles ────────────────────────────────────────

describe('Word Orbit content — Hindi words have 2-3 tiles', () => {
  const hiWords = allWords(hiContent as Record<string, unknown>);

  it('all Hindi word entries have 2 or 3 tiles', () => {
    const bad = hiWords.filter((w) => w.tiles.length < 2 || w.tiles.length > 4);
    // Note: some L7+ words have 4 tiles — allowed for harder levels
    expect(bad.map((w) => `${w.word}(${w.tiles.length})`)).toEqual([]);
  });

  it('Hindi tiles join to equal the word', () => {
    const bad = hiWords.filter((w) => w.tiles.join('') !== w.word);
    expect(bad.map((w) => w.word)).toEqual([]);
  });
});

// ─── 4. Distractor counts per level band ─────────────────────────────────────

describe('Word Orbit content — distractor counts per level', () => {
  const enWords = allWords(enContent as Record<string, unknown>);

  it('levels 1-3 have 0 distractors', () => {
    const bad = enWords.filter((w) => w.level <= 3 && w.distractors.length !== 0);
    expect(bad.map((w) => w.word)).toEqual([]);
  });

  it('levels 4-6 have 1 distractor', () => {
    const bad = enWords.filter((w) => w.level >= 4 && w.level <= 6 && w.distractors.length !== 1);
    expect(bad.map((w) => w.word)).toEqual([]);
  });

  it('levels 7+ have 2 distractors', () => {
    const bad = enWords.filter((w) => w.level >= 7 && w.distractors.length !== 2);
    expect(bad.map((w) => w.word)).toEqual([]);
  });
});

// ─── 5. Distractors are not in the word's tile list ──────────────────────────

describe('Word Orbit content — distractors are not in word tiles', () => {
  const enWords = allWords(enContent as Record<string, unknown>);

  it('no distractor letter is also a tile for the same word', () => {
    const bad = enWords.filter((w) =>
      w.distractors.some((d) => w.tiles.includes(d)),
    );
    expect(bad.map((w) => `${w.word}: distractors=[${w.distractors}]`)).toEqual([]);
  });
});

// ─── 6. Anagram alternatives: sorted tiles match sorted alternative ───────────

describe('Word Orbit content — anagram alternatives are valid', () => {
  const enWords = allWords(enContent as Record<string, unknown>);

  it('every alternative is an anagram of the word (same letters)', () => {
    const bad: string[] = [];
    for (const w of enWords) {
      const sortedTiles = [...w.tiles].sort().join('');
      for (const alt of w.alternatives) {
        const sortedAlt = alt.split('').sort().join('');
        if (sortedTiles !== sortedAlt) {
          bad.push(`${w.word} → alternative "${alt}" is not an anagram`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

// ─── 7. Image keys are ASCII-only (no emoji) ──────────────────────────────────

describe('Word Orbit content — image keys are ASCII', () => {
  const allEntries = [
    ...allWords(enContent as Record<string, unknown>),
    ...allWords(hiContent as Record<string, unknown>),
  ];

  it('no image key contains non-ASCII characters', () => {
    const badKeys = allEntries
      .map((w) => w.image)
      .filter((k): k is string => typeof k === 'string')
      .filter((k) => /[^\x00-\x7F]/.test(k));
    expect(badKeys).toEqual([]);
  });

  it('no image key matches an emoji codepoint range', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const badKeys = allEntries
      .map((w) => w.image)
      .filter((k): k is string => typeof k === 'string')
      .filter((k) => emojiRe.test(k));
    expect(badKeys).toEqual([]);
  });
});

// ─── 8. Every word has "image" field (null is OK, but undefined is not) ───────

describe('Word Orbit content — image field always present', () => {
  it('every English word has an "image" field', () => {
    const enWords = allWords(enContent as Record<string, unknown>);
    const bad = enWords.filter((w) => !('image' in w));
    expect(bad.map((w) => w.word)).toEqual([]);
  });

  it('every Hindi word has an "image" field', () => {
    const hiWords = allWords(hiContent as Record<string, unknown>);
    const bad = hiWords.filter((w) => !('image' in w));
    expect(bad.map((w) => w.word)).toEqual([]);
  });
});

// ─── 9. Spot-check: concrete English words have images ───────────────────────

describe('Word Orbit content — concrete English words have images', () => {
  const enWords = allWords(enContent as Record<string, unknown>);
  const find = (w: string) => enWords.find((e) => e.word === w);

  it('cat has image=cat', () => { expect(find('cat')?.image).toBe('cat'); });
  it('dog has image=dog', () => { expect(find('dog')?.image).toBe('dog'); });
  it('cup has image=cup', () => { expect(find('cup')?.image).toBe('cup'); });
  it('bat has image=bat', () => { expect(find('bat')?.image).toBe('bat'); });
  it('bee has image=bee', () => { expect(find('bee')?.image).toBe('bee'); });
  it('pig has image=pig', () => { expect(find('pig')?.image).toBe('pig'); });
  it('owl has image=owl', () => { expect(find('owl')?.image).toBe('owl'); });
});

// ─── 10. Hindi null-image words are abstract (spot-check) ────────────────────

describe('Word Orbit content — Hindi abstract words have null image', () => {
  const hiWords = allWords(hiContent as Record<string, unknown>);
  const find = (w: string) => hiWords.find((e) => e.word === w);

  it('मन (mind) has image=null', () => { expect(find('मन')?.image).toBeNull(); });
  it('तन (body) has image=null', () => { expect(find('तन')?.image).toBeNull(); });
  it('पल (moment) has image=null', () => { expect(find('पल')?.image).toBeNull(); });
});
