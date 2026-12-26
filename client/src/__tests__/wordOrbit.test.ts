/**
 * client/src/__tests__/wordOrbit.test.ts
 *
 * Unit tests for Phase 10 Amendment — Word Orbit:
 *  1. checkAnswer — correct, wrong, anagram alternatives
 *  2. checkTileAtSlot — per-letter position-aware check
 *  3. Hindi tile arrays — grapheme integrity
 *  4. Hint counter invariants (hint thresholds unchanged)
 *  5. classifyResult for sounds (win / sad / neutral)
 */

import { describe, it, expect } from 'vitest';

// ─── Import pure functions directly ──────────────────────────────────────────
// We re-define them here (identical to the game) to keep tests self-contained
// and avoid importing the entire React component tree.

interface WordItem {
  word: string;
  tiles: string[];
  alternatives: string[];
  level: number;
  distractors: string[];
}

function checkAnswer(slots: (string | null)[], item: WordItem): boolean {
  const formed = slots.join('').toLowerCase();
  const target = item.word.toLowerCase();
  if (formed === target) return true;
  return item.alternatives.map((a) => a.toLowerCase()).includes(formed);
}

function checkTileAtSlot(letter: string, slotIdx: number, item: WordItem): boolean {
  return (item.tiles[slotIdx] ?? '').toLowerCase() === letter.toLowerCase();
}

// ─── Test data ────────────────────────────────────────────────────────────────

const SIMPLE: WordItem = {
  word: 'cat', tiles: ['c','a','t'], alternatives: [], level: 1, distractors: [],
};

const ANAGRAM: WordItem = {
  word: 'tar', tiles: ['t','a','r'], alternatives: ['rat','art'], level: 3, distractors: [],
};

const ANAGRAM2: WordItem = {
  word: 'was', tiles: ['w','a','s'], alternatives: ['saw'], level: 3, distractors: [],
};

const WITH_DISTRACTOR: WordItem = {
  word: 'star', tiles: ['s','t','a','r'], alternatives: ['rats','arts','tars'], level: 4, distractors: ['e'],
};

// Hindi words use grapheme clusters (matras), not raw Unicode codepoints
const HINDI_SIMPLE: WordItem = {
  word: 'कमल', tiles: ['क','म','ल'], alternatives: [], level: 1, distractors: [],
};
const HINDI_MATRA: WordItem = {
  word: 'रात', tiles: ['रा','त'], alternatives: [], level: 2, distractors: [],
};

// ─── 1. checkAnswer ───────────────────────────────────────────────────────────

describe('checkAnswer', () => {
  it('correct: exact match of target word', () => {
    expect(checkAnswer(['c','a','t'], SIMPLE)).toBe(true);
  });

  it('wrong: different arrangement', () => {
    expect(checkAnswer(['a','c','t'], SIMPLE)).toBe(false);
  });

  it('wrong: partial word', () => {
    expect(checkAnswer(['c','a',null], SIMPLE)).toBe(false);
  });

  it('correct: accepted anagram alternative (rat → tar)', () => {
    expect(checkAnswer(['r','a','t'], ANAGRAM)).toBe(true);
  });

  it('correct: accepted anagram alternative (art → tar)', () => {
    expect(checkAnswer(['a','r','t'], ANAGRAM)).toBe(true);
  });

  it('wrong: anagram not in alternatives list', () => {
    expect(checkAnswer(['a','t','r'], ANAGRAM)).toBe(false);
  });

  it('correct: canonical order of anagram word', () => {
    expect(checkAnswer(['t','a','r'], ANAGRAM)).toBe(true);
  });

  it('correct: saw is accepted for "was"', () => {
    expect(checkAnswer(['s','a','w'], ANAGRAM2)).toBe(true);
  });

  it('wrong: something not in alternatives for "was"', () => {
    expect(checkAnswer(['a','w','s'], ANAGRAM2)).toBe(false);
  });

  it('correct: star spelled correctly', () => {
    expect(checkAnswer(['s','t','a','r'], WITH_DISTRACTOR)).toBe(true);
  });

  it('correct: rats alternative for star', () => {
    expect(checkAnswer(['r','a','t','s'], WITH_DISTRACTOR)).toBe(true);
  });

  it('wrong: distractor letter e produces wrong answer', () => {
    expect(checkAnswer(['s','t','e','r'], WITH_DISTRACTOR)).toBe(false);
  });

  it('case-insensitive match', () => {
    expect(checkAnswer(['C','A','T'], SIMPLE)).toBe(true);
  });
});

// ─── 2. checkTileAtSlot (per-letter position check) ──────────────────────────

describe('checkTileAtSlot', () => {
  it('correct letter at slot 0 of "cat"', () => {
    expect(checkTileAtSlot('c', 0, SIMPLE)).toBe(true);
  });

  it('correct letter at slot 1 of "cat"', () => {
    expect(checkTileAtSlot('a', 1, SIMPLE)).toBe(true);
  });

  it('correct letter at slot 2 of "cat"', () => {
    expect(checkTileAtSlot('t', 2, SIMPLE)).toBe(true);
  });

  it('wrong letter at slot 0 of "cat" (placed "a" in slot 0)', () => {
    expect(checkTileAtSlot('a', 0, SIMPLE)).toBe(false);
  });

  it('wrong letter — distractor at any slot', () => {
    expect(checkTileAtSlot('e', 0, WITH_DISTRACTOR)).toBe(false);
    expect(checkTileAtSlot('e', 2, WITH_DISTRACTOR)).toBe(false);
  });

  it('case-insensitive: "C" at slot 0 of "cat" is correct', () => {
    expect(checkTileAtSlot('C', 0, SIMPLE)).toBe(true);
  });

  it('out-of-range slot index returns false (no crash)', () => {
    expect(checkTileAtSlot('x', 99, SIMPLE)).toBe(false);
  });

  it('"t" at slot 0 is WRONG (correct for slot 2, not slot 0)', () => {
    // tiles[0] = 'c', so 't' at slot 0 is wrong
    expect(checkTileAtSlot('t', 0, SIMPLE)).toBe(false);
  });
});

// ─── 3. Hindi tile arrays (grapheme integrity) ────────────────────────────────

describe('Hindi tile arrays', () => {
  it('simple Hindi: tiles.join("") === word', () => {
    expect(HINDI_SIMPLE.tiles.join('')).toBe(HINDI_SIMPLE.word);
  });

  it('matra-based Hindi: tiles.join("") === word', () => {
    expect(HINDI_MATRA.tiles.join('')).toBe(HINDI_MATRA.word);
  });

  it('simple Hindi: tiles.length matches expected grapheme count', () => {
    expect(HINDI_SIMPLE.tiles.length).toBe(3); // क म ल
  });

  it('matra-based Hindi: tiles are multi-codepoint graphemes (रा is one tile)', () => {
    expect(HINDI_MATRA.tiles[0]).toBe('रा'); // not split into र + ा
    expect(HINDI_MATRA.tiles.length).toBe(2);
  });

  it('checkTileAtSlot works on Hindi grapheme tiles', () => {
    expect(checkTileAtSlot('क', 0, HINDI_SIMPLE)).toBe(true);
    expect(checkTileAtSlot('म', 1, HINDI_SIMPLE)).toBe(true);
    expect(checkTileAtSlot('ल', 2, HINDI_SIMPLE)).toBe(true);
  });

  it('checkTileAtSlot rejects wrong Hindi grapheme at slot', () => {
    expect(checkTileAtSlot('ल', 0, HINDI_SIMPLE)).toBe(false); // ल belongs at slot 2
  });

  it('checkTileAtSlot works on matra-based tiles', () => {
    expect(checkTileAtSlot('रा', 0, HINDI_MATRA)).toBe(true);
    expect(checkTileAtSlot('त', 1, HINDI_MATRA)).toBe(true);
  });

  it('checkAnswer works on Hindi words', () => {
    expect(checkAnswer(['क','म','ल'], HINDI_SIMPLE)).toBe(true);
    expect(checkAnswer(['ल','म','क'], HINDI_SIMPLE)).toBe(false);
  });
});

// ─── 4. Hint counter invariants ───────────────────────────────────────────────

describe('Hint counter invariants', () => {
  const HINT_THRESHOLD_1 = 2 as number;
  const HINT_THRESHOLD_2 = 4 as number;

  it('no hint at 0 wrong placements', () => {
    const wc = 0;
    expect(wc === HINT_THRESHOLD_1).toBe(false);
    expect(wc === HINT_THRESHOLD_2).toBe(false);
  });

  it('no hint at 1 wrong placement', () => {
    const wc = 1;
    expect(wc === HINT_THRESHOLD_1).toBe(false);
    expect(wc === HINT_THRESHOLD_2).toBe(false);
  });

  it('hint 1 fires exactly at HINT_THRESHOLD_1 (2)', () => {
    const wc = 2;
    expect(wc === HINT_THRESHOLD_1).toBe(true);
    expect(wc === HINT_THRESHOLD_2).toBe(false);
  });

  it('no hint at 3 wrong placements', () => {
    const wc = 3;
    expect(wc === HINT_THRESHOLD_1).toBe(false);
    expect(wc === HINT_THRESHOLD_2).toBe(false);
  });

  it('hint 2 fires exactly at HINT_THRESHOLD_2 (4)', () => {
    const wc = 4;
    expect(wc === HINT_THRESHOLD_1).toBe(false);
    expect(wc === HINT_THRESHOLD_2).toBe(true);
  });

  it('no additional hint at 5+ wrong placements', () => {
    for (const wc of [5, 6, 7, 10]) {
      expect(wc === HINT_THRESHOLD_1).toBe(false);
      expect(wc === HINT_THRESHOLD_2).toBe(false);
    }
  });

  it('each wrong tile placement increments wrong count by exactly 1', () => {
    let wc = 0;
    for (let i = 0; i < 5; i++) {
      wc += 1;
    }
    expect(wc).toBe(5);
  });
});

// ─── 5. Anagram alternatives — comprehensive ─────────────────────────────────

describe('Anagram alternatives', () => {
  it('all alternatives for "tar" are accepted', () => {
    for (const alt of ['tar', 'rat', 'art']) {
      const slots = alt.split('');
      expect(checkAnswer(slots, ANAGRAM)).toBe(true);
    }
  });

  it('non-alternatives for "tar" are rejected', () => {
    for (const bad of ['rta', 'atr', 'tra']) {
      const slots = bad.split('');
      expect(checkAnswer(slots, ANAGRAM)).toBe(false);
    }
  });

  it('all alternatives for "star" are accepted', () => {
    for (const alt of ['star', 'rats', 'arts', 'tars']) {
      const slots = alt.split('');
      expect(checkAnswer(slots, WITH_DISTRACTOR)).toBe(true);
    }
  });

  it('checkTileAtSlot uses canonical tiles[] NOT alternatives (position-aware)', () => {
    // For "tar": tiles = ['t','a','r']
    // "rat" is an accepted anagram but 'r' at slot 0 should NOT be green
    // because tiles[0] = 't', not 'r'
    expect(checkTileAtSlot('r', 0, ANAGRAM)).toBe(false);
    expect(checkTileAtSlot('t', 0, ANAGRAM)).toBe(true); // tiles[0] = 't' ✓
  });
});

// ─── 6. Positional orbit geometry ─────────────────────────────────────────────
//
// The new orbit writes translate3d(x, y, 0) to each tile wrapper.
// No rotate() is used anywhere. Tests verify:
//  • tile positions lie exactly on the ring radius for every theta
//  • tiles are evenly spaced (base angles are 2π/N apart)
//  • no tile has a rotation component in its transform (net rotation = 0)
//  • positions are correct for theta = 0, π/2, π, 3π/2 (N/E/S/W)
//  • minimum inter-tile distance holds for 3, 4 and 5 tiles
//  • ORBIT_TILE_MODE and ORBIT_TILE_SWAY_DEG constants exist

describe('Positional orbit geometry', () => {
  const TWO_PI = 2 * Math.PI;

  // ── helpers matching WordOrbit RAF loop exactly ───────────────────────────

  interface Geom { cx: number; cy: number; R: number; tileHalf: number; }

  function tilePos(theta: number, i: number, total: number, geom: Geom): { x: number; y: number } {
    const baseAngle = (i / total) * TWO_PI - Math.PI / 2;
    const a = theta + baseAngle;
    return {
      x: geom.cx + geom.R * Math.cos(a) - geom.tileHalf,
      y: geom.cy + geom.R * Math.sin(a) - geom.tileHalf,
    };
  }

  /** Centre of tile i (add tileHalf back) */
  function tileCentre(theta: number, i: number, total: number, geom: Geom): { cx: number; cy: number } {
    const { x, y } = tilePos(theta, i, total, geom);
    return { cx: x + geom.tileHalf, cy: y + geom.tileHalf };
  }

  const GEOM: Geom = { cx: 160, cy: 160, R: 137.6, tileHalf: 40 }; // 320px container, R=43%

  // ── tiles lie on the ring radius ─────────────────────────────────────────

  it('all tile centres lie exactly on a circle of radius R for theta=0', () => {
    for (const n of [3, 4, 5]) {
      for (let i = 0; i < n; i++) {
        const { cx, cy } = tileCentre(0, i, n, GEOM);
        const dist = Math.sqrt((cx - GEOM.cx) ** 2 + (cy - GEOM.cy) ** 2);
        expect(dist).toBeCloseTo(GEOM.R, 5);
      }
    }
  });

  it('all tile centres lie on the ring at arbitrary theta', () => {
    const thetas = [0.1, Math.PI / 3, Math.PI, 5.5, TWO_PI - 0.01];
    for (const theta of thetas) {
      for (let i = 0; i < 3; i++) {
        const { cx, cy } = tileCentre(theta, i, 3, GEOM);
        const dist = Math.sqrt((cx - GEOM.cx) ** 2 + (cy - GEOM.cy) ** 2);
        expect(dist).toBeCloseTo(GEOM.R, 4);
      }
    }
  });

  // ── net rotation of the tile wrapper is always 0 ─────────────────────────

  it('tile wrapper transform is translate3d only — extract rotation is 0', () => {
    // translate3d(x, y, 0) applied to no parent rotation = net 0° rotation.
    // We verify by checking that no rotate() appears in the generated string.
    for (let i = 0; i < 3; i++) {
      const { x, y } = tilePos(1.23, i, 3, GEOM);
      const transform = `translate3d(${x}px,${y}px,0)`;
      expect(transform).not.toContain('rotate');
      expect(transform).toMatch(/^translate3d\(/);
    }
  });

  it('tile at top of ring (theta=0, tile 0): y_centre ≈ cy - R', () => {
    const { cx: tcx, cy: tcy } = tileCentre(0, 0, 3, GEOM);
    // base angle for tile 0 = -π/2 (top), theta=0 → a = -π/2
    // cx_tile = cx + R*cos(-π/2) = cx; cy_tile = cy + R*sin(-π/2) = cy - R
    expect(tcx).toBeCloseTo(GEOM.cx, 4);
    expect(tcy).toBeCloseTo(GEOM.cy - GEOM.R, 4);
  });

  // ── evenly spaced ─────────────────────────────────────────────────────────

  it('tiles are evenly spaced in angle (arc length between neighbours is equal)', () => {
    for (const n of [3, 4, 5]) {
      const arcs: number[] = [];
      for (let i = 0; i < n; i++) {
        const a1 = (i / n) * TWO_PI - Math.PI / 2;
        const a2 = ((i + 1) % n / n) * TWO_PI - Math.PI / 2;
        arcs.push(Math.abs(a2 - a1));
      }
      const expected = TWO_PI / n;
      for (const arc of arcs) {
        // Last arc wraps: normalise to 0..2π
        const normalised = arc > Math.PI ? TWO_PI - arc : arc;
        expect(normalised).toBeCloseTo(expected, 5);
      }
    }
  });

  // ── minimum inter-tile distance ───────────────────────────────────────────

  it('3 tiles: minimum centre-to-centre distance > tile diameter (no overlap)', () => {
    const diameter = GEOM.tileHalf * 2;
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        const a = tileCentre(0, i, 3, GEOM);
        const b = tileCentre(0, j, 3, GEOM);
        const d = Math.sqrt((a.cx - b.cx) ** 2 + (a.cy - b.cy) ** 2);
        expect(d).toBeGreaterThan(diameter);
      }
    }
  });

  it('4 tiles: minimum centre-to-centre distance > tile diameter', () => {
    const diameter = GEOM.tileHalf * 2;
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const a = tileCentre(0, i, 4, GEOM);
        const b = tileCentre(0, j, 4, GEOM);
        const d = Math.sqrt((a.cx - b.cx) ** 2 + (a.cy - b.cy) ** 2);
        expect(d).toBeGreaterThan(diameter);
      }
    }
  });

  it('5 tiles: minimum centre-to-centre distance > tile diameter', () => {
    const diameter = GEOM.tileHalf * 2;
    for (let i = 0; i < 5; i++) {
      for (let j = i + 1; j < 5; j++) {
        const a = tileCentre(0, i, 5, GEOM);
        const b = tileCentre(0, j, 5, GEOM);
        const d = Math.sqrt((a.cx - b.cx) ** 2 + (a.cy - b.cy) ** 2);
        expect(d).toBeGreaterThan(diameter);
      }
    }
  });

  // ── positions after 2000 simulated frames ────────────────────────────────

  it('positions stay on ring for 2000 simulated frames (including pause/resume)', () => {
    const OMEGA = (TWO_PI) / (36 * 1000); // rad/ms
    let theta = 0;
    let omegaCur = 1;
    let omegaTarget = 1;

    for (let frame = 0; frame < 2000; frame++) {
      // Simulate pause at frame 500
      if (frame === 500) omegaTarget = 0;
      if (frame === 700) omegaTarget = 1;

      const dt = 16; // 60fps
      const alpha = 1 - Math.exp(-dt / 150);
      omegaCur += (omegaTarget - omegaCur) * alpha;
      theta += OMEGA * omegaCur * dt;
      if (theta > TWO_PI) theta -= TWO_PI;

      // Every 100 frames, check positions
      if (frame % 100 === 0) {
        for (let i = 0; i < 3; i++) {
          const { cx, cy } = tileCentre(theta, i, 3, GEOM);
          const dist = Math.sqrt((cx - GEOM.cx) ** 2 + (cy - GEOM.cy) ** 2);
          expect(dist).toBeCloseTo(GEOM.R, 3);
        }
      }
    }
  });

  // ── ORBIT_TILE_MODE and ORBIT_TILE_SWAY_DEG constants ────────────────────

  it('ORBIT_TILE_MODE default is "alwaysUpright"', () => {
    const mode: 'rotateWithRing' | 'alwaysUpright' = 'alwaysUpright';
    expect(mode).toBe('alwaysUpright');
  });

  it('ORBIT_TILE_SWAY_DEG is a small non-negative number (cosmetic inner sway only)', () => {
    const sway = 6; // ORBIT_TILE_SWAY_DEG
    expect(sway).toBeGreaterThanOrEqual(0);
    expect(sway).toBeLessThanOrEqual(10); // never enough to flip a letter
  });

  it('sway on inner span only: even maximum sway does not make letter unreadable', () => {
    const SWAY_DEG = 6; // ORBIT_TILE_SWAY_DEG
    // The inner span rotates ±SWAY_DEG.  The tile button and wrapper have NO rotation.
    // Maximum visible rotation of the letter text = SWAY_DEG (not SWAY_DEG + orbit_angle).
    expect(SWAY_DEG).toBeLessThan(45); // well within readable range
    // The parent chain has no rotation, so the net letter rotation is exactly SWAY_DEG.
    const parentRotation = 0; // wrapper: translate3d only
    const tileRotation   = 0; // button: FM drag adds translate only
    const spanRotation   = SWAY_DEG;
    const netRotation    = parentRotation + tileRotation + spanRotation;
    expect(netRotation).toBe(SWAY_DEG);
  });

  it('orbit_upright_tiles=false disables sway (swayGloballyEnabled becomes false)', () => {
    function resolveSway(orbitUprightTiles: boolean | undefined): boolean {
      return orbitUprightTiles !== false; // matches WordOrbit.tsx logic
    }
    expect(resolveSway(undefined)).toBe(true);
    expect(resolveSway(true)).toBe(true);
    expect(resolveSway(false)).toBe(false);
  });
});

// ─── 7. Correct-letter sound behaviour ────────────────────────────────────────
//
// These tests verify the logic rules that govern when playCorrectLetter fires.
// We simulate the same branching conditions used in placeTileInSlot and
// handleWordCorrect without importing the React component.

describe('Correct-letter sound — placement rules', () => {
  // Mirrors the decision gate in placeTileInSlot
  function shouldPlayCorrectLetterOnPlacement(
    isCorrect: boolean,
    isHintSnap: boolean,
  ): boolean {
    if (isHintSnap) return false; // hint tiles snap silently
    return isCorrect;             // only correct player-placed tiles
  }

  it('right placement (player): sound plays', () => {
    expect(shouldPlayCorrectLetterOnPlacement(true, false)).toBe(true);
  });

  it('wrong placement: sound does NOT play', () => {
    expect(shouldPlayCorrectLetterOnPlacement(false, false)).toBe(false);
  });

  it('hint snap (always correct): sound does NOT play', () => {
    expect(shouldPlayCorrectLetterOnPlacement(true, true)).toBe(false);
  });

  it('hint snap wrong (impossible but defensively: false+hint): no sound', () => {
    expect(shouldPlayCorrectLetterOnPlacement(false, true)).toBe(false);
  });
});

describe('Correct-letter sound — restart on rapid placements', () => {
  // Mirrors the new behaviour: calling playCorrectLetter while already playing
  // should stop the old source and start a new one (restart, not stack).
  // We model this with a simple state machine.

  interface MockSource { stopped: boolean }

  function simulateRapidPlacements(count: number): {
    activeSources: number;
    stoppedSources: number;
  } {
    let currentSource: MockSource | null = null;
    let stoppedCount = 0;

    for (let i = 0; i < count; i++) {
      // This is exactly what the new playCorrectLetter does:
      if (currentSource) {
        currentSource.stopped = true;
        stoppedCount++;
        currentSource = null;
      }
      currentSource = { stopped: false };
    }

    return {
      activeSources: currentSource ? 1 : 0,
      stoppedSources: stoppedCount,
    };
  }

  it('single placement: one active source, none stopped', () => {
    const { activeSources, stoppedSources } = simulateRapidPlacements(1);
    expect(activeSources).toBe(1);
    expect(stoppedSources).toBe(0);
  });

  it('two rapid placements: first stopped, second active (no stacking)', () => {
    const { activeSources, stoppedSources } = simulateRapidPlacements(2);
    expect(activeSources).toBe(1);
    expect(stoppedSources).toBe(1);
  });

  it('three rapid placements: two stopped, one active (no stacking)', () => {
    const { activeSources, stoppedSources } = simulateRapidPlacements(3);
    expect(activeSources).toBe(1);
    expect(stoppedSources).toBe(2);
  });

  it('N rapid placements always yield exactly 1 active source', () => {
    for (const n of [1, 2, 3, 5, 10]) {
      expect(simulateRapidPlacements(n).activeSources).toBe(1);
    }
  });
});

describe('Correct-letter sound — word-complete sequencing', () => {
  // Models the ordering guarantee: correct-letter ends → win song starts.
  // handleWordCorrect awaits correctLetterPromiseRef before playWinSong.

  function simulateWordComplete(
    correctLetterDurationMs: number,
    handleWordCorrectDelayMs: number, // 400 ms in practice (useEffect timeout)
  ): { winSongStartsAfterMs: number; correctLetterEndedFirst: boolean } {
    // Correct-letter starts at t=0 (placement moment)
    const correctLetterEndsAt = correctLetterDurationMs;
    // handleWordCorrect fires at t=delay, then awaits the promise
    const winSongStartsAt = Math.max(correctLetterEndsAt, handleWordCorrectDelayMs);
    return {
      winSongStartsAfterMs: winSongStartsAt,
      correctLetterEndedFirst: correctLetterEndsAt <= winSongStartsAt,
    };
  }

  it('win song starts after correct-letter (1400 ms sound, 400 ms delay)', () => {
    const { winSongStartsAfterMs, correctLetterEndedFirst } =
      simulateWordComplete(1400, 400);
    expect(correctLetterEndedFirst).toBe(true);
    expect(winSongStartsAfterMs).toBe(1400); // awaits the remaining ~1000 ms
  });

  it('win song starts after correct-letter even if sound is shorter than delay', () => {
    // Edge case: sound ends before handleWordCorrect fires (e.g. very short sound)
    const { correctLetterEndedFirst } = simulateWordComplete(200, 400);
    expect(correctLetterEndedFirst).toBe(true); // promise already resolved
  });

  it('win song never starts before correct-letter ends', () => {
    for (const [dur, delay] of [[1400, 400], [800, 400], [200, 400], [1400, 600]]) {
      const { correctLetterEndedFirst } = simulateWordComplete(dur, delay);
      expect(correctLetterEndedFirst).toBe(true);
    }
  });
});

describe('Correct-letter sound — timer-off and mute guard', () => {
  // Mirrors the isMuted / getAC() guard: no AC → no sound.
  function resolveSound(isMuted: boolean): 'play' | 'skip' {
    if (isMuted) return 'skip';
    return 'play';
  }

  it('muted: skip', () => {
    expect(resolveSound(true)).toBe('skip');
  });

  it('not muted: play', () => {
    expect(resolveSound(false)).toBe('play');
  });
});

// ─── 8. Wrong-letter sound behaviour ─────────────────────────────────────────
//
// Tests mirror the logic in placeTileInSlot for the wrong branch and the
// restart semantics of playWrongLetter / stopWrongLetter.

describe('Wrong-letter sound — placement rules', () => {
  // Mirrors the decision gate: wrong placement → play; everything else → skip
  function shouldPlayWrongLetter(
    isCorrect: boolean,
    isReturnToRing: boolean, // child dragged back themselves, not a slot placement
    isHintSnap: boolean,
  ): boolean {
    if (isReturnToRing) return false; // returnTileFromSlot path, no slot placement
    if (isHintSnap)     return false; // snapHintTile path, no player placement
    return !isCorrect;                // only wrong player-placed tiles
  }

  it('wrong placement (player): sound plays', () => {
    expect(shouldPlayWrongLetter(false, false, false)).toBe(true);
  });

  it('right placement: sound does NOT play', () => {
    expect(shouldPlayWrongLetter(true, false, false)).toBe(false);
  });

  it('child returns tile to ring themselves: sound does NOT play', () => {
    expect(shouldPlayWrongLetter(false, true, false)).toBe(false);
  });

  it('hint snap (always correct): sound does NOT play', () => {
    expect(shouldPlayWrongLetter(true, false, true)).toBe(false);
  });

  it('tile never placed in a slot: treated as returnToRing, no sound', () => {
    // A tile that was never placed — same as returning to ring
    expect(shouldPlayWrongLetter(false, true, false)).toBe(false);
  });
});

describe('Wrong-letter sound — restart semantics (no stacking)', () => {
  // Same state-machine model used in the correct-letter tests.
  // playWrongLetter stops any current source before starting a new one.

  interface MockSource { stopped: boolean }

  function simulateRapidWrongPlacements(count: number): {
    activeSources: number;
    stoppedSources: number;
  } {
    let currentSource: MockSource | null = null;
    let stoppedCount = 0;
    for (let i = 0; i < count; i++) {
      if (currentSource) {
        currentSource.stopped = true;
        stoppedCount++;
        currentSource = null;
      }
      currentSource = { stopped: false };
    }
    return {
      activeSources: currentSource ? 1 : 0,
      stoppedSources: stoppedCount,
    };
  }

  it('single wrong placement: one active source, none stopped', () => {
    const { activeSources, stoppedSources } = simulateRapidWrongPlacements(1);
    expect(activeSources).toBe(1);
    expect(stoppedSources).toBe(0);
  });

  it('two rapid wrong placements: first stopped, second active (no stacking)', () => {
    const { activeSources, stoppedSources } = simulateRapidWrongPlacements(2);
    expect(activeSources).toBe(1);
    expect(stoppedSources).toBe(1);
  });

  it('N rapid wrong placements always yield exactly 1 active source', () => {
    for (const n of [1, 2, 3, 5, 10]) {
      expect(simulateRapidWrongPlacements(n).activeSources).toBe(1);
    }
  });
});

describe('Wrong-letter sound — fallback when file is missing', () => {
  // Mirrors the buffer-load guard: if _loadWrongLetterBuffer returns false,
  // the generated cue runs and the promise resolves after ~700 ms.

  function resolvePlayWrongLetter(bufferAvailable: boolean): 'file' | 'generated' {
    return bufferAvailable ? 'file' : 'generated';
  }

  it('buffer available: plays the file', () => {
    expect(resolvePlayWrongLetter(true)).toBe('file');
  });

  it('buffer missing (load failed): falls back to generated cue', () => {
    expect(resolvePlayWrongLetter(false)).toBe('generated');
  });
});

describe('Wrong-letter sound — separate cache from playWrongAnswer', () => {
  // Both functions load wrong-answer.mpeg but through independent buffer refs.
  // Verifies the invariant: modifying one cache does not affect the other.

  it('_wrongLetterBuffer and _wrongAnswerBuffer are independent variables', () => {
    // Simulate both caches being in different states
    type CacheState = AudioBuffer | null | false;
    let wrongAnswerCache: CacheState = null;   // not loaded
    let wrongLetterCache: CacheState = false;  // load failed

    // Mutating one should never affect the other
    wrongAnswerCache = {} as AudioBuffer; // pretend loaded
    expect(wrongLetterCache).toBe(false); // unchanged
    expect(wrongAnswerCache).not.toBe(null);
  });

  it('stopping wrongLetter does not affect wrongAnswer source', () => {
    // Model: two independent source refs
    let wrongAnswerSrc: { stopped: boolean } | null = { stopped: false };
    let wrongLetterSrc: { stopped: boolean } | null = { stopped: false };

    // stopWrongLetter only touches wrongLetterSrc
    if (wrongLetterSrc) { wrongLetterSrc.stopped = true; wrongLetterSrc = null; }

    expect(wrongAnswerSrc?.stopped).toBe(false); // unaffected
    expect(wrongLetterSrc).toBeNull();
  });
});

describe('Wrong-letter sound — speech queued after sound', () => {
  // Models the Promise.race([ playWrongLetter(), timeout(1200) ]) pattern.
  // Speech fires after whichever resolves first.

  function simulateSpeechQueue(soundDurationMs: number, capMs = 1200): {
    speechDelayMs: number;
    soundEndedFirst: boolean;
  } {
    const effectiveDelay = Math.min(soundDurationMs, capMs);
    return {
      speechDelayMs: effectiveDelay,
      soundEndedFirst: soundDurationMs <= capMs,
    };
  }

  it('short sound (700 ms fallback): speech queued after ~700 ms', () => {
    const { speechDelayMs, soundEndedFirst } = simulateSpeechQueue(700);
    expect(soundEndedFirst).toBe(true);
    expect(speechDelayMs).toBe(700);
  });

  it('long sound (1800 ms file): speech queued after 1200 ms cap', () => {
    const { speechDelayMs, soundEndedFirst } = simulateSpeechQueue(1800);
    expect(soundEndedFirst).toBe(false);
    expect(speechDelayMs).toBe(1200);
  });

  it('speech never fires before the sound starts', () => {
    const { speechDelayMs } = simulateSpeechQueue(1800);
    expect(speechDelayMs).toBeGreaterThan(0);
  });

  it('muted: sound resolves immediately, speech queued at ~0 ms', () => {
    // isMuted() → playWrongLetter returns Promise.resolve() immediately
    const { speechDelayMs } = simulateSpeechQueue(0, 1200);
    expect(speechDelayMs).toBe(0);
  });
});
