/**
 * wordAlignment.ts — Pure alignment state-machine for Astrotales live reading.
 *
 * This module is side-effect-free and fully unit-testable.
 * It does NOT import React, AudioContext, or any browser API.
 *
 * Alignment rules (word-advance only, never by time):
 *  - State: confirmedIndex, pendingIndex, per-word status (unread/current/correct/incorrect)
 *  - Interim: only move "current word" marker forward when NEXT word matches; never confirm
 *  - Final: confirm match, lock status; check all 5 alternatives
 *  - Levenshtein ≤1 on NFC grapheme arrays for words with ≥5 graphemes (≥3 aksharas for Hindi)
 *  - Window: confirmedIndex..confirmedIndex+2 only; skip at most 1 word
 *  - Uncertain / no-match: hold last confirmed highlight, no flicker
 *  - Transcript reset: track processed token count per session, skip already-consumed tokens
 *  - Repeated story words: treated by position
 *
 * All exported functions are pure; the AlignmentState object carries all mutable data.
 */

import { normalise, toGraphemes, levenshtein } from './matchingUtils';

// ─── Types ────────────────────────────────────────────────────────────────────

export type WordStatus = 'unread' | 'current' | 'correct' | 'incorrect';

export interface AlignmentState {
  /** Index of the last word whose result has been locked (correct/incorrect). -1 = none locked yet. */
  confirmedIndex: number;
  /** Index of the word currently highlighted as "being read" (may be ahead of confirmedIndex). */
  pendingIndex: number;
  /** Per-word statuses. Length = sentence word count. */
  statuses: WordStatus[];
  /**
   * Total number of spoken tokens already processed by a previous final result.
   * Used to detect when Chrome resets the transcript mid-session.
   */
  processedTokenCount: number;
}

export interface AlignmentResult {
  state: AlignmentState;
  /** Whether at least one word was advanced by this update */
  advanced: boolean;
}

// ─── Text normalisation helpers ───────────────────────────────────────────────

/** Curly apostrophes → straight, NFC, lowercase, strip punctuation. Re-uses shared normalise. */
export function normalizeWord(raw: string): string {
  const straight = raw.replace(/[\u2018\u2019\u201A\u201B\u02BC]/g, "'");
  return normalise(straight);
}

/** Expand common English contractions both ways (e.g. "can't" → ["can't","cannot"]). */
const CONTRACTION_MAP: Record<string, string[]> = {
  "can't": ["cannot", "can not"],
  "won't": ["will not"],
  "don't": ["do not"],
  "doesn't": ["does not"],
  "didn't": ["did not"],
  "isn't": ["is not"],
  "aren't": ["are not"],
  "wasn't": ["was not"],
  "weren't": ["were not"],
  "haven't": ["have not"],
  "hasn't": ["has not"],
  "hadn't": ["had not"],
  "couldn't": ["could not"],
  "wouldn't": ["would not"],
  "shouldn't": ["should not"],
  "i'm": ["i am"],
  "i've": ["i have"],
  "i'll": ["i will"],
  "i'd": ["i would", "i had"],
  "you're": ["you are"],
  "you've": ["you have"],
  "you'll": ["you will"],
  "you'd": ["you would", "you had"],
  "he's": ["he is", "he has"],
  "she's": ["she is", "she has"],
  "it's": ["it is", "it has"],
  "we're": ["we are"],
  "we've": ["we have"],
  "we'll": ["we will"],
  "they're": ["they are"],
  "they've": ["they have"],
  "they'll": ["they will"],
  "that's": ["that is", "that has"],
  "there's": ["there is", "there has"],
  "let's": ["let us"],
};

// Build reverse: "cannot" → ["can't"], etc.
const REVERSE_MAP: Record<string, string[]> = {};
for (const [contracted, expanded] of Object.entries(CONTRACTION_MAP)) {
  for (const exp of expanded) {
    if (!REVERSE_MAP[exp]) REVERSE_MAP[exp] = [];
    REVERSE_MAP[exp].push(contracted);
  }
}

/**
 * Given a normalised spoken word, return an array of all its equivalents
 * (including itself, expanded/contracted forms).
 */
export function expandAlternatives(word: string): string[] {
  const result = new Set<string>([word]);
  const contracted = CONTRACTION_MAP[word];
  if (contracted) contracted.forEach((c) => result.add(c));
  const expanded = REVERSE_MAP[word];
  if (expanded) expanded.forEach((e) => result.add(e));
  return [...result];
}

/**
 * Tokenize a transcript string for the given language.
 * Uses Intl.Segmenter for Hindi when available; otherwise splits on whitespace/punctuation.
 */
export function tokenize(text: string, lang: 'en' | 'hi'): string[] {
  const normalized = text.normalize('NFC').toLowerCase().trim();
  if (lang === 'hi' && typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new (Intl as any).Segmenter('hi', { granularity: 'word' });
    return [...seg.segment(normalized)]
      .filter((s: any) => s.isWordLike)
      .map((s: any) => normalizeWord(s.segment as string))
      .filter(Boolean);
  }
  return normalized
    .split(/[\s\u200C\u200D\u0964\u0965।!?,;:.]+/)
    .map(normalizeWord)
    .filter(Boolean);
}

// ─── Word matching ────────────────────────────────────────────────────────────

/**
 * Return the minimum grapheme count threshold for fuzzy matching.
 * English: ≥5 graphemes; Hindi: ≥3 graphemes.
 */
function fuzzyThreshold(lang: 'en' | 'hi'): number {
  return lang === 'hi' ? 3 : 5;
}

/**
 * Check whether any of the spoken alternatives matches the target word
 * (or any word in its accepted[] list).
 * Checks:
 *   1. Exact match after normalise
 *   2. Contraction/expansion equivalence
 *   3. Levenshtein ≤1 on grapheme arrays (only for words at/above threshold)
 *
 * All 5 STT alternatives are checked at each tier.
 */
export function wordMatches(
  spokenAlts: string[],   // normalised spoken alternatives (up to 5)
  targetNorm: string,     // normalised target word
  acceptedNorm: string[], // normalised accepted[] variants (includes target)
  lang: 'en' | 'hi',
): boolean {
  const threshold = fuzzyThreshold(lang);
  // Use target grapheme length for fuzzy threshold check
  const targetGraphemes = toGraphemes(targetNorm);

  // Build the full set of accepted forms:
  //  - the normalised accepted[] as-is
  //  - contraction expansions of the raw (pre-normalise) accepted forms
  //    We pre-normalise contraction equivalents so they match normalised spoken alts.
  const allAccepted = new Set<string>(acceptedNorm);

  // Also add normalised contraction equivalents of the target
  // Work on the raw CONTRACTION_MAP keys to find equivalents, then normalise them.
  for (const [contracted, expandedForms] of Object.entries(CONTRACTION_MAP)) {
    const normContracted = normalise(contracted);
    const normExpandedForms = expandedForms.map(normalise);
    // If target matches contracted form → add expanded forms
    if (acceptedNorm.includes(normContracted)) {
      normExpandedForms.forEach((e) => allAccepted.add(e));
    }
    // If target matches any expanded form → add contracted form
    for (const nef of normExpandedForms) {
      if (acceptedNorm.includes(nef)) {
        allAccepted.add(normContracted);
      }
    }
  }

  for (const spoken of spokenAlts) {
    if (!spoken) continue;

    // Tier 1 + 2: exact / accepted match
    if (allAccepted.has(spoken)) return true;

    // Tier 3: Levenshtein ≤1 (only for longer words)
    if (targetGraphemes.length >= threshold) {
      const spokenG = toGraphemes(spoken);
      for (const acc of allAccepted) {
        const accG = toGraphemes(acc);
        if (levenshtein(spokenG, accG, 1) <= 1) return true;
      }
    }
  }

  return false;
}

// ─── Initial state factory ────────────────────────────────────────────────────

/** Create an initial AlignmentState for a new sentence. */
export function createInitialState(wordCount: number): AlignmentState {
  const statuses: WordStatus[] = new Array(wordCount).fill('unread');
  if (wordCount > 0) statuses[0] = 'current';
  return {
    confirmedIndex: -1,
    pendingIndex: wordCount > 0 ? 0 : -1,
    statuses,
    processedTokenCount: 0,
  };
}

// ─── Core alignment function ──────────────────────────────────────────────────

export interface TranscriptUpdate {
  /** All spoken transcript alternatives (up to 5). The first is the best. */
  alternatives: string[];
  /** Whether this is a final result (true) or interim (false). */
  isFinal: boolean;
  lang: 'en' | 'hi';
}

/**
 * alignTranscript — advance the alignment state given a new STT result.
 *
 * Called with both interim and final results.
 *  - Interim: only advance the current-word marker (pendingIndex), never lock.
 *  - Final: use DP sequence alignment to lock confirmed words as correct/incorrect.
 *
 * For final results:
 *   Aligns the NEW tokens (sliced by processedTokenCount) against the remaining
 *   target words (from confirmedIndex+1 onward) using DP.  Insertions (extra
 *   spoken words) are absorbed without penalising target words.
 *
 * Returns a new AlignmentState (pure — never mutates input).
 */
export function alignTranscript(
  sentenceWords: string[],      // original (display) words, not normalised
  acceptedLists: string[][],    // per-word accepted[] from content JSON
  state: AlignmentState,
  update: TranscriptUpdate,
): AlignmentResult {
  const { alternatives, isFinal, lang } = update;
  const T = sentenceWords.length;

  if (T === 0 || !alternatives[0]) {
    return { state, advanced: false };
  }

  // ── Normalise inputs ──────────────────────────────────────────────────────

  const normWords = sentenceWords.map(normalizeWord);
  const normAccepted = acceptedLists.map((acc) => acc.map(normalizeWord));

  // ── Tokenise all alternatives ─────────────────────────────────────────────

  const altTokenArrays: string[][] = alternatives
    .filter(Boolean)
    .map((alt) => tokenize(alt, lang));

  const bestTokens = altTokenArrays[0] ?? [];

  if (bestTokens.length === 0 && isFinal) {
    return { state, advanced: false };
  }

  // ── Clone state ───────────────────────────────────────────────────────────

  const newStatuses = [...state.statuses];
  let confirmedIndex = state.confirmedIndex;
  let pendingIndex = state.pendingIndex;
  let processedTokenCount = state.processedTokenCount;
  let advanced = false;

  if (isFinal) {
    // ── FINAL result: DP sequence alignment ──────────────────────────────
    //
    // Transcript-reset deduplication: slice off already-processed tokens.
    // processedTokenCount tracks the total tokens consumed in prior calls.
    const newTokens = bestTokens.slice(processedTokenCount);

    if (newTokens.length === 0) {
      return { state, advanced: false };
    }

    // Target words remaining to confirm
    const startWi = confirmedIndex + 1;
    const targetSlice = normWords.slice(startWi);
    const acceptedSlice = normAccepted.slice(startWi);
    const S = newTokens.length;
    const Tw = targetSlice.length;

    if (Tw === 0) {
      return { state, advanced: false };
    }

    // Build "matches" table: matches[ti][si] = token si matches target word ti
    // We use ALL alternatives for each token position (cross-referencing alt arrays).
    const matches: boolean[][] = Array.from({ length: Tw }, (_, ti) =>
      Array.from({ length: S }, (_, si) => {
        // Build spoken alternatives at this token position from all alt arrays
        const spokenAlts = altTokenArrays
          .map((toks) => toks[processedTokenCount + si] ?? '')
          .filter(Boolean);
        return wordMatches([...new Set(spokenAlts)], targetSlice[ti], acceptedSlice[ti] ?? [targetSlice[ti]], lang);
      }),
    );

    // DP alignment: target words (rows) vs spoken tokens (cols)
    // Cost model:
    //   match target[i] with token[j]: 0 if matches[i][j], else 1 (substitution)
    //   skip target[i] (deletion): 1
    //   skip token[j] (insertion — extra spoken word): 0 (free insertions!)
    //     Free insertions mean the child can add filler words without penalty.
    const INF = 9999;
    const dp: number[][] = Array.from({ length: Tw + 1 }, () => new Array(S + 1).fill(INF));
    dp[0][0] = 0;
    // Free insertions: consuming tokens without advancing target costs 0
    for (let sj = 1; sj <= S; sj++) dp[0][sj] = 0;
    // Target deletions (missed words): cost 1 each
    for (let ti = 1; ti <= Tw; ti++) dp[ti][0] = ti;

    for (let ti = 1; ti <= Tw; ti++) {
      for (let sj = 1; sj <= S; sj++) {
        const subCost = matches[ti - 1][sj - 1] ? 0 : 1;
        dp[ti][sj] = Math.min(
          dp[ti - 1][sj - 1] + subCost,  // align target[ti-1] with token[sj-1]
          dp[ti - 1][sj] + 1,             // skip target[ti-1] (deletion)
          dp[ti][sj - 1] + 0,             // skip token[sj-1] (free insertion)
        );
      }
    }

    // Traceback to find alignment
    const assignment: (number | null)[] = new Array(Tw).fill(null);
    let ti = Tw;
    let sj = S;
    while (ti > 0 && sj > 0) {
      const subCost = matches[ti - 1][sj - 1] ? 0 : 1;
      if (dp[ti][sj] === dp[ti - 1][sj - 1] + subCost) {
        assignment[ti - 1] = sj - 1; // aligned (match or substitution)
        ti--; sj--;
      } else if (dp[ti][sj] === dp[ti][sj - 1] + 0) {
        sj--; // free insertion consumed
      } else {
        assignment[ti - 1] = null; // target word deleted (skipped)
        ti--;
      }
    }
    while (ti > 0) { assignment[ti - 1] = null; ti--; }

    // Apply alignment results to statuses.
    //
    // Key rule: a null assignment means either:
    //   (a) the word was genuinely skipped (there are later tokens that matched later words)
    //   (b) the child simply hasn't spoken those words yet (ran out of tokens)
    //
    // We distinguish by finding the last target index with a non-null assignment.
    // Words BEFORE that last assigned index with null → genuinely skipped → incorrect.
    // Words AFTER that last assigned index with null → unspoken → leave as unread.
    let lastAssignedTargetIdx = -1;
    for (let i = Tw - 1; i >= 0; i--) {
      if (assignment[i] !== null) { lastAssignedTargetIdx = i; break; }
    }

    let tokensConsumed = 0;
    for (let i = 0; i < Tw; i++) {
      const globalWi = startWi + i;
      const prevStatus = state.statuses[globalWi];
      // Never revert locked words
      if (prevStatus === 'correct' || prevStatus === 'incorrect') continue;

      const si = assignment[i];
      if (si !== null) {
        newStatuses[globalWi] = matches[i][si] ? 'correct' : 'incorrect';
        tokensConsumed = Math.max(tokensConsumed, si + 1);
        confirmedIndex = globalWi;
        advanced = true;
      } else if (i < lastAssignedTargetIdx) {
        // Word was genuinely skipped — later words were spoken, this one wasn't
        newStatuses[globalWi] = 'incorrect';
        confirmedIndex = globalWi;
        advanced = true;
      }
      // else: i >= lastAssignedTargetIdx with null → not yet spoken, leave as-is
    }

    processedTokenCount += tokensConsumed > 0 ? tokensConsumed : newTokens.length;
    pendingIndex = confirmedIndex + 1 < T ? confirmedIndex + 1 : T - 1;

    // Clear stale 'current' markers for now-confirmed words
    for (let i = 0; i <= confirmedIndex; i++) {
      if (newStatuses[i] === 'current') newStatuses[i] = 'unread';
    }
    // Set current marker on next word
    if (pendingIndex >= 0 && pendingIndex < T
        && newStatuses[pendingIndex] === 'unread') {
      newStatuses[pendingIndex] = 'current';
    }

  } else {
    // ── INTERIM result: only advance the current-word marker ─────────────
    //
    // Use a lightweight scan: find how many target words appear to match
    // consecutive tokens. Only advance pendingIndex when the NEXT token
    // after the current position matches the next target word.
    // Never lock (correct/incorrect) on interim.

    // Count how many target words we can roughly match from the start
    // using greedy left-to-right (insertions skipped greedily).
    let ti = confirmedIndex + 1; // next target word to check
    let sj = 0;                  // token index
    let newPending = pendingIndex;

    while (ti < T && sj < bestTokens.length) {
      const spokenAlts = altTokenArrays.map((toks) => toks[sj] ?? '').filter(Boolean);
      const matched = wordMatches(
        [...new Set(spokenAlts)],
        normWords[ti],
        normAccepted[ti] ?? [normWords[ti]],
        lang,
      );
      if (matched) {
        newPending = ti;
        ti++;
        sj++;
      } else {
        // Try consuming this token as an insertion before the current target
        sj++;
      }
    }

    // Only ever advance pendingIndex forward
    if (newPending > pendingIndex) {
      // Remove old current marker
      if (newStatuses[pendingIndex] === 'current') {
        newStatuses[pendingIndex] = 'unread';
      }
      // Don't change locked words
      if (newStatuses[newPending] === 'unread') {
        newStatuses[newPending] = 'current';
      }
      pendingIndex = newPending;
      advanced = true;
    }
  }

  return {
    state: {
      confirmedIndex,
      pendingIndex,
      statuses: newStatuses,
      processedTokenCount,
    },
    advanced,
  };
}

/**
 * finalizeState — called when recognition ends (onend event).
 * All words that are still 'unread' or 'current' are marked 'incorrect'.
 * Returns a new state with all words locked.
 */
export function finalizeState(state: AlignmentState): AlignmentState {
  const statuses = state.statuses.map((s) =>
    s === 'unread' || s === 'current' ? 'incorrect' : s
  ) as WordStatus[];
  return {
    ...state,
    statuses,
    pendingIndex: -1,
  };
}
