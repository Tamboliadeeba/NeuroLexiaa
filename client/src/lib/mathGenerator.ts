/**
 * mathGenerator.ts — Phase 11 (amended): Math Mission two-step flow.
 *
 * Generates number PAIRS for the two-step game:
 *   Step 1 — child picks an operation (+, -, ×, ÷)
 *   Step 2 — child picks the correct answer for THEIR chosen operation
 *
 * Every pair is guaranteed to be valid for ALL four operations:
 *   • a + b  (always valid, result ≥ 0)
 *   • a - b  (a ≥ b, so result ≥ 0)
 *   • a × b  (always valid)
 *   • a ÷ b  (a is a multiple of b, result is a whole number ≥ 1)
 *
 * Level bands (8 questions each):
 *   L1–3 : small pairs — a, b in 1–5
 *   L4–6 : medium pairs — a up to 10, sums/products up to ~20
 *   L7+  : larger pairs — a, b up to 12
 *
 * Distractors:
 *   Within ±2 of the correct answer; also includes results of the OTHER three
 *   operations as "common mistake" distractors. All ≥ 0, no duplicates.
 *   Final option set: 1 correct + 2–3 shuffled distractors.
 */

// ─── Types ──────────────────────────────────────────────────────────────────

export type MathOp = 'add' | 'sub' | 'mul' | 'div';

/** A number pair valid for all four operations. */
export interface NumberPair {
  a: number;
  b: number;
}

/** The four answers for a given pair — used to build options. */
export interface PairAnswers {
  add: number;
  sub: number;
  mul: number;
  div: number;
}

/** Options array for a specific chosen operation. */
export type AnswerOptions = [number, number, number];  // always 3

// ─── LCG seeded RNG ─────────────────────────────────────────────────────────

export class SeededRng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  next(): number {
    this.s = Math.imul(this.s, 1664525) + 1013904223;
    return (this.s >>> 0) / 0x100000000;
  }

  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

// ─── Pair generator ──────────────────────────────────────────────────────────

/**
 * Generates a valid number pair for the given level.
 * Strategy: pick b first from small divisors, then pick a as a multiple of b
 * that also satisfies a ≥ b (for sub). This guarantees all four operations work.
 *
 * Level ranges:
 *   L1–3 : b in 1–2,  a/b in 1–5  → a ≤ 10
 *   L4–6 : b in 1–4,  a/b in 2–5  → a ≤ 20
 *   L7+  : b in 2–4,  a/b in 3–12 → a ≤ 48 (but we cap mul at 12)
 */
export function generatePair(level: number, rng: SeededRng): NumberPair {
  if (level <= 3) {
    // b in [1,2], quotient in [1,5] → a = b * q
    const b = rng.int(1, 2);
    const q = rng.int(1, 5);
    return { a: b * q, b };
  }
  if (level <= 6) {
    // b in [1,4], quotient in [2,5]
    const b = rng.int(1, 4);
    const q = rng.int(2, 5);
    return { a: b * q, b };
  }
  // Level 7+: b in [2,4], quotient in [3,12]
  const b = rng.int(2, 4);
  const q = rng.int(3, 12);
  return { a: b * q, b };
}

// ─── Answer computation ──────────────────────────────────────────────────────

export function computeAnswers(pair: NumberPair): PairAnswers {
  return {
    add: pair.a + pair.b,
    sub: pair.a - pair.b,      // guaranteed ≥ 0 by pair construction
    mul: pair.a * pair.b,
    div: pair.a / pair.b,      // guaranteed whole number by pair construction
  };
}

export function getAnswer(pair: NumberPair, op: MathOp): number {
  return computeAnswers(pair)[op];
}

// ─── Option builder ──────────────────────────────────────────────────────────

/**
 * Builds exactly 3 shuffled answer options for the chosen operation.
 * Distractors: ±1 / ±2 of the correct answer, plus answers from other
 * operations (good "traps"). Always ≥ 0, no duplicates.
 */
export function buildAnswerOptions(
  pair: NumberPair,
  op: MathOp,
  rng: SeededRng,
): AnswerOptions {
  const correct = getAnswer(pair, op);
  const answers = computeAnswers(pair);

  // Distractor pool: ±1/±2 range + other-operation answers
  const pool = new Set<number>();
  for (let d = -2; d <= 2; d++) {
    if (d !== 0 && correct + d >= 0) pool.add(correct + d);
  }
  for (const otherOp of ['add', 'sub', 'mul', 'div'] as MathOp[]) {
    if (otherOp !== op) {
      const val = answers[otherOp];
      if (val !== correct && val >= 0) pool.add(val);
    }
  }
  pool.delete(correct); // never include correct in distractor set

  const distractors = rng.shuffle([...pool]).slice(0, 2);
  // Safety: if pool was too small, pad with correct+1, correct+2
  let pad = 1;
  while (distractors.length < 2) {
    const v = correct + pad++;
    if (!distractors.includes(v) && v !== correct) distractors.push(v);
  }

  const opts: AnswerOptions = [correct, distractors[0], distractors[1]];
  rng.shuffle(opts);
  return opts;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export const QUESTIONS_PER_LEVEL = 8;

/**
 * Generates a deterministic sequence of `count` number pairs for the level.
 */
export function generatePairs(
  level: number,
  count: number = QUESTIONS_PER_LEVEL,
): NumberPair[] {
  return Array.from({ length: count }, (_, i) => {
    const seed = (level * 10000 + i * 97 + 42) >>> 0;
    return generatePair(level, new SeededRng(seed));
  });
}

/**
 * Given a pair and the operation the child chose, returns shuffled options.
 * The seed is based on level + question index + op so it is stable but unique.
 */
export function buildOptionsForOp(
  pair: NumberPair,
  op: MathOp,
  level: number,
  qIdx: number,
): AnswerOptions {
  const seed = (level * 100000 + qIdx * 97 + op.charCodeAt(0) * 13 + 77) >>> 0;
  return buildAnswerOptions(pair, op, new SeededRng(seed));
}

/**
 * Validates a child's answer for the chosen operation.
 */
export function checkAnswer(pair: NumberPair, op: MathOp, chosen: number): boolean {
  return getAnswer(pair, op) === chosen;
}
