/**
 * letterGrid.ts — Pure helper for the LetterProgressGrid layout.
 *
 * buildRows(totalItems, colsPerRow?)
 *   Returns the number of items in each row.
 *   The last partial row always has ≤ colsPerRow items.
 *   The last partial row is centered by the caller (flex justify-content: center).
 *
 * Examples:
 *   buildRows(26, 10) → [10, 10, 6]
 *   buildRows(13, 10) → [10, 3]
 *   buildRows(20, 10) → [10, 10]
 *   buildRows(5,  10) → [5]
 *
 * Pure — no browser / React imports.
 */
export function buildRows(totalItems: number, colsPerRow = 10): number[] {
  if (totalItems <= 0) return [];
  const rows: number[] = [];
  let remaining = totalItems;
  while (remaining > 0) {
    const take = Math.min(remaining, colsPerRow);
    rows.push(take);
    remaining -= take;
  }
  return rows;
}
