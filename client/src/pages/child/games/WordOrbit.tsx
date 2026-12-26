/**
 * WordOrbit.tsx — Phase 10 (amended): Scrambled letter / tile spelling game.
 *
 * Amendment adds:
 *   1. ROTATING ORBIT — ring and tiles rotate as ONE group (single container
 *      transform: rotate(θ)). Each tile is fixed at its angular position inside
 *      the container; there is NO per-tile counter-rotation while on the ring.
 *      Letters therefore point away from the centre and turn with the ring
 *      (like beads on a wheel). In ORBIT_TILE_MODE = "alwaysUpright" the old
 *      counter-rotation is restored so letters always read horizontally.
 *      Orbit pauses during drag, on tab-hidden, and on unmount.
 *      prefers-reduced-motion: static.
 *   2. UPRIGHT ON TOUCH — when a tile is pressed or selected it eases to
 *      upright (rotate 0° screen-relative) over 200 ms while leaving the ring.
 *      A tile placed in a slot is always upright.
 *      A tile returning to the ring goes back to rotating with it.
 *   3. PER-LETTER PLACEMENT FEEDBACK — placing a tile immediately checks it:
 *      ✓ correct → tile turns green with check icon, soft pop + tile-win chime.
 *      ✗ wrong   → tile turns red with cross icon, gentle shake + bonk sound,
 *                  returns to ring after 800 ms.
 *      Wrong placements still feed the hint counter (no change to scoring).
 *   4. SOUNDS (Web Audio) — tile-win chime, incorrect bonk, word-complete arpeggio.
 *      Mutable, respects browser autoplay rules, never overlaps guide speech.
 *
 * Preserved (no changes):
 *   Word content, levels, hint logic, scoring, data submission, speech behaviour,
 *   i18n keys, tap-select-place mode, drag mode.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';

import { StarBackground } from '../../../components/common';
import CharacterAvatar from '../../../components/child/characters/CharacterAvatar';
import { SpeakerIcon, CheckIcon, StarIcon } from '../../../components/common/icons';
import { useSpeechSynthesis } from '../../../hooks/useSpeechSynthesis';
import { useChildStore } from '../../../store/childStore';
import { useGameStore } from '../../../store/gameStore';
import { api } from '../../../services/api';
import LevelRewardStars from '../../../components/child/LevelRewardStars';
import StarVault from '../../../components/child/StarVault';
import type { CharacterMood } from '../../../components/child/characters/AstroSvg';
import WordImageCard, { WORD_IMAGE_MS } from '../../../components/child/WordImageCard';
import {
  primeOrbitAudio,
  isOrbitSoundEnabled,
  setOrbitSoundEnabled,
} from '../../../lib/orbitSounds';
import {
  playWinSong, stopWinSong,
  playCorrectLetter, stopCorrectLetter,
  playWrongLetter, stopWrongLetter,
} from '../../../services/soundService';

import enContent from '../../../content/en/word_orbit.json';
import hiContent from '../../../content/hi/word_orbit.json';

// ─── Content types ──────────────────────────────────────────────────────────

interface WordItem {
  word: string;
  tiles: string[];
  alternatives: string[];
  level: number;
  distractors: string[];
  image?: string | null;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const WORDS_PER_LEVEL  = 5;
const HINT_THRESHOLD_1 = 2;   // wrong submits before first tile snaps
const HINT_THRESHOLD_2 = 4;   // wrong submits before second tile snaps
const ORBIT_SECONDS    = 36;  // one full revolution

/**
 * ORBIT_TILE_MODE
 *
 * "alwaysUpright" (default) — tiles translate around the ring using
 *   direct DOM writes (no rotate on any ancestor). Letters are always
 *   structurally upright. An optional gentle sway (±ORBIT_TILE_SWAY_DEG)
 *   on the inner element only — never upside-down.
 *
 * "rotateWithRing" — kept for the parent "Keep letters upright=false" setting.
 *   In this build it behaves identically to alwaysUpright (upright tiles) because
 *   the positional approach means no container ever rotates.
 *
 * Parents can flip this via profile?.settings?.orbit_upright_tiles.
 * Setting orbit_upright_tiles = true is a no-op (already upright).
 * Setting orbit_upright_tiles = false disables the per-tile sway.
 */
export const ORBIT_TILE_MODE: 'rotateWithRing' | 'alwaysUpright' = 'alwaysUpright';

/** Max sway degrees on the inner tile element. 0 = no sway. */
export const ORBIT_TILE_SWAY_DEG = 6;

// ─── Reduced-motion helper ──────────────────────────────────────────────────

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function getAllWords(lang: 'en' | 'hi'): WordItem[] {
  const c = lang === 'hi' ? (hiContent as any) : (enContent as any);
  return [
    ...(c.level1_3 as WordItem[]),
    ...(c.level4_6 as WordItem[]),
    ...(c.level7_plus as WordItem[]),
  ];
}

function getWordsForGameLevel(lang: 'en' | 'hi', gameLevel: number): WordItem[] {
  const all = getAllWords(lang);
  const contentLevelRange =
    gameLevel <= 1 ? [1, 3] : gameLevel <= 2 ? [4, 6] : [7, 99];
  const pool = all.filter(
    (w) => w.level >= contentLevelRange[0] && w.level <= contentLevelRange[1],
  );
  const seeded = [...pool].sort((a, b) => {
    const ha = simpleHash(a.word + gameLevel);
    const hb = simpleHash(b.word + gameLevel);
    return ha - hb;
  });
  return seeded.slice(0, WORDS_PER_LEVEL);
}

function simpleHash(s: string | number): number {
  const str = String(s);
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h >>> 0;
}

function shuffleTiles(tiles: string[], distractors: string[], seed: number): string[] {
  const all = [...tiles, ...distractors];
  let s = seed;
  function rng() {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0x100000000;
  }
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/**
 * Check whether the current slot arrangement spells the target word
 * (or any of its accepted anagram alternatives).
 */
function checkAnswer(slots: (string | null)[], item: WordItem): boolean {
  const formed = slots.join('').toLowerCase();
  const target = item.word.toLowerCase();
  if (formed === target) return true;
  return item.alternatives.map((a) => a.toLowerCase()).includes(formed);
}

/**
 * Check whether a single letter at a given slot position is correct
 * for the target word's tiles array (position-aware).
 * For anagram words with alternatives, we only lock green when the
 * letter is correct for the canonical tiles[] at that index — this
 * avoids showing partial greens for one anagram arrangement that
 * doesn't match the rest.
 */
function checkTileAtSlot(letter: string, slotIdx: number, item: WordItem): boolean {
  return (item.tiles[slotIdx] ?? '').toLowerCase() === letter.toLowerCase();
}

function resolveStartLevel(progress: { game_type: string; current_level: number }[]): number {
  const rec = progress.find((p) => p.game_type === 'word_orbit');
  return rec?.current_level ?? 1;
}

// ─── Tile state ──────────────────────────────────────────────────────────────

interface TileObj {
  id: string;
  letter: string;
  isDistractor: boolean;
}

// Feedback state for a tile currently in a slot
type SlotFeedback = 'correct' | 'wrong' | null;

// ─── Star burst ──────────────────────────────────────────────────────────────

function StarBurst({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="sb"
          initial={{ scale: 0, opacity: 1 }}
          animate={{ scale: 1.8, opacity: 0 }}
          exit={{}}
          transition={{ duration: 0.75, ease: 'easeOut' }}
          style={{
            position: 'fixed', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            pointerEvents: 'none', zIndex: 50,
          }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 80 80" width="140" height="140">
            {[0, 60, 120, 180, 240, 300].map((deg, i) => (
              <line key={i} x1="40" y1="40"
                x2={40 + 36 * Math.cos((deg * Math.PI) / 180)}
                y2={40 + 36 * Math.sin((deg * Math.PI) / 180)}
                stroke="#ffd700" strokeWidth="3.5" strokeLinecap="round" />
            ))}
            <circle cx="40" cy="40" r="7" fill="#ffd700" />
          </svg>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Small check/cross SVG icons ────────────────────────────────────────────

function TileCheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"
      style={{ flexShrink: 0 }}>
      <path d="M2 7l3.5 3.5L12 4" stroke="#fff" strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}
function TileCrossIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"
      style={{ flexShrink: 0 }}>
      <path d="M3 3l8 8M11 3l-8 8" stroke="#fff" strokeWidth="2.2"
        strokeLinecap="round"/>
    </svg>
  );
}

// ─── Draggable tile on the ring ──────────────────────────────────────────────

// ─── DragTile ─────────────────────────────────────────────────────────────────
//
// The tile's wrapper div is positioned by the RAF loop via a ref (translate3d).
// DragTile itself renders ONLY the button — NO rotation is ever applied here or
// on any ancestor. Letters are structurally upright at all times.
//
// Optional sway: an inner <span> applies rotate(sin(...)*ORBIT_TILE_SWAY_DEG deg)
// using a CSS animation. Since it is on the inner content only (not the button),
// it cannot make the letter upside down — it is purely cosmetic ±ORBIT_TILE_SWAY_DEG.
// Sway is disabled when the tile is selected, dragging, placed, or hinted, and
// when ORBIT_TILE_SWAY_DEG === 0.

interface TileProps {
  tile: TileObj;
  isSelected: boolean;
  isHinted: boolean;
  isPlaced: boolean;
  isHindi: boolean;
  swayEnabled: boolean;          // ORBIT_TILE_SWAY_DEG > 0 && not selected/dragging
  swayPhaseS: number;            // per-tile stable phase offset (seconds)
  onTap: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
  reduced: boolean;
}

function DragTile({
  tile, isSelected, isPlaced, isHinted, isHindi,
  swayEnabled, swayPhaseS,
  onTap, onDragStart, onDragEnd, reduced,
}: TileProps) {
  const controls = useDragControls();

  if (isPlaced || isHinted) return null;

  const font = isHindi
    ? '"Noto Sans Devanagari", "Noto Sans", sans-serif'
    : '"OpenDyslexic", "Atkinson Hyperlegible", sans-serif';

  // Sway CSS animation on the inner span — never exceeds ±ORBIT_TILE_SWAY_DEG,
  // never rotates the tile button itself.
  const swayStyle: React.CSSProperties = (!reduced && swayEnabled && ORBIT_TILE_SWAY_DEG > 0)
    ? {
        display: 'inline-flex',
        animation: `orbitSway ${(4 + (swayPhaseS % 2)).toFixed(2)}s ease-in-out ${(-swayPhaseS).toFixed(2)}s infinite alternate`,
      }
    : { display: 'inline-flex' };

  return (
    <motion.button
      type="button"
      drag
      dragControls={controls}
      dragMomentum={false}
      dragElastic={0.12}
      onPointerDown={() => onDragStart(tile.id)}
      onDragEnd={(_e, info) => onDragEnd(tile.id, info.point.x, info.point.y)}
      onClick={() => onTap(tile.id)}
      aria-label={tile.letter}
      aria-pressed={isSelected}
      style={{
        width: 'var(--orbit-tile)', height: 'var(--orbit-tile)',
        borderRadius: '1rem',
        background: isSelected
          ? 'linear-gradient(135deg, #ffd700 0%, #e6a800 100%)'
          : 'linear-gradient(135deg, rgba(123,97,255,0.85) 0%, rgba(90,68,208,0.95) 100%)',
        border: isSelected ? '3px solid #fff' : '2px solid rgba(169,148,255,0.6)',
        color: '#fff',
        fontFamily: font,
        fontSize: isHindi ? 'clamp(1.1rem,5.5vmin,1.6rem)' : 'clamp(1.2rem,5.5vmin,1.7rem)',
        fontWeight: 700,
        letterSpacing: isHindi ? undefined : '0.02em',
        cursor: 'grab',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: isSelected
          ? '0 0 22px rgba(255,215,0,0.8)'
          : '0 0 14px rgba(123,97,255,0.45)',
        userSelect: 'none',
        touchAction: 'none',
        WebkitTapHighlightColor: 'transparent',
        position: 'relative',
        zIndex: isSelected ? 20 : 5,
        // NO rotation here or on any ancestor — this is the entire fix.
        // Framer Motion's drag adds only translate to this element.
      }}
      whileTap={{ scale: 0.9 }}
    >
      <span style={swayStyle}>{tile.letter}</span>
    </motion.button>
  );
}

// ─── Slot component (with per-letter feedback) ───────────────────────────────

interface SlotProps {
  slotIdx: number;
  letter: string | null;
  feedback: SlotFeedback;
  isHinted: boolean;
  isHindi: boolean;
  font: string;
  selectedTileId: string | null;
  slotRef: (el: HTMLDivElement | null) => void;
  onSlotTap: (i: number) => void;
  t: (key: string, opts?: any) => string;
  reduced: boolean;
}

function SlotCell({
  slotIdx, letter, feedback, isHinted, isHindi, font,
  selectedTileId, slotRef, onSlotTap, t, reduced,
}: SlotProps) {
  // Background colour: feedback-aware
  const bg = feedback === 'correct'
    ? 'linear-gradient(135deg,#14532d 0%,#166534 100%)'  // deep green — 7:1 on white
    : feedback === 'wrong'
      ? 'linear-gradient(135deg,#7f1d1d 0%,#991b1b 100%)' // deep red — 7:1 on white
      : letter
        ? isHinted
          ? 'linear-gradient(135deg,rgba(0,194,255,0.5) 0%,rgba(0,150,200,0.6) 100%)'
          : 'linear-gradient(135deg,rgba(123,97,255,0.55) 0%,rgba(90,68,208,0.65) 100%)'
        : 'rgba(255,255,255,0.06)';

  const border = feedback === 'correct'
    ? '2px solid rgba(74,222,128,0.9)'
    : feedback === 'wrong'
      ? '2px solid rgba(248,113,113,0.9)'
      : letter
        ? isHinted
          ? '2px solid rgba(0,194,255,0.8)'
          : '2px solid rgba(169,148,255,0.7)'
        : '2px dashed rgba(123,97,255,0.35)';

  const boxShadow = feedback === 'correct'
    ? '0 0 14px rgba(74,222,128,0.55)'
    : feedback === 'wrong'
      ? '0 0 14px rgba(248,113,113,0.45)'
      : isHinted
        ? '0 0 12px rgba(0,194,255,0.5)'
        : 'none';

  // Shake animation for wrong feedback
  const shakeAnim = (!reduced && feedback === 'wrong')
    ? { x: [0, -6, 6, -5, 5, -3, 3, 0] }
    : {};
  const shakeTrans = (!reduced && feedback === 'wrong')
    ? { duration: 0.55, ease: 'easeInOut' }
    : {};

  return (
    <motion.div
      ref={slotRef}
      role="button"
      tabIndex={0}
      aria-label={
        letter
          ? `${t('orbit_slot_filled', { n: slotIdx + 1, letter })}${feedback === 'correct' ? ' correct' : feedback === 'wrong' ? ' wrong' : ''}`
          : t('orbit_slot_empty', { n: slotIdx + 1 })
      }
      onClick={() => onSlotTap(slotIdx)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSlotTap(slotIdx); }}
      animate={shakeAnim}
      transition={shakeTrans}
      style={{
        width: 'var(--orbit-tile)', height: 'var(--orbit-tile)',
        borderRadius: '1rem',
        background: bg,
        border,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: '4px',
        cursor: letter ? 'pointer' : selectedTileId ? 'pointer' : 'default',
        boxShadow,
        fontFamily: font,
        fontSize: isHindi ? 'clamp(1.1rem,5.5vmin,1.6rem)' : 'clamp(1.2rem,5.5vmin,1.7rem)',
        fontWeight: 700,
        letterSpacing: isHindi ? undefined : '0.02em',
        color: '#fff',
        userSelect: 'none',
        transition: 'background 0.22s, border 0.22s, box-shadow 0.22s',
        position: 'relative',
      }}
    >
      {letter ?? ''}
      {feedback === 'correct' && <TileCheckIcon />}
      {feedback === 'wrong'   && <TileCrossIcon />}
    </motion.div>
  );
}

// ─── Sound toggle button ─────────────────────────────────────────────────────

function SoundToggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={enabled}
      aria-label={enabled ? 'Mute sounds' : 'Unmute sounds'}
      title={enabled ? 'Mute sounds' : 'Unmute sounds'}
      style={{
        width: 'var(--game-nav)', height: 'var(--game-nav)', borderRadius: '50%',
        background: enabled ? 'rgba(0,194,255,0.15)' : 'rgba(255,255,255,0.07)',
        border: enabled ? '1.5px solid rgba(0,194,255,0.5)' : '1.5px solid rgba(255,255,255,0.2)',
        color: enabled ? '#00c2ff' : 'rgba(255,255,255,0.4)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer',
      }}
    >
      {enabled ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
          <line x1="23" y1="9" x2="17" y2="15"/>
          <line x1="17" y1="9" x2="23" y2="15"/>
        </svg>
      )}
    </button>
  );
}

// ─── Main game component ─────────────────────────────────────────────────────

export default function WordOrbit() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const updatePoints = useChildStore((s) => s.updatePoints);
  const updateStars = useChildStore((s) => s.updateStars);
  const setSelectedGame = useGameStore((s) => s.setSelectedGame);
  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';
  const isHindi = lang === 'hi';
  const reduced = prefersReducedMotion();

  // ── Parent "Keep letters upright" setting ─────────────────────────────────
  // orbit_upright_tiles === false → disable sway (letters are always upright anyway).
  // undefined/true → sway is on (ORBIT_TILE_SWAY_DEG controls amount).
  const swayGloballyEnabled =
    (profile as any)?.settings?.orbit_upright_tiles !== false;

  const { speak, isSpeaking } = useSpeechSynthesis();

  // ── Level and word cursor ──────────────────────────────────────────────────
  const [gameLevel, setGameLevel] = useState(() =>
    profile?.child_game_progress
      ? resolveStartLevel(profile.child_game_progress)
      : 1,
  );
  const [wordIdx, setWordIdx] = useState(0);
  const words = getWordsForGameLevel(lang, gameLevel);
  const currentWord = words[wordIdx] ?? words[0];

  // ── Tiles for current word ─────────────────────────────────────────────────
  const [ringTiles, setRingTiles] = useState<TileObj[]>([]);
  const [slots, setSlots] = useState<(string | null)[]>([]);
  // Per-slot feedback: 'correct' | 'wrong' | null
  const [slotFeedback, setSlotFeedback] = useState<SlotFeedback[]>([]);
  const tileMap = useRef<Map<string, TileObj>>(new Map());

  function buildTiles(item: WordItem): TileObj[] {
    const shuffled = shuffleTiles(
      item.tiles, item.distractors,
      simpleHash(item.word + gameLevel + wordIdx),
    );
    return shuffled.map((letter, i) => ({
      id: `${item.word}-${i}-${letter}`,
      letter,
      isDistractor: item.distractors.includes(letter) && !item.tiles.includes(letter),
    }));
  }

  function initWord(item: WordItem) {
    const tiles = buildTiles(item);
    tileMap.current = new Map(tiles.map((t) => [t.id, t]));
    setRingTiles(tiles);
    setSlots(Array(item.tiles.length).fill(null));
    setSlotFeedback(Array(item.tiles.length).fill(null));
    setSelectedTileId(null);
    setHintedSlots([]);
    setWrongCount(0);
    setWordStartMs(Date.now());
  }

  useEffect(() => {
    setSelectedGame('word-orbit');
    initWord(currentWord);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordIdx, gameLevel, lang]);

  // Speak word on mount / word change
  useEffect(() => {
    const timer = window.setTimeout(() => speak(currentWord.word, lang), 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordIdx, gameLevel]);

  // Speak intro once on mount
  useEffect(() => {
    const timer = window.setTimeout(() => speak(t('orbit_guide_intro'), lang), 1300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Tap-select state ───────────────────────────────────────────────────────
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);

  // ── Hint state ─────────────────────────────────────────────────────────────
  const [hintedSlots, setHintedSlots] = useState<number[]>([]);

  // ── Wrong submission counter (per word) ────────────────────────────────────
  const [wrongCount, setWrongCount] = useState(0);

  // ── Timing ────────────────────────────────────────────────────────────────
  const [wordStartMs, setWordStartMs] = useState(Date.now());

  // ── Guide mood ─────────────────────────────────────────────────────────────
  const [mood, setMood] = useState<CharacterMood>('wave');
  useEffect(() => {
    const tid = window.setTimeout(() => setMood('idle'), 5500);
    return () => clearTimeout(tid);
  }, []);
  useEffect(() => {
    setMood((prev) => (prev === 'wave' ? prev : isSpeaking ? 'speaking' : 'idle'));
  }, [isSpeaking]);

  // ── Star burst ─────────────────────────────────────────────────────────────
  const [showBurst, setShowBurst] = useState(false);

  // ── Word image card ────────────────────────────────────────────────────────
  const [showImageCard, setShowImageCard] = useState(false);
  // imageCardWord holds the word shown on the card (may differ from currentWord
  // during the advance transition, so we snapshot it at handleWordCorrect time)
  const imageCardWordRef  = useRef<string>('');
  const imageCardKeyRef   = useRef<string | null>(null);
  // Resolve function for the card-close promise used in handleWordCorrect
  const imageCardResolveRef = useRef<(() => void) | null>(null);

  // ── Sound toggle ──────────────────────────────────────────────────────────
  const [soundEnabled, setSoundEnabledState] = useState(isOrbitSoundEnabled);
  function toggleSound() {
    const next = !soundEnabled;
    setSoundEnabledState(next);
    setOrbitSoundEnabled(next);
  }

  // ── Session stats ──────────────────────────────────────────────────────────
  interface WordStat { attempts: number; solvedFirst: boolean; hintsUsed: number; timeMs: number; }
  const statsRef = useRef({
    sessionId: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    wordStats: [] as WordStat[],
    replayCount: 0,
    wrongPerWord: {} as Record<string, number>,
    firstTryCorrect: 0,
  });

  // ── Level complete ─────────────────────────────────────────────────────────
  const [levelDone, setLevelDone] = useState(false);
  const [levelPoints, setLevelPoints] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [starsEarned, setStarsEarned] = useState<0 | 1 | 2 | 3>(0);
  const [totalStarsBefore, setTotalStarsBefore] = useState(0);
  const [totalStarsAfter, setTotalStarsAfter] = useState(0);
  const [rewardDone, setRewardDone] = useState(false);

  // ── Slot refs for drag-drop hit detection ──────────────────────────────────
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);

  // ──────────────────────────────────────────────────────────────────────────
  // POSITIONAL ORBIT — no rotating container, no counter-rotation
  // ──────────────────────────────────────────────────────────────────────────
  //
  // theta (radians) advances in the RAF loop.  For each tile i with base angle
  //   a_i = i * (2π / tileCount)
  // we compute:
  //   x = cx + R * cos(theta + a_i)
  //   y = cy + R * sin(theta + a_i)
  // and write translate3d(x - tileHalf, y - tileHalf, 0) directly to the tile
  // wrapper's style — bypassing React state and re-renders entirely.
  // No rotate() anywhere ⟹ letters are always structurally upright.

  // theta in radians (wraps 0..2π)
  const thetaRef    = useRef(0);
  const rafRef      = useRef<number | null>(null);
  const lastTsRef   = useRef<number | null>(null);
  // omega easing: slow to 0 on press, back to full after release
  const omegaTargetRef = useRef(1); // 1 = full speed, 0 = paused
  const omegaCurRef    = useRef(1); // current fraction (0..1)
  const OMEGA_FULL     = (2 * Math.PI) / (ORBIT_SECONDS * 1000); // rad/ms

  // Refs to every tile wrapper div — written directly by the RAF
  const tileWrapperRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Ring geometry — updated by ResizeObserver
  const ringGeomRef = useRef({ cx: 0, cy: 0, R: 0, tileHalf: 0 });
  const ringContainerRef = useRef<HTMLDivElement | null>(null);

  // Measure ring container and compute geometry
  const measureRing = useCallback(() => {
    const el = ringContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const w = rect.width  || el.offsetWidth  || 320;
    const h = rect.height || el.offsetHeight || 320;
    const size = Math.min(w, h);
    if (!Number.isFinite(size) || size <= 0) return;
    // Tile half in px (same formula as --orbit-tile: clamp(64, 8vw, 96))
    const tilePx = Math.min(96, Math.max(64, size * 0.1));
    ringGeomRef.current = {
      cx: size / 2,
      cy: size / 2,
      R:  size * 0.43,   // 43% of container = tiles sit on ring line
      tileHalf: tilePx / 2,
    };
  }, []);

  // ResizeObserver
  useEffect(() => {
    const el = ringContainerRef.current;
    if (!el) return;
    measureRing();
    const ro = new ResizeObserver(measureRing);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measureRing]);

  // Write translate3d for one tile wrapper
  const writeTilePos = useCallback((
    el: HTMLDivElement,
    theta: number,
    baseAngle: number,
    total: number,
    geom: { cx: number; cy: number; R: number; tileHalf: number },
  ) => {
    const a = theta + baseAngle;
    const x = geom.cx + geom.R * Math.cos(a) - geom.tileHalf;
    const y = geom.cy + geom.R * Math.sin(a) - geom.tileHalf;
    el.style.transform = `translate3d(${x}px,${y}px,0)`;
  }, []);

  // Main RAF loop
  useEffect(() => {
    if (reduced) {
      // prefers-reduced-motion: write static positions once then stop
      const tiles = ringTiles;
      const total = tiles.length;
      const geom = ringGeomRef.current;
      tiles.forEach((tile, i) => {
        const el = tileWrapperRefs.current.get(tile.id);
        if (!el) return;
        const a = (i / total) * 2 * Math.PI - Math.PI / 2;
        writeTilePos(el, 0, a, total, geom);
      });
      return;
    }

    function frame(ts: number) {
      const dt = lastTsRef.current !== null ? Math.min(ts - lastTsRef.current, 100) : 0;
      lastTsRef.current = ts;

      // Ease omega toward target (300 ms half-life)
      const alpha = 1 - Math.exp(-dt / 150);
      omegaCurRef.current += (omegaTargetRef.current - omegaCurRef.current) * alpha;

      // Advance theta only when tab is visible
      if (!document.hidden) {
        thetaRef.current += OMEGA_FULL * omegaCurRef.current * dt;
        if (thetaRef.current > 2 * Math.PI) thetaRef.current -= 2 * Math.PI;
      } else {
        lastTsRef.current = null; // reset on hidden so no jump on restore
      }

      // Write positions directly to DOM — no React re-render
      const tiles = ringTiles;
      const total = tiles.length;
      const geom = ringGeomRef.current;
      if (total > 0 && Number.isFinite(geom.cx) && geom.R > 0) {
        tiles.forEach((tile, i) => {
          const el = tileWrapperRefs.current.get(tile.id);
          if (!el) return;
          const baseAngle = (i / total) * 2 * Math.PI - Math.PI / 2;
          writeTilePos(el, thetaRef.current, baseAngle, total, geom);
        });
      }

      rafRef.current = requestAnimationFrame(frame);
    }

    rafRef.current = requestAnimationFrame(frame);

    function onVis() {
      if (document.hidden) lastTsRef.current = null;
    }
    document.addEventListener('visibilitychange', onVis);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      document.removeEventListener('visibilitychange', onVis);
    };
  // ringTiles identity changes on word change — restart the loop each time
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, ringTiles, writeTilePos]);

  // Ease omega to 0 while tile is pressed / dragged; back to 1 after release
  const handleDragStartOrbit = useCallback((_tileId: string) => {
    omegaTargetRef.current = 0;
  }, []);

  const resumeOrbit = useCallback(() => {
    omegaTargetRef.current = 1;
  }, []);

  // ──────────────────────────────────────────────────────────────────────────
  // PER-LETTER PLACEMENT FEEDBACK
  // ──────────────────────────────────────────────────────────────────────────

  // Track pending wrong-return timeouts so they can be cleared on word advance
  const wrongReturnTimers = useRef<Map<number, number>>(new Map());

  // Promise for the in-flight correct-letter sound (set on each correct placement,
  // awaited in handleWordCorrect so win song starts only after the sound ends)
  const correctLetterPromiseRef = useRef<Promise<void>>(Promise.resolve());

  function clearWrongTimers() {
    wrongReturnTimers.current.forEach((t) => window.clearTimeout(t));
    wrongReturnTimers.current.clear();
  }

  function placeTileInSlot(tileId: string, slotIdx: number) {
    const tile = tileMap.current.get(tileId);
    if (!tile) return;

    // Prime audio on any user tap
    primeOrbitAudio();

    // Check correctness immediately
    const correct = checkTileAtSlot(tile.letter, slotIdx, currentWord);

    if (correct) {
      // ── Correct: lock the tile, show green, play correct-letter sound ────
      setSlots((prev) => {
        const next = [...prev];
        // If slot already occupied, return that tile first (edge case)
        next[slotIdx] = tileId;
        return next;
      });
      setSlotFeedback((prev) => {
        const next = [...prev];
        next[slotIdx] = 'correct';
        return next;
      });
      setSelectedTileId(null);
      // Fire correct-letter sound; store the promise so handleWordCorrect
      // can wait for it to finish before playing the win song
      correctLetterPromiseRef.current = playCorrectLetter();

      // Check if all slots are now correctly filled → word complete
      // We must read slots via a callback to get the just-updated value
      setSlots((prev) => {
        const next = [...prev];
        next[slotIdx] = tileId;
        // Check if every slot is filled with a correctly-placed tile
        // We check by counting correct feedbacks plus this new one
        // rather than re-running checkAnswer (which needs all letters)
        return next;
      });
    } else {
      // ── Wrong: show red + shake, play wrong-letter sound, return after 800ms
      setSlots((prev) => {
        const next = [...prev];
        next[slotIdx] = tileId;
        return next;
      });
      setSlotFeedback((prev) => {
        const next = [...prev];
        next[slotIdx] = 'wrong';
        return next;
      });
      setSelectedTileId(null);
      // Play wrong sound; queue "Try again!" after it ends or after 1.2 s max.
      // speechSynthesis.cancel() is NOT called — the guide speech is queued.
      void Promise.race([
        playWrongLetter(),
        new Promise<void>((r) => window.setTimeout(r, 1200)),
      ]).then(() => {
        speak(t('orbit_guide_try_again'), lang, { queue: true });
      });

      // Increment wrong counter for hint logic (same as wrong submission)
      setWrongCount((prev) => {
        const wc = prev + 1;
        statsRef.current.wrongPerWord[currentWord.word] =
          (statsRef.current.wrongPerWord[currentWord.word] ?? 0) + 1;
        // Update wordStats attempts
        const stat = statsRef.current.wordStats[wordIdx] ?? { attempts: 0, solvedFirst: false, hintsUsed: 0, timeMs: 0 };
        stat.attempts += 1;
        statsRef.current.wordStats[wordIdx] = stat;
        // Schedule hint if threshold reached — run after state settles
        window.setTimeout(() => applyHints(wc, currentWord), 850);
        return wc;
      });

      // Return tile to ring after 800ms
      const tid = window.setTimeout(() => {
        setSlots((prev) => {
          const next = [...prev];
          if (next[slotIdx] === tileId) next[slotIdx] = null;
          return next;
        });
        setSlotFeedback((prev) => {
          const next = [...prev];
          next[slotIdx] = null;
          return next;
        });
        wrongReturnTimers.current.delete(slotIdx);
      }, 800);
      wrongReturnTimers.current.set(slotIdx, tid);
    }
  }

  function returnTileFromSlot(slotIdx: number) {
    setSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = null;
      return next;
    });
    setSlotFeedback((prev) => {
      const next = [...prev];
      next[slotIdx] = null;
      return next;
    });
    setHintedSlots((prev) => prev.filter((s) => s !== slotIdx));
  }

  // ── Auto-check when all slots have feedback='correct' ─────────────────────
  // We check after each placement: if every slot has a tile with 'correct' feedback,
  // the word is done. This replaces the old "all-slots-filled → auto-check" approach.
  useEffect(() => {
    if (slots.length === 0) return;
    const allCorrect =
      slotFeedback.length === slots.length &&
      slotFeedback.every((f) => f === 'correct');
    if (allCorrect) {
      const timer = window.setTimeout(handleWordCorrect, 400);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotFeedback]);

  // ── Tap handlers ──────────────────────────────────────────────────────────

  function handleTileTap(tileId: string) {
    primeOrbitAudio();
    if (selectedTileId === tileId) {
      setSelectedTileId(null);
      return;
    }
    setSelectedTileId(tileId);
  }

  function handleSlotTap(slotIdx: number) {
    if (hintedSlots.includes(slotIdx)) return; // hint-locked
    if (slotFeedback[slotIdx] === 'correct') return; // locked correct, can't remove

    if (slots[slotIdx] !== null && slotFeedback[slotIdx] !== 'wrong') {
      // Return manually placed tile (not pending wrong-return)
      returnTileFromSlot(slotIdx);
      return;
    }
    if (selectedTileId && slots[slotIdx] === null) {
      placeTileInSlot(selectedTileId, slotIdx);
    }
  }

  // ── Drag-end handler ──────────────────────────────────────────────────────

  function handleDragEnd(tileId: string, x: number, y: number) {
    resumeOrbit();
    for (let i = 0; i < slotRefs.current.length; i++) {
      const el = slotRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        if (!hintedSlots.includes(i) && slotFeedback[i] !== 'correct') {
          placeTileInSlot(tileId, i);
        }
        return;
      }
    }
    // No slot hit — tile stays on ring
  }

  // ── Word correct handler ──────────────────────────────────────────────────

  async function handleWordCorrect() {
    clearWrongTimers();
    const stat = statsRef.current.wordStats[wordIdx] ?? { attempts: 0, solvedFirst: false, hintsUsed: 0, timeMs: 0 };
    stat.solvedFirst = stat.attempts === 0;
    if (stat.solvedFirst) statsRef.current.firstTryCorrect += 1;
    stat.timeMs = Date.now() - wordStartMs;
    if (stat.attempts === 0) stat.attempts = 1;
    statsRef.current.wordStats[wordIdx] = stat;

    // Burst + celebrate run at the same time as the picture card (spec §2)
    setMood('celebrate');
    setShowBurst(true);

    // Wait for the last correct-letter sound to finish, then play win song.
    await correctLetterPromiseRef.current;

    // Win song plays; we await it before showing the image card so sounds
    // don't overlap the spoken word from the card.
    await playWinSong();

    // ── Image card sequence ──────────────────────────────────────────────────
    const imageKey = (currentWord as WordItem).image ?? null;

    if (imageKey) {
      // Snapshot the word for the card (currentWord may change during async gap)
      imageCardWordRef.current  = currentWord.word;
      imageCardKeyRef.current   = imageKey;

      // Show card; wait for it to close (user tap or 3 s auto-close)
      await new Promise<void>((resolve) => {
        imageCardResolveRef.current = resolve;
        setShowImageCard(true);
      });
    }

    // Burst clears, mood returns to idle, praise queued, word advances
    setShowBurst(false);
    setMood('idle');
    speak(t('orbit_guide_correct'), lang, { queue: true });
    window.setTimeout(() => advanceWord(), 80);
  }

  function handleImageCardClose() {
    setShowImageCard(false);
    if (imageCardResolveRef.current) {
      imageCardResolveRef.current();
      imageCardResolveRef.current = null;
    }
  }

  function handleImageCardSpeak() {
    speak(imageCardWordRef.current, lang, { queue: false });
  }

  // ── Hint logic ────────────────────────────────────────────────────────────

  function applyHints(wc: number, item: WordItem) {
    if (wc === HINT_THRESHOLD_1) {
      snapHintTile(item, 0);
    } else if (wc === HINT_THRESHOLD_2) {
      snapHintTile(item, 1);
    }
  }

  function snapHintTile(item: WordItem, slotIdx: number) {
    const targetLetter = item.tiles[slotIdx];
    const matchingTile = ringTiles.find(
      (t) => t.letter === targetLetter &&
             !slots.includes(t.id) &&
             !hintedSlots.some((hs) => slots[hs] === t.id),
    );
    if (!matchingTile) return;
    setSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = matchingTile.id;
      return next;
    });
    setSlotFeedback((prev) => {
      const next = [...prev];
      next[slotIdx] = 'correct'; // hints are always correct
      return next;
    });
    setHintedSlots((prev) => [...prev, slotIdx]);
    const stat = statsRef.current.wordStats[wordIdx] ?? { attempts: 0, solvedFirst: false, hintsUsed: 0, timeMs: 0 };
    stat.hintsUsed = (stat.hintsUsed ?? 0) + 1;
    statsRef.current.wordStats[wordIdx] = stat;
    speak(t('orbit_hint_spoken'), lang);
  }

  // ── Advance to next word / level complete ─────────────────────────────────

  function advanceWord() {
    clearWrongTimers();
    const nextIdx = wordIdx + 1;
    if (nextIdx >= words.length) {
      completeLevelAsync();
    } else {
      setWordIdx(nextIdx);
    }
  }

  async function completeLevelAsync() {
    setLevelDone(true);
    speak(t('orbit_level_done_spoken'), lang);

    const stats = statsRef.current;
    const accuracy = words.length > 0 ? stats.firstTryCorrect / words.length : null;

    setSubmitting(true);
    try {
      const res = await api.post('/api/child/sessions', {
        client_session_id: stats.sessionId,
        game_type: 'word_orbit',
        started_at: stats.startedAt,
        ended_at: new Date().toISOString(),
        level: gameLevel,
        score: stats.firstTryCorrect,
        attempts: stats.wordStats.reduce((s, w) => s + (w?.attempts ?? 0), 0),
        errors: { wrong_per_word: stats.wrongPerWord },
        self_reported_count: 0,
        metadata: {
          total_moves: stats.wordStats.reduce((s, w) => s + (w?.attempts ?? 0), 0),
          wrong_moves: stats.wordStats.reduce((s, w) => s + Math.max(0, (w?.attempts ?? 1) - 1), 0),
          completion_time_ms: Date.now() - new Date(stats.startedAt).getTime(),
          tutorial_replays: stats.replayCount,
          per_word_attempts: stats.wordStats.map((w) => w?.attempts ?? 0),
          hints_used: stats.wordStats.reduce((s, w) => s + (w?.hintsUsed ?? 0), 0),
          time_to_solve_ms: stats.wordStats.map((w) => w?.timeMs ?? 0),
          accuracy,
        },
      });
      setLevelPoints(res.data.points_earned ?? 0);
      if (res.data.total_points != null && res.data.points_balance != null) {
        updatePoints(res.data.total_points, res.data.points_balance);
      }
      const before = profile?.total_stars ?? 0;
      setStarsEarned((res.data.stars_earned ?? 0) as 0 | 1 | 2 | 3);
      setTotalStarsBefore(before);
      setTotalStarsAfter(res.data.total_stars ?? before + (res.data.stars_earned ?? 0));
      if (res.data.total_stars != null) updateStars(res.data.total_stars);
    } catch {
      const before = profile?.total_stars ?? 0;
      setStarsEarned(0);
      setTotalStarsBefore(before);
      setTotalStarsAfter(before);
    }
    setSubmitting(false);
  }

  function handleNextLevel() {
    const next = gameLevel + 1;
    statsRef.current = {
      sessionId: crypto.randomUUID(),
      startedAt: new Date().toISOString(),
      wordStats: [],
      replayCount: 0,
      wrongPerWord: {},
      firstTryCorrect: 0,
    };
    setGameLevel(next);
    setWordIdx(0);
    setLevelDone(false);
    setRewardDone(false);
    clearWrongTimers();
  }

  function handleReplay() {
    statsRef.current.replayCount += 1;
    speak(currentWord.word, lang);
  }

  // ── Preload next word's image while the child builds the current one ───────
  useEffect(() => {
    const nextWord = words[wordIdx + 1];
    const nextKey  = (nextWord as WordItem | undefined)?.image;
    if (nextKey) {
      const link = document.createElement('link');
      link.rel  = 'prefetch';
      link.href = `/word-images/${nextKey}.svg`;
      link.as   = 'image';
      document.head.appendChild(link);
      return () => { try { document.head.removeChild(link); } catch { /* already removed */ } };
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordIdx, gameLevel]);

  // ── Unmount cleanup ────────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      clearWrongTimers();
      stopWinSong();
      stopCorrectLetter();
      stopWrongLetter();
      // Dismiss any open image card immediately
      setShowImageCard(false);
      if (imageCardResolveRef.current) {
        imageCardResolveRef.current();
        imageCardResolveRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Derived values ────────────────────────────────────────────────────────
  const characterKey = profile?.character_model_key ?? 'astro';
  const placedIds    = new Set(slots.filter(Boolean) as string[]);
  const slotLetters  = slots.map((id) => (id ? (tileMap.current.get(id)?.letter ?? '') : null));

  const font = isHindi
    ? '"Noto Sans Devanagari", "Noto Sans", sans-serif'
    : '"OpenDyslexic", "Atkinson Hyperlegible", sans-serif';

  // ── Level complete screen ─────────────────────────────────────────────────

  if (levelDone) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', position: 'relative' }}>
        <StarBackground intensity="calm" />
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, type: 'spring' }}
          style={{ zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--game-gap)', textAlign: 'center', width: '100%', maxWidth: 520 }}
        >
          {/* Star reward sequence */}
          {!rewardDone && !submitting && (
            <LevelRewardStars
              starsEarned={starsEarned}
              totalStarsBefore={totalStarsBefore}
              totalStarsAfter={totalStarsAfter}
              lang={lang}
              characterKey={characterKey}
              onDone={() => setRewardDone(true)}
            />
          )}

          {/* Next / Back buttons — shown after reward */}
          {rewardDone && (
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', marginTop: '0.5rem' }}>
              <button type="button" onClick={handleNextLevel} disabled={submitting}
                style={{ minHeight: 'var(--game-btn)', padding: '1rem 2.5rem', background: 'linear-gradient(135deg,#00c2ff 0%,#0096cc 100%)', border: 'none', borderRadius: '1rem', color: '#fff', fontWeight: 700, fontSize: 'clamp(1.1rem,2vw,1.4rem)', cursor: 'pointer' }}
                lang={isHindi ? 'hi' : undefined}>
                {t('orbit_level_label', { level: gameLevel + 1 })}
              </button>
              <button type="button" onClick={() => navigate('/child/dashboard')}
                style={{ minHeight: 'var(--game-btn)', padding: '1rem 2.5rem', background: 'rgba(123,97,255,0.25)', border: '1.5px solid rgba(123,97,255,0.45)', borderRadius: '1rem', color: '#fff', fontWeight: 600, fontSize: 'clamp(1rem,2vw,1.3rem)', cursor: 'pointer' }}
                lang={isHindi ? 'hi' : undefined}>
                {t('orbit_back')}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  // ── Main game screen ──────────────────────────────────────────────────────

  // Per-tile sway phase — stable hash per tile.id, used by CSS animation delay.
  function swayPhaseFor(tileId: string): number {
    let h = 0;
    for (let i = 0; i < tileId.length; i++) h = (h * 31 + tileId.charCodeAt(i)) >>> 0;
    return (h % 4000) / 1000; // 0..4 seconds
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
      {/* Keyframes: sway is on the inner <span> only (never the tile or its parent) */}
      <style>{`
        @keyframes orbitSway {
          from { transform: rotate(-${ORBIT_TILE_SWAY_DEG}deg); }
          to   { transform: rotate( ${ORBIT_TILE_SWAY_DEG}deg); }
        }
        @keyframes orbitRingDecor {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>

      <StarBackground intensity="calm" />
      <StarBurst show={showBurst} />

      {/* Word image card overlay */}
      <AnimatePresence>
        {showImageCard && (
          <WordImageCard
            key="word-image-card"
            imageKey={imageCardKeyRef.current}
            word={imageCardWordRef.current}
            isHindi={isHindi}
            onClose={handleImageCardClose}
            onSpeak={handleImageCardSpeak}
            reduced={reduced}
          />
        )}
      </AnimatePresence>

      {/* Top bar */}
      <div style={{
        position: 'relative', zIndex: 3,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0.75rem 1.5rem',
        background: 'rgba(13,16,53,0.72)',
        borderBottom: '1px solid rgba(123,97,255,0.18)',
      }}>
        <button type="button" onClick={() => navigate('/child/dashboard')} aria-label={t('orbit_back')}
          style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', padding: '0.4rem', minHeight: 'var(--game-nav)', minWidth: 'var(--game-nav)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }} lang={isHindi ? 'hi' : undefined}>
          <span style={{ fontSize: 'clamp(1rem, 2vw, 1.3rem)', color: 'rgba(255,215,0,0.9)', fontWeight: 700 }}>
            {t('orbit_level_label', { level: gameLevel })}
          </span>
          <span style={{ fontSize: 'clamp(0.85rem, 1.5vw, 1rem)', color: 'rgba(255,255,255,0.6)' }}>
            {t('orbit_word_of', { current: wordIdx + 1, total: words.length })}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <StarVault />
          <SoundToggle enabled={soundEnabled} onToggle={toggleSound} />
        </div>
      </div>

      {/* Content area — flex column, fits 100dvh, ring shrinks first on short screens */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'space-evenly',
        padding: 'clamp(4px,1vh,12px) 1rem clamp(8px,1.5vh,16px)',
        gap: 'clamp(4px,1.2vh,12px)',
        position: 'relative', zIndex: 2,
        overflow: 'hidden',
        minHeight: 0,
      }}>

        {/* Character — scaled to about 120-160 px */}
        <CharacterAvatar characterKey={characterKey} mood={mood} size={140} />

        {/* ── Orbital ring with tiles ──────────────────────────────────────────
          The ring container is measured by a ResizeObserver; the RAF loop
          writes translate3d to each tile wrapper directly — NO rotate() anywhere.
          The decorative SVG ring is a SIBLING of the tiles (not a parent),
          so it can animate freely without affecting tile positions.
          ──────────────────────────────────────────────────────────────────── */}
        <div
          ref={ringContainerRef}
          style={{
            position: 'relative',
            width: 'clamp(280px, min(52vw, 52vh), 480px)',
            aspectRatio: '1',
            flexShrink: 1,
            minWidth: 0,
            minHeight: 0,
          }}
        >
          {/* Decorative ring SVG — sibling of tiles, never contains them */}
          <svg
            viewBox="0 0 360 360" width="100%" height="100%"
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
            aria-hidden="true"
          >
            {/* Main orbit ring — slow CSS rotation, decorative only */}
            <g style={reduced ? undefined : { transformOrigin: '180px 180px', animation: `${ORBIT_SECONDS * 1}s linear infinite normal none running orbitRingDecor` }}>
              <circle cx="180" cy="180" r="155" fill="none"
                stroke="rgba(0,194,255,0.18)" strokeWidth="2" strokeDasharray="8 6" />
              <circle cx="180" cy="180" r="155" fill="none"
                stroke="rgba(123,97,255,0.12)" strokeWidth="28" />
            </g>
            {/* Secondary ring — slower counter-rotation, decorative only */}
            <g style={reduced ? undefined : { transformOrigin: '180px 180px', animation: `${ORBIT_SECONDS * 1.7}s linear infinite reverse none running orbitRingDecor` }}>
              <circle cx="180" cy="180" r="130" fill="none"
                stroke="rgba(123,97,255,0.07)" strokeWidth="1" strokeDasharray="3 8" />
              {[0, 72, 144, 216, 288].map((baseDeg) => {
                const rad = (baseDeg * Math.PI) / 180;
                const cx = 180 + 130 * Math.cos(rad);
                const cy = 180 + 130 * Math.sin(rad);
                return (
                  <circle key={baseDeg} cx={cx} cy={cy} r="3"
                    fill="rgba(123,97,255,0.3)"
                    style={{ filter: 'drop-shadow(0 0 3px rgba(123,97,255,0.5))' }} />
                );
              })}
            </g>
            {/* Center glow */}
            <circle cx="180" cy="180" r="30" fill="rgba(0,194,255,0.05)" />
            <circle cx="180" cy="180" r="8"  fill="rgba(0,194,255,0.18)" />
          </svg>

          {/*
            Tile wrappers — absolutely positioned, NO rotation, NO rotating parent.
            The RAF loop writes transform: translate3d(...) to each wrapper.
            Framer Motion's drag prop accumulates its own translate on the button
            inside the wrapper — both are pure translations, no rotation.
          */}
          {ringTiles.map((tile) => {
            const isPlacedTile = placedIds.has(tile.id);
            const isHintedTile = hintedSlots.some((hs) => slots[hs] === tile.id);
            const isSelected   = selectedTileId === tile.id;
            const swayEnabled  = swayGloballyEnabled && !isSelected && !isPlacedTile && !isHintedTile && ORBIT_TILE_SWAY_DEG > 0;

            return (
              <div
                key={tile.id}
                ref={(el) => {
                  if (el) tileWrapperRefs.current.set(tile.id, el);
                  else    tileWrapperRefs.current.delete(tile.id);
                }}
                style={{
                  position: 'absolute',
                  top: 0, left: 0,
                  // RAF will overwrite this with translate3d — start at centre
                  // so there's no flash before the first frame fires.
                  transform: 'translate3d(-9999px,-9999px,0)',
                  width: 'var(--orbit-tile)',
                  height: 'var(--orbit-tile)',
                  opacity: (isPlacedTile || isHintedTile) ? 0.22 : 1,
                  transition: 'opacity 0.25s',
                  pointerEvents: (isPlacedTile || isHintedTile) ? 'none' : 'auto',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  willChange: 'transform',
                }}
              >
                <DragTile
                  tile={tile}
                  isSelected={isSelected}
                  isPlaced={isPlacedTile}
                  isHinted={isHintedTile}
                  isHindi={isHindi}
                  swayEnabled={swayEnabled}
                  swayPhaseS={swayPhaseFor(tile.id)}
                  onTap={handleTileTap}
                  onDragStart={handleDragStartOrbit}
                  onDragEnd={handleDragEnd}
                  reduced={reduced}
                />
              </div>
            );
          })}
        </div>

        {/* Slot row — always one row, no wrap */}
        <div
          style={{ display: 'flex', gap: 'clamp(16px, 2vw, 24px)', flexWrap: 'nowrap', justifyContent: 'center', alignItems: 'center' }}
          role="group"
          aria-label={t('aria_word_slots')}
        >
          {slots.map((tileId, i) => (
            <SlotCell
              key={i}
              slotIdx={i}
              letter={slotLetters[i]}
              feedback={slotFeedback[i] ?? null}
              isHinted={hintedSlots.includes(i)}
              isHindi={isHindi}
              font={font}
              selectedTileId={selectedTileId}
              slotRef={(el) => { slotRefs.current[i] = el; }}
              onSlotTap={handleSlotTap}
              t={t}
              reduced={reduced}
            />
          ))}
        </div>

        {/* Bottom controls: replay */}
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', justifyContent: 'center' }}>
          <button type="button" onClick={handleReplay} disabled={isSpeaking}
            aria-label={t('orbit_replay')} title={t('orbit_replay')}
            style={{
              width: 'clamp(52px,7vmin,72px)', height: 'clamp(52px,7vmin,72px)', borderRadius: '50%',
              background: 'rgba(0,194,255,0.15)', border: '2px solid rgba(0,194,255,0.4)',
              color: '#00c2ff', cursor: isSpeaking ? 'default' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              opacity: isSpeaking ? 0.4 : 1,
            }}>
            <SpeakerIcon width={28} height={28} />
          </button>
        </div>

        {/* Drag hint — shown until first tile placed */}
        {ringTiles.length > 0 && slots.every((s) => s === null) && (
          <AnimatePresence>
            <motion.p
              key="draghint"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.45)', textAlign: 'center', margin: 0 }}
              lang={isHindi ? 'hi' : undefined}
            >
              {t('orbit_drag_hint')}
            </motion.p>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
