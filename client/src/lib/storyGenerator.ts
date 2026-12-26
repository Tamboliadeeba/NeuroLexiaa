/**
 * storyGenerator.ts — Math Mission Story Mode
 *
 * Generates deterministic story problems for the Math Mission story mode.
 *
 * Problem types:
 *   L1-3 : combine (addition, totals ≤ 10)
 *   L4-6 : combine, takeaway, compare (addition and subtraction ≤ 20)
 *   L7+  : groups (multiplication as equal groups), share (division, whole answers)
 *
 * Each level = 6 questions.
 * Distractors: wrong-op result + ±2 range, non-negative, no duplicates, shuffled.
 * No repeats of the same problem_type consecutively.
 */

import { SeededRng } from './mathGenerator';

// ─── Types ────────────────────────────────────────────────────────────────────

export type StoryProblemType = 'combine' | 'takeaway' | 'compare' | 'groups' | 'share';

export interface StoryProblem {
  type: StoryProblemType;
  /** First quantity (always ≥ second for subtraction/compare) */
  a: number;
  /** Second quantity */
  b: number;
  /** The correct answer */
  answer: number;
  /** Index into the template arrays (stable per level+question) */
  templateIdx: number;
  /** Index into characters array (for name1) */
  char1Idx: number;
  /** Index into characters array (for name2, may === char1Idx if template doesn't use name2) */
  char2Idx: number;
  /** Object key (e.g. "star") — used to look up singular/plural in content file */
  objKey: string;
  /** Index into second-group object key (separate object type for group B) */
  objKeyB: string;
  /** Answer options (shuffled, includes correct) */
  options: [number, number, number, number];
}

export const STORY_QUESTIONS_PER_LEVEL = 6;

const OBJECT_KEYS = [
  'star', 'moon', 'asteroid', 'rocket', 'planet',
  'alien', 'satellite', 'crystal', 'fuel cell',
];

// How many templates exist per problem type (matches JSON)
const TEMPLATE_COUNTS: Record<StoryProblemType, number> = {
  combine:  3,
  takeaway: 3,
  compare:  2,
  groups:   2,
  share:    2,
};

// ─── Answer calculator ────────────────────────────────────────────────────────

export function computeStoryAnswer(type: StoryProblemType, a: number, b: number): number {
  switch (type) {
    case 'combine':  return a + b;
    case 'takeaway': return a - b;
    case 'compare':  return a - b;
    case 'groups':   return a * b;
    case 'share':    return a / b;  // guaranteed whole by generator
  }
}

// ─── Distractor builder ───────────────────────────────────────────────────────

function buildOptions(
  type: StoryProblemType,
  a: number,
  b: number,
  rng: SeededRng,
): [number, number, number, number] {
  const correct = computeStoryAnswer(type, a, b);

  // Wrong-operation distractors
  const wrongOps: number[] = [];
  if (type !== 'combine')  wrongOps.push(a + b);
  if (type !== 'takeaway' && a >= b) wrongOps.push(a - b);
  if (type !== 'groups')   wrongOps.push(a * b);
  if (type !== 'share' && b > 0 && a % b === 0) wrongOps.push(a / b);

  const pool = new Set<number>();
  for (let d = -2; d <= 2; d++) {
    if (d !== 0 && correct + d > 0) pool.add(correct + d);
  }
  for (const v of wrongOps) {
    if (v !== correct && v > 0) pool.add(v);
  }
  pool.delete(correct);

  let distractors = rng.shuffle([...pool]);
  distractors = distractors.filter((v) => v !== correct).slice(0, 3);

  // Safety pad
  let pad = 1;
  while (distractors.length < 3) {
    const v = correct + pad++;
    if (!distractors.includes(v) && v !== correct && v > 0) distractors.push(v);
  }

  const opts: [number, number, number, number] = [correct, distractors[0], distractors[1], distractors[2]];
  rng.shuffle(opts);
  return opts;
}

// ─── Problem type selector ────────────────────────────────────────────────────

function typesForLevel(level: number): StoryProblemType[] {
  if (level <= 3) return ['combine'];
  if (level <= 6) return ['combine', 'takeaway', 'compare'];
  return ['groups', 'share'];
}

// ─── Number generator per type ────────────────────────────────────────────────

function generateNumbers(
  type: StoryProblemType,
  level: number,
  rng: SeededRng,
): { a: number; b: number } {
  if (type === 'combine') {
    // Totals ≤ 10 for L1-3, ≤ 20 for L4-6
    const max = level <= 3 ? 5 : 10;
    const a = rng.int(1, max);
    const b = rng.int(1, Math.min(max, 20 - a));
    return { a, b };
  }
  if (type === 'takeaway' || type === 'compare') {
    const max = level <= 3 ? 10 : 20;
    const a = rng.int(3, max);
    const b = rng.int(1, a - 1);
    return { a, b };
  }
  if (type === 'groups') {
    // L7+: groups = equal groups (multiplication)
    const groupSize = rng.int(2, 5);
    const numGroups = rng.int(2, 5);
    return { a: groupSize, b: numGroups };
  }
  // share: whole-number division
  const divisor = rng.int(2, 5);
  const quotient = rng.int(2, 6);
  return { a: divisor * quotient, b: divisor };
}

// ─── Public: generate story level ─────────────────────────────────────────────

/**
 * Generates a deterministic list of story problems for a given level.
 * No two consecutive questions have the same problem_type.
 */
export function generateStoryProblems(level: number): StoryProblem[] {
  const types = typesForLevel(level);
  const problems: StoryProblem[] = [];
  let lastType: StoryProblemType | null = null;

  for (let i = 0; i < STORY_QUESTIONS_PER_LEVEL; i++) {
    const seed = (level * 50000 + i * 137 + 13) >>> 0;
    const rng = new SeededRng(seed);

    // Pick type — avoid repeat of last
    let available = types.filter((t) => t !== lastType);
    if (available.length === 0) available = types;
    const type = available[rng.int(0, available.length - 1)];
    lastType = type;

    const { a, b } = generateNumbers(type, level, rng);
    const answer = computeStoryAnswer(type, a, b);
    const options = buildOptions(type, a, b, rng);

    const templateIdx = rng.int(0, TEMPLATE_COUNTS[type] - 1);
    const char1Idx = rng.int(0, 5);
    let char2Idx = rng.int(0, 4);
    if (char2Idx >= char1Idx) char2Idx += 1; // ensure different
    const objIdx  = rng.int(0, OBJECT_KEYS.length - 1);
    let objIdxB = rng.int(0, OBJECT_KEYS.length - 2);
    if (objIdxB >= objIdx) objIdxB += 1;

    problems.push({
      type,
      a,
      b,
      answer,
      templateIdx,
      char1Idx,
      char2Idx,
      objKey:  OBJECT_KEYS[objIdx],
      objKeyB: OBJECT_KEYS[objIdxB],
      options,
    });
  }
  return problems;
}

// ─── Template renderer ────────────────────────────────────────────────────────

export interface TemplateVars {
  name1: string;
  name2: string;
  a: number;
  b: number;
  a_word: string;
  b_word: string;
  obj_a_pl: string;
  obj_b_pl: string;
}

/** Fill {{placeholders}} in a template string. */
export function renderTemplate(template: string, vars: TemplateVars): string {
  return template
    .replace(/\{\{name1\}\}/g, vars.name1)
    .replace(/\{\{name2\}\}/g, vars.name2)
    .replace(/\{\{a\}\}/g, String(vars.a))
    .replace(/\{\{b\}\}/g, String(vars.b))
    .replace(/\{\{a_word\}\}/g, vars.a_word)
    .replace(/\{\{b_word\}\}/g, vars.b_word)
    .replace(/\{\{obj_a_pl\}\}/g, vars.obj_a_pl)
    .replace(/\{\{obj_b_pl\}\}/g, vars.obj_b_pl);
}

/** Build TemplateVars from a StoryProblem and the content JSON. */
export function buildTemplateVars(
  problem: StoryProblem,
  content: {
    story: {
      characters: string[];
      objects: Record<string, { singular: string; plural: string }>;
      number_words?: Record<string, string>;
    };
    number_words: Record<string, string>;
  },
): TemplateVars {
  const nw = (n: number) => content.number_words[String(n)] ?? String(n);
  const chars = content.story.characters;
  const objs  = content.story.objects;
  return {
    name1:    chars[problem.char1Idx] ?? chars[0],
    name2:    chars[problem.char2Idx] ?? chars[1],
    a:        problem.a,
    b:        problem.b,
    a_word:   nw(problem.a),
    b_word:   nw(problem.b),
    obj_a_pl: objs[problem.objKey]?.plural  ?? problem.objKey,
    obj_b_pl: objs[problem.objKeyB]?.plural ?? problem.objKeyB,
  };
}
