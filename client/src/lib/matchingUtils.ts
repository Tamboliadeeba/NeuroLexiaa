// client/src/lib/matchingUtils.ts
// Re-exports the canonical matching utilities from shared/.
// The @shared alias is configured in vite.config.ts → ../../shared
export {
  normalise,
  toGraphemes,
  levenshtein,
  checkMatch,
} from '@shared/matchingUtils';

export type { MatchResult, MatchMethod, ConfusableEntry } from '@shared/matchingUtils';
