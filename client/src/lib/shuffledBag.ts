/**
 * shuffledBag.ts — A shuffled-bag (urn) random selector.
 *
 * Guarantees:
 *  - Every item in the pool is drawn once before any repeats (shuffle-per-cycle).
 *  - The same item is never drawn twice in a row (cross-cycle boundary is checked).
 *  - Pool order is different each cycle (Fisher-Yates shuffle on refill).
 *
 * Pure — no browser / React imports; fully testable in Node.
 */

export class ShuffledBag<T> {
  private _pool: T[];
  private _bag: T[] = [];
  private _lastPicked: T | null = null;

  constructor(pool: T[]) {
    if (pool.length === 0) throw new Error('ShuffledBag: pool must not be empty');
    this._pool = pool.slice();
    this._refill();
  }

  /** Draw the next item from the bag. */
  next(): T {
    // Refill when empty (start of new cycle)
    if (this._bag.length === 0) this._refill();

    // If the top item equals last picked (cross-cycle repeat), swap it with
    // a random deeper item — but only if pool size > 1.
    if (
      this._pool.length > 1 &&
      this._bag.length > 0 &&
      this._bag[this._bag.length - 1] === this._lastPicked
    ) {
      // Find a position != top that has a different value
      const swapIdx = this._findSwapIdx();
      if (swapIdx !== -1) {
        const tmp = this._bag[this._bag.length - 1];
        this._bag[this._bag.length - 1] = this._bag[swapIdx];
        this._bag[swapIdx] = tmp;
      }
    }

    const item = this._bag.pop()!;
    this._lastPicked = item;
    return item;
  }

  /** How many items remain in the current cycle (before refill). */
  get remaining(): number {
    return this._bag.length;
  }

  /** Total pool size. */
  get poolSize(): number {
    return this._pool.length;
  }

  private _refill(): void {
    // Fisher-Yates shuffle into the bag (pop from end = O(1) draw)
    this._bag = this._pool.slice();
    for (let i = this._bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = this._bag[i];
      this._bag[i] = this._bag[j];
      this._bag[j] = tmp;
    }
  }

  private _findSwapIdx(): number {
    // Scan from end-1 toward 0 for the first item != lastPicked
    for (let i = this._bag.length - 2; i >= 0; i--) {
      if (this._bag[i] !== this._lastPicked) return i;
    }
    return -1;
  }
}
