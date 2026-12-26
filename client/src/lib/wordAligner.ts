/**
 * wordAligner.ts — Phase 12: Astrotales word-level alignment.
 *
 * Aligns the words the child spoke (from STT transcript) against the words
 * in the sentence. We tolerate one missing or extra word using a simple
 * DP sequence-alignment pass so a skipped word does not mark everything wrong.
 *
 * Then each aligned pair is scored with checkMatch() from matchingUtils.
 */

import { checkMatch, normalise, toGraphemes } from './matchingUtils';
import type { MatchResult } from './matchingUtils';

// ─── Types ───────────────────────────────────────────────────────────────────

export type WordState = 'correct' | 'wrong' | 'skipped';

export interface AlignedWord {
  /** Canonical word from the story sentence */
  target: string;
  /** Word the child said (null if skipped / not matched) */
  spoken: string | null;
  state: WordState;
  matchResult: MatchResult;
}

// ─── Tokenise a transcript ────────────────────────────────────────────────────

/**
 * Split a raw transcript into word tokens, handling English and Hindi.
 * Strips sentence-ending punctuation from each token.
 */
export function tokenise(text: string, lang: 'en' | 'hi'): string[] {
  // Use word-granularity Intl.Segmenter when available (handles Hindi word boundaries)
  if (lang === 'hi' && typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new (Intl as any).Segmenter('hi', { granularity: 'word' });
    return [...seg.segment(text)]
      .filter((s: any) => s.isWordLike)
      .map((s: any) => normalise(s.segment as string))
      .filter(Boolean);
  }
  // English: split on whitespace/punctuation
  return text
    .split(/[\s\u200C\u200D\u0964\u0965।!?,;:.]+/)
    .map(normalise)
    .filter(Boolean);
}

// ─── DP sequence alignment ────────────────────────────────────────────────────

/**
 * Align spokenWords to targetWords using a DP approach.
 * Allows at most `gap` insertions or deletions in the alignment.
 * Returns a mapping: targetIndex → spokenIndex | null
 */
function alignSequences(
  targetWords: string[],
  spokenWords: string[],
  acceptedLists: string[][],
): (number | null)[] {
  const T = targetWords.length;
  const S = spokenWords.length;

  // Score matrix: cost of aligning target[0..i-1] with spoken[0..j-1]
  // cost = 0 for match, 1 for substitution, 1 for gap
  const INF = 9999;
  const dp: number[][] = Array.from({ length: T + 1 }, () => new Array(S + 1).fill(INF));
  dp[0][0] = 0;
  for (let j = 1; j <= S; j++) dp[0][j] = j; // insertions (extra spoken words)
  for (let i = 1; i <= T; i++) dp[i][0] = i; // deletions (missed target words)

  for (let i = 1; i <= T; i++) {
    for (let j = 1; j <= S; j++) {
      const tw = normalise(targetWords[i - 1]);
      const sw = normalise(spokenWords[j - 1]);
      const charLen = toGraphemes(tw).length;
      const isMatch = checkMatch([sw], acceptedLists[i - 1] ?? [tw], charLen >= 5 ? 5 : 1).matched;
      const substitutionCost = isMatch ? 0 : 1;

      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + substitutionCost, // match / sub
        dp[i - 1][j] + 1,                    // deletion (target skipped)
        dp[i][j - 1] + 1,                    // insertion (extra spoken word)
      );
    }
  }

  // Traceback
  const assignment: (number | null)[] = new Array(T).fill(null);
  let i = T;
  let j = S;
  while (i > 0 && j > 0) {
    const tw = normalise(targetWords[i - 1]);
    const sw = normalise(spokenWords[j - 1]);
    const charLen = toGraphemes(tw).length;
    const isMatch = checkMatch([sw], acceptedLists[i - 1] ?? [tw], charLen >= 5 ? 5 : 1).matched;
    const substitutionCost = isMatch ? 0 : 1;

    if (dp[i][j] === dp[i - 1][j - 1] + substitutionCost) {
      assignment[i - 1] = j - 1; // match or substitution
      i--; j--;
    } else if (dp[i][j] === dp[i - 1][j] + 1) {
      assignment[i - 1] = null; // target word skipped
      i--;
    } else {
      j--; // extra spoken word consumed
    }
  }
  // Remaining target words were skipped
  while (i > 0) {
    assignment[i - 1] = null;
    i--;
  }
  return assignment;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Align and score a sentence.
 *
 * @param targetWords  Canonical words from the sentence (lowercase).
 * @param acceptedLists  Per-word accepted[] arrays from content JSON.
 * @param alternatives  Up to 5 STT transcript strings (all alternatives).
 * @param lang  'en' | 'hi'
 */
export function alignAndScore(
  targetWords: string[],
  acceptedLists: string[][],
  alternatives: string[],
  lang: 'en' | 'hi',
): AlignedWord[] {
  // Use the best alternative (first one — highest confidence) for alignment,
  // but pass all alternatives to checkMatch for each word.
  const bestTranscript = alternatives[0] ?? '';
  const spokenTokens = tokenise(bestTranscript, lang);

  const assignment = alignSequences(targetWords, spokenTokens, acceptedLists);

  return targetWords.map((target, i) => {
    const spokenIdx = assignment[i];
    const charLen = toGraphemes(normalise(target)).length;
    const threshold = charLen >= 5 ? 5 : 1;

    if (spokenIdx === null) {
      // Word was skipped
      return {
        target,
        spoken: null,
        state: 'skipped' as WordState,
        matchResult: { matched: false, method: 'none' },
      };
    }

    const spokenWord = spokenTokens[spokenIdx];
    // Build per-word alternative list: take the spoken word from each alternative at this position
    // (simple approach: tokenise all alternatives and pick index i if available)
    const wordAlts = alternatives
      .map((alt) => {
        const toks = tokenise(alt, lang);
        return toks[spokenIdx] ?? spokenWord;
      })
      .filter(Boolean);

    const result = checkMatch(wordAlts, acceptedLists[i] ?? [target], threshold);
    return {
      target,
      spoken: spokenWord,
      state: result.matched ? ('correct' as WordState) : ('wrong' as WordState),
      matchResult: result,
    };
  });
}
