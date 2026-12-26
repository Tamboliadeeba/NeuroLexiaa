/**
 * gameScale.ts — reads the CSS game-scale tokens at runtime.
 *
 * CSS custom properties like --game-tile are declared in globals.css.
 * Components import the pre-parsed numeric values from this module so they
 * can use them as numbers in inline styles (width, height, fontSize, etc.)
 * without hard-coding any pixel values.
 *
 * Usage:
 *   import { GS } from '../../lib/gameScale';
 *   <div style={{ width: GS.tile, height: GS.tile }}>…</div>
 *
 * The values are resolved once on first import (after the CSS has loaded)
 * and cached.  They are numbers in CSS pixels (e.g. 112), not strings.
 *
 * Fallback values (used during SSR or if CSS hasn't loaded yet) are the
 * mid-point of each clamp() range.
 */

const DEFAULTS: Record<string, number> = {
  '--game-tile':  112,
  '--game-btn':    88,
  '--game-label':  34,
  '--game-hero':  108,
  '--game-gap':    30,
  '--game-guide': 180,
  '--game-nav':    64,
};

function readTokens(): Record<string, number> {
  if (typeof window === 'undefined') return DEFAULTS;
  const style = getComputedStyle(document.documentElement);
  const out: Record<string, number> = {};
  for (const key of Object.keys(DEFAULTS)) {
    const raw = style.getPropertyValue(key).trim();
    const n = parseFloat(raw);
    out[key] = isFinite(n) ? n : DEFAULTS[key];
  }
  return out;
}

let _cache: Record<string, number> | null = null;

function getTokens(): Record<string, number> {
  if (!_cache) _cache = readTokens();
  return _cache;
}

/** Invalidate cache — call after viewport resize if you need re-evaluation */
export function invalidateGameScale(): void {
  _cache = null;
}

/**
 * Game scale values as CSS pixels.
 * Use as a getter object so the first access happens after CSS loads.
 */
export const GS = new Proxy({} as {
  tile:  number; // --game-tile
  btn:   number; // --game-btn
  label: number; // --game-label
  hero:  number; // --game-hero
  gap:   number; // --game-gap
  guide: number; // --game-guide
  nav:   number; // --game-nav
}, {
  get(_target, prop: string) {
    const tokens = getTokens();
    const key = `--game-${prop}`;
    return tokens[key] ?? DEFAULTS[key] ?? 0;
  },
});
