/**
 * EchoGalaxyBubbles.tsx — Sound Bubbles mode (amendment: physics RAF, 30-second
 * visible timer, full-viewport spread, proper settle layout).
 *
 * What changed from the original:
 *  • Bubble physics: one requestAnimationFrame loop with delta-time,
 *    each bubble gets its own vx/vy (30–70 px/s), sine wobble, soft wall-bounce
 *    and inter-bubble separation.  Framer-motion is used only for the burst and
 *    wrong-tap shake animations; continuous position comes from the RAF loop.
 *  • Spawn: Poisson-disc / rejection sampling so no two bubbles start closer
 *    than (diameter + 24 px).  Bubbles cover the full play area (viewport minus
 *    top-bar, portal section and crystal row).
 *  • Bubble size: 120–160 px desktop, 96–120 px mobile (≤ 600 px).
 *  • Timer: 30 s, large ring (100 px) centred top of play area, digit inside
 *    (40 px+, child font, 7:1 contrast).  Ring colour teal → amber in last 5 s.
 *  • Direction randomisation every 2–4 s per bubble.
 *  • Settle layout: spread-out row or grid at top of play area, no overlap.
 *  • Beep uses the shared soundService AudioContext (primeAudio path); fallback
 *    stays if the import ever fails.
 *  • prefers-reduced-motion: fixed spread positions, very-slow float, no pulse.
 *  • Guide speech: shuffled-bag letter selection — speaks ONE target letter per
 *    question, never the whole alphabet. Cancel-before-speak so letters never queue.
 *  • Pop sound: playBubblePop() from soundService — full pop on correct tap,
 *    soft pop on wrong tap, no pop on timeout settle.
 *
 * What is UNCHANGED:
 *  • Crystal logic, MAX_CRYSTALS, BUBBLE_COUNT_MIN/MAX, scoring, buildBubbleLetters,
 *    data submission payload, i18n keys, Speak mode (EchoGalaxy.tsx), LevelRewardStars.
 *
 * @see EchoGalaxy.tsx for speak mode.
 */

import {
  useCallback, useEffect, useRef, useState, useMemo,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { StarBackground } from '../../../components/common';
import CharacterAvatar from '../../../components/child/characters/CharacterAvatar';
import { SpeakerIcon } from '../../../components/common/icons';
import { useSpeechSynthesis } from '../../../hooks/useSpeechSynthesis';
import { useChildStore } from '../../../store/childStore';
import { useGameStore } from '../../../store/gameStore';
import { api } from '../../../services/api';
import type { CharacterMood } from '../../../components/child/characters/AstroSvg';
import type { ConfusableEntry } from '../../../lib/matchingUtils';
import LevelRewardStars from '../../../components/child/LevelRewardStars';
import StarVault from '../../../components/child/StarVault';
import {
  primeAudio,
  playWinSong,
  stopWinSong,
  playBubblePop,
  playTimesUp,
  playCountdownTick,
  playCountdownClip,
  stopCountdownClip,
  COUNTDOWN_SOUND_MODE,
  playWrongAnswer,
  stopWrongAnswer,
  WRONG_SOUND_MAX_SECONDS,
} from '../../../services/soundService';
import { ShuffledBag } from '../../../lib/shuffledBag';
import {
  type BubblePhysics,
  spawnPositions,
  buildSettlePositions,
  initPhysics,
  physicsStep,
  PHYS_STEP,
} from '../../../lib/bubblePhysics';

import enContent from '../../../content/en/echo_galaxy.json';
import hiContent from '../../../content/hi/echo_galaxy.json';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ContentItem {
  target: string;
  accepted: string[];
  confusable: ConfusableEntry[];
  phoneme_category: string | null;
  char_length?: number;
  akshara_length?: number;
}

type GamePhase = 1 | 2 | 3;
type RoundPhase = 'idle' | 'playing' | 'timesup_message' | 'bubbles_settling' | 'summary';

interface BubbleRenderState {
  id: string;
  letter: string;
  isCorrect: boolean;
  phoneme_category: string | null;
  burst: boolean;
  /** Wrong-tap red state — bubble is red and shows cross icon */
  red: boolean;
}

interface BubbleSessionStats {
  client_session_id: string;
  started_at: string;
  correct_first_tap: number;
  total_taps: number;
  errors: Record<string, number>;
  sounds_played: number;
  crystals_lit: number;
  replay_count: number;
  timer_enabled: boolean;
  finished_early: boolean;
}

// ─── Content helpers ──────────────────────────────────────────────────────────

function getItems(lang: 'en' | 'hi', phase: GamePhase): ContentItem[] {
  if (lang === 'en') {
    if (phase === 1) return (enContent as any).phase1_letters as ContentItem[];
    if (phase === 2) return (enContent as any).phase2_words as ContentItem[];
    return (enContent as any).phase3_words as ContentItem[];
  } else {
    if (phase === 1) return (hiContent as any).phase1_aksharas as ContentItem[];
    if (phase === 2) return (hiContent as any).phase2_words as ContentItem[];
    return (hiContent as any).phase3_words as ContentItem[];
  }
}

function resolveStartPhase(
  progress: { game_type: string; phase: number }[],
): GamePhase {
  const rec = progress.find((p) => p.game_type === 'echo_galaxy_bubbles');
  const ph = rec?.phase ?? 1;
  if (ph >= 3) return 3;
  if (ph === 2) return 2;
  return 1;
}

// ─── Distractor generator (exported for tests) ────────────────────────────────

export function buildBubbleLetters(
  correct: ContentItem,
  allItems: ContentItem[],
  count: number,
): { letter: string; isCorrect: boolean; phoneme_category: string | null }[] {
  const distractors: { letter: string; phoneme_category: string | null }[] = [];

  for (const c of correct.confusable) {
    if (distractors.length < count - 1) {
      distractors.push({ letter: c.word, phoneme_category: c.category });
    }
  }

  const used = new Set([correct.target, ...distractors.map((d) => d.letter)]);
  const pool = allItems.filter((item) => !used.has(item.target));
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  for (const item of shuffled) {
    if (distractors.length >= count - 1) break;
    if (!used.has(item.target)) {
      distractors.push({ letter: item.target, phoneme_category: item.phoneme_category });
      used.add(item.target);
    }
  }

  const all = [
    { letter: correct.target, isCorrect: true, phoneme_category: correct.phoneme_category },
    ...distractors.map((d) => ({ letter: d.letter, isCorrect: false, phoneme_category: d.phoneme_category })),
  ];
  return all.sort(() => Math.random() - 0.5);
}

// ─── SVG sub-components ───────────────────────────────────────────────────────

function Crystal({ lit, idx }: { lit: boolean; idx: number }) {
  const gradId = `cg-${idx}`;
  return (
    <svg
      viewBox="0 0 32 40"
      width="32"
      height="40"
      aria-hidden="true"
      style={{ filter: lit ? 'drop-shadow(0 0 6px #a78bfa)' : undefined, transition: 'filter 0.5s' }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={lit ? '#c4b5fd' : '#2e2a4a'} />
          <stop offset="50%" stopColor={lit ? '#7c3aed' : '#1a1730'} />
          <stop offset="100%" stopColor={lit ? '#4c1d95' : '#0f0d22'} />
        </linearGradient>
      </defs>
      <polygon
        points="16,2 30,12 30,28 16,38 2,28 2,12"
        fill={`url(#${gradId})`}
        stroke={lit ? '#ddd6fe' : '#3d3660'}
        strokeWidth="1"
      />
      <polygon
        points="16,2 30,12 22,10"
        fill={lit ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.07)'}
      />
      {lit && (
        <polygon
          points="16,2 30,12 30,28 16,38 2,28 2,12"
          fill="none"
          stroke="rgba(196,181,253,0.45)"
          strokeWidth="2"
        />
      )}
    </svg>
  );
}

/** Soap bubble render — purely visual, no physics. Position injected via transform on the wrapper. */
function Bubble({
  letter,
  onTap,
  onPointerDown,
  onPointerUp,
  burst,
  red,
  size,
  itemFont,
  isHindi,
  tabIndex,
}: {
  letter: string;
  onTap: () => void;
  onPointerDown: () => void;
  onPointerUp: () => void;
  burst: boolean;
  red: boolean;
  size: number;
  itemFont: string;
  isHindi: boolean;
  tabIndex?: number;
}) {
  const bubbleId = useRef(`bub-${Math.random().toString(36).slice(2, 7)}`).current;
  const reduced = prefersReducedMotion();

  // Red state: shake animation (suppressed with prefers-reduced-motion)
  const shakeClass = red && !reduced ? 'bubble-shake' : '';

  return (
    <motion.button
      type="button"
      id={bubbleId}
      aria-label={letter}
      tabIndex={tabIndex ?? 0}
      onClick={onTap}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(); } }}
      className={shakeClass}
      animate={burst ? { scale: [1, 1.3, 0], opacity: [1, 1, 0] } : {}}
      transition={burst ? { duration: 0.55, ease: 'easeOut' } : {}}
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: '50%',
        border: 'none',
        background: 'none',
        padding: 0,
        cursor: burst ? 'default' : 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: burst ? 'none' : 'auto',
        outline: 'none',
        transform: 'translate(-50%, -50%)',
        touchAction: 'manipulation',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <svg
        viewBox="0 0 88 88"
        width={size}
        height={size}
        style={{ position: 'absolute', inset: 0 }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`bg-${bubbleId}`} cx="35%" cy="30%" r="70%">
            {red ? (
              <>
                <stop offset="0%" stopColor="rgba(255,100,100,0.55)" />
                <stop offset="60%" stopColor="rgba(200,40,40,0.40)" />
                <stop offset="100%" stopColor="rgba(180,20,20,0.30)" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="rgba(200,220,255,0.28)" />
                <stop offset="60%" stopColor="rgba(100,160,255,0.12)" />
                <stop offset="100%" stopColor="rgba(50,80,200,0.08)" />
              </>
            )}
          </radialGradient>
          <radialGradient id={`rim-${bubbleId}`} cx="50%" cy="50%" r="50%">
            <stop offset="85%" stopColor="transparent" />
            <stop offset="100%" stopColor={red ? 'rgba(255,120,120,0.75)' : 'rgba(180,220,255,0.55)'} />
          </radialGradient>
        </defs>
        <circle cx="44" cy="44" r="42" fill={`url(#bg-${bubbleId})`} />
        <circle cx="44" cy="44" r="42" fill={`url(#rim-${bubbleId})`} />
        {/* Highlight sheen — tinted red when in wrong state */}
        <ellipse
          cx="30" cy="22" rx="10" ry="5"
          fill={red ? 'rgba(255,200,200,0.28)' : 'rgba(255,255,255,0.38)'}
          transform="rotate(-30 30 22)"
        />
        {/* Rim glow — glowing red rim when wrong */}
        <circle
          cx="44" cy="44" r="43"
          fill="none"
          stroke={red ? 'rgba(239,68,68,0.70)' : 'rgba(167,139,250,0)'}
          strokeWidth={red ? '4' : '3'}
          className={red ? '' : 'bubble-focus-ring'}
          style={red ? { filter: 'drop-shadow(0 0 6px rgba(239,68,68,0.8))' } : undefined}
        />
        {/* Cross icon (wrong state only) — always visible so colour is not the only signal */}
        {red && (
          <g aria-hidden="true">
            <line x1="30" y1="30" x2="58" y2="58" stroke="rgba(255,255,255,0.92)" strokeWidth="5.5" strokeLinecap="round" />
            <line x1="58" y1="30" x2="30" y2="58" stroke="rgba(255,255,255,0.92)" strokeWidth="5.5" strokeLinecap="round" />
          </g>
        )}
      </svg>
      <span
        lang={isHindi ? 'hi' : undefined}
        style={{
          position: 'relative',
          zIndex: 1,
          fontSize: `${Math.round(size * 0.36)}px`,
          fontWeight: 900,
          fontFamily: itemFont,
          // High contrast in both normal and red states (white on dark/red backgrounds)
          color: '#ffffff',
          lineHeight: isHindi ? 1.8 : 1,
          textShadow: '0 1px 4px rgba(0,0,30,0.9), 0 0 12px rgba(0,0,30,0.7)',
          userSelect: 'none',
          pointerEvents: 'none',
          letterSpacing: '0.04em',
          // Slightly dimmed when red so cross is more prominent
          opacity: red ? 0.65 : 1,
        }}
      >
        {letter}
      </span>
    </motion.button>
  );
}

function SparklesBurst({ show }: { show: boolean }) {
  if (!show) return null;
  const pts = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2;
    return { x: 44 + 36 * Math.cos(angle), y: 44 + 36 * Math.sin(angle) };
  });
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="sparkles"
          initial={{ scale: 0.3, opacity: 1 }}
          animate={{ scale: 1.6, opacity: 0 }}
          exit={{}}
          transition={{ duration: 0.65, ease: 'easeOut' }}
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 30 }}
        >
          <svg viewBox="0 0 88 88" width="88" height="88">
            {pts.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r="3" fill={i % 2 === 0 ? '#ffd700' : '#a78bfa'} />
            ))}
            <circle cx="44" cy="44" r="6" fill="#ffffff" />
          </svg>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Portal({ pulsing }: { pulsing: boolean }) {
  return (
    <div
      aria-hidden="true"
      style={{ position: 'relative', width: '110px', height: '110px', flexShrink: 0 }}
    >
      <svg viewBox="0 0 100 100" width="110" height="110">
        <defs>
          <radialGradient id="portal-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#c4b5fd" />
            <stop offset="40%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#1e1b4b" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(167,139,250,0.25)" strokeWidth="3" />
        <circle cx="50" cy="50" r="38" fill="url(#portal-grad)" />
        {[0, 60, 120, 180, 240, 300].map((deg, i) => (
          <line
            key={i}
            x1="50" y1="50"
            x2={50 + 30 * Math.cos((deg * Math.PI) / 180)}
            y2={50 + 30 * Math.sin((deg * Math.PI) / 180)}
            stroke="rgba(196,181,253,0.5)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        ))}
        <circle cx="50" cy="50" r="8" fill="#ede9fe" />
      </svg>
      {pulsing && (
        <svg
          viewBox="0 0 100 100"
          width="110"
          height="110"
          style={{ position: 'absolute', inset: 0 }}
        >
          <circle
            cx="50" cy="50" r="46"
            fill="none"
            stroke="rgba(167,139,250,0.6)"
            strokeWidth="4"
            style={{ animation: 'portal-pulse 0.7s ease-out forwards' }}
          />
          <style>{`
            @keyframes portal-pulse {
              0%   { r: 38; opacity: 1; }
              100% { r: 54; opacity: 0; }
            }
            @media (prefers-reduced-motion: reduce) {
              @keyframes portal-pulse { 0%,100% { opacity: 0.5; } }
            }
          `}</style>
        </svg>
      )}
    </div>
  );
}

/**
 * Standalone 30-second countdown ring shown top-centre of the play area.
 * drainPct: 1.0 = full, 0.0 = empty.
 * secsLeft: whole seconds remaining (display digit).
 * warning: true when ≤ 5 s remaining (amber colour, subtle pulse).
 * reduced: prefers-reduced-motion (static bar, no pulse).
 */
function TimerRing({
  drainPct,
  secsLeft,
  warning,
  reduced,
}: {
  drainPct: number;
  secsLeft: number;
  warning: boolean;
  reduced: boolean;
}) {
  const SIZE = 100;
  const r = 42;
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const circ = 2 * Math.PI * r;
  const dash = Math.max(0, drainPct) * circ;
  // teal → amber
  const ringColor = warning ? '#f59e0b' : '#2dd4bf';

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        width: SIZE,
        height: SIZE,
        flexShrink: 0,
      }}
    >
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        width={SIZE}
        height={SIZE}
        style={{ display: 'block' }}
      >
        {/* Track */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="7" />
        {/* Draining arc */}
        <circle
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={ringColor}
          strokeWidth="7"
          strokeDasharray={`${dash} ${circ}`}
          strokeDashoffset={0}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{
            transition: reduced ? 'none' : 'stroke-dasharray 0.12s linear, stroke 0.6s ease',
            animation: (warning && !reduced) ? 'timer-pulse 0.4s ease-in-out 1' : undefined,
          }}
        />
        {/* Digit */}
        <text
          x={cx}
          y={cy + 15}
          textAnchor="middle"
          fontSize="40"
          fontWeight="900"
          fill="#ffffff"
          fontFamily='"OpenDyslexic","Atkinson Hyperlegible",sans-serif'
          style={{ userSelect: 'none' }}
        >
          {secsLeft}
        </text>
      </svg>
      <style>{`
        @keyframes timer-pulse {
          0%,100% { opacity: 1; }
          50%      { opacity: 0.55; }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes timer-pulse { 0%,100% { opacity: 1; } }
        }
        button:focus-visible .bubble-focus-ring {
          stroke: rgba(167,139,250,0.9) !important;
        }
      `}</style>
    </div>
  );
}

// ─── Web Audio beep — delegates to shared AudioContext via soundService ────────

function playBeep(volume: number = 0.12) {
  try {
    primeAudio(); // uses the shared AC from soundService
    // Build a short oscillator on the shared context if available,
    // otherwise fall back to a private context.
    const win = window as any;
    const ac: AudioContext = win.__nlBeepAC ?? (() => {
      const ctx = new AudioContext();
      win.__nlBeepAC = ctx;
      return ctx;
    })();
    if (ac.state === 'suspended') void ac.resume();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = 520;
    const t = ac.currentTime + 0.005;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  } catch { /* audio unavailable */ }
}

// ─── DOM helpers ─────────────────────────────────────────────────────────────

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function bubbleSizePx(): number {
  const w = typeof window !== 'undefined' ? window.innerWidth : 800;
  return w <= 600 ? 108 : 140;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/** Countdown starts this many seconds before the end. */
const COUNTDOWN_START_SECS = 8;

const ROUND_SECONDS = 30;
const MAX_CRYSTALS = 8;
/** How long a wrong bubble stays red before fading back (ms) */
const WRONG_RED_MS = 2000;
/** Double-tap guard: ignore taps on a red bubble for this many ms after first wrong tap */
const WRONG_RED_GUARD_MS = 400;
const BUBBLE_COUNT_MIN = 4;
const BUBBLE_COUNT_MAX = 6;
const PRAISE_KEYS = [
  'bubbles_correct_1',
  'bubbles_correct_2',
  'bubbles_correct_3',
  'bubbles_correct_4',
  'bubbles_correct_5',
] as const;

interface EchoGalaxyBubblesProps {
  onSwitchMode: () => void;
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function EchoGalaxyBubbles({ onSwitchMode }: EchoGalaxyBubblesProps) {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const updatePoints = useChildStore((s) => s.updatePoints);
  const updateStars = useChildStore((s) => s.updateStars);
  const setSelectedGame = useGameStore((s) => s.setSelectedGame);
  const { speak, isSpeaking, voiceMissing, cancel: cancelSpeech } = useSpeechSynthesis();

  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';
  const isHindi = lang === 'hi';
  const characterKey = profile?.character_model_key ?? 'astro';
  const timerEnabled: boolean = (profile as any)?.settings?.bubble_timer !== false;
  const reduced = prefersReducedMotion();

  const itemFont = isHindi
    ? '"Noto Sans Devanagari", "Noto Sans", sans-serif'
    : profile?.preferred_font === 'atkinson'
    ? '"Atkinson Hyperlegible", "OpenDyslexic", sans-serif'
    : profile?.preferred_font === 'default'
    ? 'var(--font-family)'
    : '"OpenDyslexic", "Atkinson Hyperlegible", sans-serif';

  // ── Phase ───────────────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<GamePhase>(() =>
    profile?.child_game_progress
      ? resolveStartPhase(profile.child_game_progress)
      : 1,
  );
  const allItems = useMemo(() => getItems(lang, phase), [lang, phase]);

  // ── Round state ─────────────────────────────────────────────────────────────
  const [roundPhase, setRoundPhase] = useState<RoundPhase>('idle');
  const [crystalsLit, setCrystalsLit] = useState(0);
  const [portalPulsing, setPortalPulsing] = useState(false);
  const [mood, setMood] = useState<CharacterMood>('wave');
  const [timesUpVisible, setTimesUpVisible] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [starsEarned, setStarsEarned] = useState<0 | 1 | 2 | 3>(0);
  const [totalStarsBefore, setTotalStarsBefore] = useState(0);
  const [totalStarsAfter, setTotalStarsAfter] = useState(0);
  const [rewardDone, setRewardDone] = useState(false);

  // Timer display state (updated every frame / every second)
  const [timerDrain, setTimerDrain] = useState(1.0);
  const [timerSecsLeft, setTimerSecsLeft] = useState(ROUND_SECONDS);
  const [timerWarning, setTimerWarning] = useState(false);

  // ── Bubble render state: only the stable properties that React must know ────
  // Position is written directly to DOM via bubbleDomRefs — no React state update per frame.
  const [renderBubbles, setRenderBubbles] = useState<BubbleRenderState[]>([]);

  // ── Refs ────────────────────────────────────────────────────────────────────
  const roundPhaseRef = useRef<RoundPhase>('idle');
  const roundStartedRef = useRef(false);
  const submittedRef = useRef(false);
  const praiseIdxRef = useRef(0);
  const tapFirstRef = useRef(true);
  // Shuffled-bag selector — draws one item at a time, no consecutive repeats
  const bagRef = useRef<ShuffledBag<ContentItem> | null>(null);
  // The single current target item for this question
  const currentItemRef = useRef<ContentItem | null>(null);

  // Physics refs (never cause re-renders)
  const physicsRef = useRef<BubblePhysics[]>([]);
  const bubbleSizeRef = useRef(bubbleSizePx());
  const playAreaRef = useRef<HTMLDivElement>(null);
  /** Stable DOM refs for each bubble wrapper — indexed same as physicsRef/bubbleMetaRef. */
  const bubbleDomRefs = useRef<(HTMLDivElement | null)[]>([]);
  /** Safety-net timer: if no visible bubbles after 500ms, log + force-position them. */
  const safetyNetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  /** Fixed-step physics accumulator (seconds). */
  const physicsAccRef = useRef(0);
  const timerElapsedRef = useRef(0);
  const timerActiveRef = useRef(false);
  const beepPlayedRef = useRef(false);
  const prevSecsRef = useRef(ROUND_SECONDS);
  /** Previous timerDrain value — only call setTimerDrain when it changes by >0.5%. */
  const prevDrainRef = useRef(1.0);
  /** Track which countdown second we last fired a tick on (perSecond mode). */
  const lastCountdownSecRef = useRef(-1);
  /** True once the clip has been started (clip mode). */
  const clipStartedRef = useRef(false);

  // Letter metadata (indexed same as physicsRef)
  const bubbleMetaRef = useRef<
    {
      letter: string;
      isCorrect: boolean;
      phoneme_category: string | null;
      burst: boolean;
      /** true while the bubble is in the red/cross state */
      red: boolean;
      /** performance.now() timestamp after which taps are allowed again (double-tap guard) */
      wrongRedUntil: number;
    }[]
  >([]);

  const statsRef = useRef<BubbleSessionStats>({
    client_session_id: crypto.randomUUID(),
    started_at: new Date().toISOString(),
    correct_first_tap: 0,
    total_taps: 0,
    errors: {},
    sounds_played: 0,
    crystals_lit: 0,
    replay_count: 0,
    timer_enabled: timerEnabled,
    finished_early: false,
  });

  // Keep roundPhaseRef in sync
  useEffect(() => { roundPhaseRef.current = roundPhase; }, [roundPhase]);

  // ── Play-area dimensions helper ─────────────────────────────────────────────
  function getPlayAreaSize(): { w: number; h: number } {
    const el = playAreaRef.current;
    if (el) {
      const w = el.clientWidth || el.offsetWidth;
      const h = el.clientHeight || el.offsetHeight;
      if (w > 0 && h > 0) return { w, h };
    }
    // Fallback to viewport minus estimated chrome height
    return { w: window.innerWidth, h: Math.max(300, window.innerHeight - 280) };
  }

  // ── DOM transform writer — shared by RAF loop and ref-attach callback ────────
  /**
   * Write each bubble's current physics position as a translate3d transform
   * to its DOM wrapper element directly — bypassing React.
   * alpha=0 → use the last physics step position (px,py).
   * alpha=1 → use current position (x,y).
   * Guards against NaN/Infinity and resets bad bubbles to a safe position.
   */
  function writeBubbleTransforms(alpha: number) {
    const physics = physicsRef.current;
    const domRefs = bubbleDomRefs.current;
    const { w, h } = getPlayAreaSize();
    const radius = bubbleSizeRef.current / 2;

    for (let i = 0; i < physics.length; i++) {
      const el = domRefs[i];
      if (!el) continue;
      const p = physics[i];
      if (p.burst) continue;

      let rx = p.px + (p.x - p.px) * alpha + p.bobOffsetX;
      let ry = p.py + (p.y - p.py) * alpha + p.bobOffsetY;

      // Guard against NaN / Infinity — reset to centre of play area
      if (!Number.isFinite(rx) || !Number.isFinite(ry)) {
        p.x = w / 2; p.y = h / 2;
        p.px = p.x; p.py = p.y;
        p.vx = 0; p.vy = 0;
        rx = p.x; ry = p.y;
        console.warn('[Bubbles] NaN position on bubble', i, '— reset to centre');
      }

      // Clamp to play area as a safety net
      rx = Math.max(radius, Math.min(w - radius, rx));
      ry = Math.max(radius, Math.min(h - radius, ry));

      el.style.transform = `translate3d(${rx}px,${ry}px,0)`;
    }
  }

  // ── RAF physics loop ────────────────────────────────────────────────────────
  // Positions are written directly to bubble DOM nodes — NO setRenderBubbles per frame.
  // React state is only updated when the logical bubble set changes (new round, burst, red).
  const startPhysicsLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastFrameTimeRef.current = null;
    physicsAccRef.current = 0;

    function frame(ts: number) {
      if (lastFrameTimeRef.current === null) { lastFrameTimeRef.current = ts; }
      // Cap at 1/30 s so a single long frame never teleports bubbles
      const rawDt = Math.min((ts - lastFrameTimeRef.current) / 1000, 1 / 30);
      lastFrameTimeRef.current = ts;

      const physics = physicsRef.current;
      if (!physics.length) { rafRef.current = requestAnimationFrame(frame); return; }

      const { w, h } = getPlayAreaSize();
      const radius = bubbleSizeRef.current / 2;

      // ── Timer tick ─────────────────────────────────────────────────────────
      if (timerActiveRef.current && timerEnabled) {
        timerElapsedRef.current += rawDt;
        const remaining = Math.max(0, ROUND_SECONDS - timerElapsedRef.current);
        const drain = remaining / ROUND_SECONDS;
        const secsLeft = Math.ceil(remaining);

        // Only call setTimerDrain when it changes by more than 0.5% (≈ once per ~0.15 s)
        if (Math.abs(drain - prevDrainRef.current) >= 0.005) {
          prevDrainRef.current = drain;
          setTimerDrain(drain);
        }

        // Update digit only when it changes
        if (secsLeft !== prevSecsRef.current) {
          prevSecsRef.current = secsLeft;
          setTimerSecsLeft(secsLeft);

          // ── Countdown sound ──────────────────────────────────────────────
          if (secsLeft <= COUNTDOWN_START_SECS && secsLeft >= 1) {
            if (COUNTDOWN_SOUND_MODE === 'perSecond') {
              if (secsLeft !== lastCountdownSecRef.current) {
                lastCountdownSecRef.current = secsLeft;
                playCountdownTick();
              }
            } else {
              if (!clipStartedRef.current) {
                clipStartedRef.current = true;
                playCountdownClip();
              }
            }
          }
        }

        // Warning at ≤ 5 s
        const warn = remaining <= 5;
        setTimerWarning(warn);

        // Time's up
        if (timerElapsedRef.current >= ROUND_SECONDS) {
          timerActiveRef.current = false;
          stopCountdownClip();
          handleTimeUp();
        }
      }

      // ── Fixed-step physics accumulator ─────────────────────────────────────
      const physDt = reduced ? rawDt * 0.25 : rawDt;
      physicsAccRef.current += physDt;

      while (physicsAccRef.current >= PHYS_STEP) {
        physicsAccRef.current -= PHYS_STEP;
        physicsStep(physics, radius, w, h, reduced);
      }

      // Interpolation alpha: how far into the current physics step we are
      const alpha = Math.min(physicsAccRef.current / PHYS_STEP, 1);

      // ── Write positions directly to DOM — zero React renders ───────────────
      // Always run every frame (not just when stepped) so bubbles appear
      // immediately on the first frame even if the accumulator hasn't filled yet.
      writeBubbleTransforms(alpha);

      rafRef.current = requestAnimationFrame(frame);
    }

    rafRef.current = requestAnimationFrame(frame);
  }, [timerEnabled, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  function stopPhysicsLoop() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastFrameTimeRef.current = null;
  }

  // ── Cleanup ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    setSelectedGame('echo-galaxy');
    return () => {
      stopPhysicsLoop();
      cancelSpeech();
      stopWinSong();
      stopCountdownClip();
      stopWrongAnswer();
      if (safetyNetTimerRef.current) {
        clearTimeout(safetyNetTimerRef.current);
        safetyNetTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pause loop when tab hidden
  useEffect(() => {
    function onVis() {
      if (document.hidden) {
        stopPhysicsLoop();
        stopCountdownClip();  // pause countdown when tab hidden
        stopWrongAnswer();    // stop wrong-answer sound when tab hidden
      } else if (roundPhaseRef.current === 'playing' || roundPhaseRef.current === 'bubbles_settling') {
        startPhysicsLoop();
        // Note: perSecond ticks re-arm naturally via digit changes in the RAF loop;
        // clip mode does not re-start (user comes back, round may be over soon).
      }
    }
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }); // no deps — intentional

  // Recompute bubble size on resize
  useEffect(() => {
    function onResize() {
      bubbleSizeRef.current = bubbleSizePx();
      if (roundPhaseRef.current === 'playing') {
        respawnCurrentBubbles();
      }
    }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Spawn helpers ────────────────────────────────────────────────────────────
  /** Sync React renderBubbles state from the mutable meta array — call only on set changes. */
  function syncRenderBubbles() {
    const meta = bubbleMetaRef.current;
    const physics = physicsRef.current;
    setRenderBubbles(
      physics.map((p, i) => ({
        id: p.id,
        letter: meta[i]?.letter ?? '',
        isCorrect: meta[i]?.isCorrect ?? false,
        phoneme_category: meta[i]?.phoneme_category ?? null,
        burst: meta[i]?.burst ?? p.burst,
        red: meta[i]?.red ?? false,
      })),
    );
  }

  function spawnBubbles(item: ContentItem) {
    const count = BUBBLE_COUNT_MIN + Math.floor(Math.random() * (BUBBLE_COUNT_MAX - BUBBLE_COUNT_MIN + 1));
    const letters = buildBubbleLetters(item, allItems, count);

    const { w, h } = getPlayAreaSize();
    const radius = bubbleSizeRef.current / 2;
    const positions = spawnPositions(count, w, h, radius, 24);

    physicsRef.current = initPhysics(positions, reduced);
    // Reset DOM refs array to match new bubble count
    bubbleDomRefs.current = new Array(count).fill(null);
    physicsAccRef.current = 0;

    physicsRef.current.forEach((p, i) => {
      p.id = crypto.randomUUID();
      bubbleMetaRef.current[i] = {
        letter: letters[i]?.letter ?? '',
        isCorrect: letters[i]?.isCorrect ?? false,
        phoneme_category: letters[i]?.phoneme_category ?? null,
        burst: false,
        red: false,
        wrongRedUntil: 0,
      };
    });
    bubbleMetaRef.current.length = count;
    tapFirstRef.current = true;

    // Sync React state so the correct set of bubble elements is rendered
    syncRenderBubbles();

    // Safety net: after 500ms check bubbles are actually visible
    if (safetyNetTimerRef.current) clearTimeout(safetyNetTimerRef.current);
    safetyNetTimerRef.current = setTimeout(() => {
      safetyNetTimerRef.current = null;
      const refs = bubbleDomRefs.current;
      const phys = physicsRef.current;
      const hasVisible = refs.some((el, i) => {
        if (!el || phys[i]?.burst) return false;
        const t = el.style.transform;
        return t && t !== 'translate3d(0px,0px,0)';
      });
      if (!hasVisible && phys.length > 0) {
        console.error('[Bubbles] Safety net: no visible bubbles after 500ms — forcing positions', {
          refCount: refs.filter(Boolean).length,
          physCount: phys.length,
          playArea: getPlayAreaSize(),
        });
        // Force-write current physics positions so game stays playable
        writeBubbleTransforms(1);
      }
    }, 500);
  }

  function respawnCurrentBubbles() {
    const count = physicsRef.current.length;
    if (!count) return;
    const { w, h } = getPlayAreaSize();
    const radius = bubbleSizeRef.current / 2;
    const positions = spawnPositions(count, w, h, radius, 24);
    physicsRef.current.forEach((p, i) => {
      if (!p.burst && !p.settling) {
        p.x = positions[i]?.x ?? p.x;
        p.y = positions[i]?.y ?? p.y;
      }
    });
  }

  // ── Start round ──────────────────────────────────────────────────────────────
  function startRound() {
    setCrystalsLit(0);
    setRoundPhase('playing');
    setTimesUpVisible(false);
    setShowSummary(false);
    setTimerDrain(1.0);
    setTimerSecsLeft(ROUND_SECONDS);
    setTimerWarning(false);
    roundStartedRef.current = false;
    submittedRef.current = false;
    tapFirstRef.current = true;
    timerActiveRef.current = false;
    timerElapsedRef.current = 0;
    beepPlayedRef.current = false;
    prevSecsRef.current = ROUND_SECONDS;
    prevDrainRef.current = 1.0;
    lastCountdownSecRef.current = -1;
    clipStartedRef.current = false;
    stopCountdownClip();
    statsRef.current = {
      client_session_id: crypto.randomUUID(),
      started_at: new Date().toISOString(),
      correct_first_tap: 0,
      total_taps: 0,
      errors: {},
      sounds_played: 0,
      crystals_lit: 0,
      replay_count: 0,
      timer_enabled: timerEnabled,
      finished_early: false,
    };
    // Initialise (or re-initialise) the shuffled bag for this round
    bagRef.current = new ShuffledBag(allItems);
    stopPhysicsLoop();
    presentNextItem();
    startPhysicsLoop();
  }

  /**
   * Draw the next item from the bag, build its bubbles, and speak ONLY its target.
   * Called at round start and after each correct tap.
   */
  function presentNextItem() {
    const bag = bagRef.current;
    if (!bag) return;

    const item = bag.next();
    currentItemRef.current = item;
    statsRef.current.sounds_played += 1;

    setPortalPulsing(true);
    setTimeout(() => setPortalPulsing(false), 700);

    // Cancel any in-progress speech, then speak the "listen" cue followed by
    // only the target letter/word — never queue up multiple items.
    cancelSpeech();
    speak(t('bubbles_listen'), lang);

    const listenMs = 900;
    setTimeout(() => {
      // Re-check we're still playing (user might have navigated away)
      if (roundPhaseRef.current !== 'playing') return;

      cancelSpeech();
      speak(item.target, lang);
      spawnBubbles(item);

      if (!roundStartedRef.current) {
        const soundMs = Math.max(600, item.target.length * 220 + 200);
        setTimeout(() => {
          if (roundPhaseRef.current === 'playing') {
            roundStartedRef.current = true;
            timerActiveRef.current = true;
            timerElapsedRef.current = 0;
            beepPlayedRef.current = false;
            prevSecsRef.current = ROUND_SECONDS;
          }
        }, soundMs);
      }
    }, listenMs);
  }

  /**
   * Repeat the current target letter — used on wrong tap and replay button.
   * Cancels any in-progress speech first.
   */
  function speakCurrentTarget() {
    const item = currentItemRef.current;
    if (!item || roundPhaseRef.current !== 'playing') return;
    cancelSpeech();
    speak(item.target, lang);
  }

  // ── Bubble tap ──────────────────────────────────────────────────────────────
  function handleBubbleTap(idx: number) {
    if (roundPhaseRef.current !== 'playing') return;
    const meta = bubbleMetaRef.current[idx];
    const phys = physicsRef.current[idx];
    if (!meta || !phys || phys.burst) return;
    // Double-tap guard: ignore if still within red lock window
    if (meta.red && performance.now() < meta.wrongRedUntil) return;

    statsRef.current.total_taps += 1;

    if (meta.isCorrect) {
      if (tapFirstRef.current) {
        statsRef.current.correct_first_tap += 1;
      }
      tapFirstRef.current = false;

      // Pop sound plays on correct burst
      playBubblePop();

      // Mark burst in both meta and physics, then sync React so the burst animation fires
      meta.burst = true;
      phys.burst = true;
      syncRenderBubbles();

      setMood('celebrate');
      const praiseKey = PRAISE_KEYS[praiseIdxRef.current % PRAISE_KEYS.length];
      praiseIdxRef.current += 1;
      // Cancel current speech, then speak praise after the pop settles
      setTimeout(() => {
        cancelSpeech();
        speak(t(praiseKey), lang);
      }, 100);

      setTimeout(() => {
          setCrystalsLit((c) => {
            const newCount = Math.min(c + 1, MAX_CRYSTALS);
            statsRef.current.crystals_lit = newCount;
            if (newCount >= MAX_CRYSTALS) {
              timerActiveRef.current = false;
              statsRef.current.finished_early = true;
              stopCountdownClip(); // stop countdown immediately on early finish
              stopWrongAnswer();   // stop wrong-answer sound on early finish
              // Play win song, then speak praise, then show summary
              void playWinSong().then(() => {
                speak(t('bubbles_early_win_spoken'), lang, { queue: false });
              });
            setTimeout(() => {
              if (roundPhaseRef.current === 'playing') {
                setRoundPhase('summary');
                setShowSummary(true);
                void submitSession();
              }
            }, 1200);
          } else if (roundPhaseRef.current === 'playing') {
            setTimeout(() => {
              setMood('idle');
              presentNextItem();
            }, 700);
          }
          return newCount;
        });
      }, 600);
    } else {
      tapFirstRef.current = false;
      if (meta.phoneme_category) {
        statsRef.current.errors[meta.phoneme_category] =
          (statsRef.current.errors[meta.phoneme_category] ?? 0) + 1;
      }

      // Wrong tap: turn bubble red — sync React so the red SVG is rendered
      meta.red = true;
      meta.wrongRedUntil = performance.now() + WRONG_RED_GUARD_MS;
      syncRenderBubbles();
      setMood('oops');

      // Play wrong-answer sound, then (after it ends) speak "Try again" + target.
      // Using .then() so speech never talks over the sound.
      // The double-tap guard (400 ms) means at most one call per wrong tap.
      void playWrongAnswer(WRONG_SOUND_MAX_SECONDS).then(() => {
        if (roundPhaseRef.current !== 'playing') return;
        cancelSpeech();
        speak(t('bubbles_try_again'), lang);
        setTimeout(() => speakCurrentTarget(), 600);
      });

      // Clear red after WRONG_RED_MS (bubble fades back to normal and can be tapped)
      setTimeout(() => {
        const m = bubbleMetaRef.current[idx];
        if (m) { m.red = false; }
        syncRenderBubbles();
        setMood('idle');
      }, WRONG_RED_MS);
    }
  }

  function handleBubblePtrDown(idx: number) {
    const p = physicsRef.current[idx];
    if (p) { p.frozen = true; }
  }

  function handleBubblePtrUp(idx: number) {
    const p = physicsRef.current[idx];
    if (p) { p.frozen = false; }
  }

  // ── Replay ──────────────────────────────────────────────────────────────────
  function handleReplay() {
    if (roundPhase !== 'playing') return;
    statsRef.current.replay_count += 1;
    speakCurrentTarget();
  }

  // ── Time's up sequence ───────────────────────────────────────────────────────
  function handleTimeUp() {
    if (roundPhaseRef.current !== 'playing') return;
    setRoundPhase('timesup_message');
    setTimerDrain(0);
    setTimerSecsLeft(0);
    setTimesUpVisible(true);

    // Stop any in-progress wrong-answer sound so it doesn't overlap times-up
    stopWrongAnswer();

    // Let the final tick (~0.5 s) finish before the times-up sound plays,
    // then play the times-up sound and follow with the spoken phrase.
    setTimeout(() => {
      playTimesUp();
    }, 520);

    setTimeout(() => {
      setMood('speaking');
      speak(t('bubbles_times_up_spoken'), lang);
    }, 700);

    // Start settle sequence
    setTimeout(() => {
      setRoundPhase('bubbles_settling');
      const { w } = getPlayAreaSize();
      const radius = bubbleSizeRef.current / 2;
      const active = physicsRef.current.filter((p) => !p.burst);
      const targets = buildSettlePositions(active.length, w, radius);
      active.forEach((p, i) => {
        p.settling = true;
        p.settleX = targets[i]?.x ?? p.x;
        p.settleY = targets[i]?.y ?? p.y;
      });

      // Wait until all settled
      const checkSettled = () => {
        const allSettled = physicsRef.current
          .filter((p) => !p.burst)
          .every((p) => p.settled || p.settling && p.x === p.settleX && p.y === p.settleY);
        if (allSettled) {
          stopPhysicsLoop();
          setTimeout(() => {
            setRoundPhase('summary');
            setShowSummary(true);
            setMood('idle');
            void submitSession();
          }, 400);
        } else {
          setTimeout(checkSettled, 200);
        }
      };
      setTimeout(checkSettled, 1600);
    }, 1800);
  }

  // ── Session submission (unchanged payload) ───────────────────────────────────
  async function submitSession() {
    if (submittedRef.current) return;
    submittedRef.current = true;

    const stats = statsRef.current;
    const accuracy =
      stats.total_taps > 0 ? stats.correct_first_tap / stats.total_taps : null;
    const now = new Date().toISOString();

    try {
      const res = await api.post('/api/child/sessions', {
        client_session_id: stats.client_session_id,
        game_type: 'echo_galaxy',
        started_at: stats.started_at,
        ended_at: now,
        level: phase,
        score: stats.crystals_lit,
        attempts: stats.total_taps,
        errors: { phoneme_categories: stats.errors },
        self_reported_count: 0,
        metadata: {
          total_moves: stats.total_taps,
          wrong_moves: stats.total_taps - stats.correct_first_tap,
          completion_time_ms: Date.now() - new Date(stats.started_at).getTime(),
          tutorial_replays: stats.replay_count,
          accuracy,
          mode: 'bubbles',
          sounds_played: stats.sounds_played,
          crystals_lit: stats.crystals_lit,
          replay_count: stats.replay_count,
          timer_enabled: stats.timer_enabled,
          finished_early: stats.finished_early,
          round_seconds: ROUND_SECONDS,
        },
      });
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
  }

  // ── Active bubbles (non-burst, for Tab order) ────────────────────────────────
  const activeBubbleCount = renderBubbles.filter((b) => !b.burst).length;

  // ── Summary screen ───────────────────────────────────────────────────────────
  if (showSummary) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
          position: 'relative',
        }}
      >
        <StarBackground intensity="calm" />
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.55, type: 'spring' }}
          style={{
            zIndex: 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 'var(--game-gap)',
            textAlign: 'center',
            width: '100%',
            maxWidth: 520,
          }}
        >
          <div
            aria-live="polite"
            style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}
          >
            {Array.from({ length: MAX_CRYSTALS }, (_, i) => (
              <Crystal key={i} idx={i} lit={i < statsRef.current.crystals_lit} />
            ))}
          </div>

          {!rewardDone && (
            <LevelRewardStars
              starsEarned={starsEarned}
              totalStarsBefore={totalStarsBefore}
              totalStarsAfter={totalStarsAfter}
              lang={lang}
              characterKey={characterKey}
              onDone={() => setRewardDone(true)}
            />
          )}

          {rewardDone && (
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => { setRewardDone(false); setShowSummary(false); startRound(); }}
                style={{
                  minHeight: 'var(--game-btn)', padding: '1rem 2rem',
                  background: 'linear-gradient(135deg, #a78bfa 0%, #7c3aed 100%)',
                  border: 'none', borderRadius: '1rem', color: '#fff',
                  fontWeight: 700, fontSize: 'clamp(1rem, 2vw, 1.3rem)', cursor: 'pointer',
                }}
                lang={isHindi ? 'hi' : undefined}
              >
                {t('bubbles_play_again')}
              </button>
              <button
                type="button"
                onClick={onSwitchMode}
                style={{
                  minHeight: 'var(--game-btn)', padding: '1rem 2rem',
                  background: 'rgba(123,97,255,0.2)',
                  border: '1.5px solid rgba(123,97,255,0.4)',
                  borderRadius: '1rem', color: '#fff',
                  fontWeight: 600, fontSize: 'clamp(1rem, 2vw, 1.3rem)', cursor: 'pointer',
                }}
                lang={isHindi ? 'hi' : undefined}
              >
                {t('bubbles_switch_mode')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/child/dashboard')}
                style={{
                  minHeight: 'var(--game-btn)', padding: '1rem 2rem',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '1rem', color: 'rgba(255,255,255,0.7)',
                  fontWeight: 600, fontSize: 'clamp(1rem, 2vw, 1.3rem)', cursor: 'pointer',
                }}
                lang={isHindi ? 'hi' : undefined}
              >
                {t('bubbles_back')}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  // ── Idle / start screen ───────────────────────────────────────────────────────
  if (roundPhase === 'idle') {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}
      >
        <StarBackground intensity="calm" />
        <div style={{ zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--game-gap)' }}>
          <CharacterAvatar characterKey={characterKey} mood="wave" size={160} />
          <Portal pulsing={false} />
          <div style={{ display: 'flex', gap: '10px' }}>
            {Array.from({ length: MAX_CRYSTALS }, (_, i) => (
              <Crystal key={i} idx={i} lit={false} />
            ))}
          </div>
          <button
            type="button"
            onClick={startRound}
            style={{
              minHeight: 'var(--game-btn)', padding: '1rem 3rem',
              background: 'linear-gradient(135deg, #a78bfa 0%, #7c3aed 100%)',
              border: 'none', borderRadius: '1rem', color: '#fff',
              fontWeight: 700, fontSize: 'clamp(1.1rem, 2vw, 1.4rem)', cursor: 'pointer',
              boxShadow: '0 0 24px rgba(124,58,237,0.6)',
            }}
            lang={isHindi ? 'hi' : undefined}
          >
            <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 10 }}>
              <polygon points="5,3 19,12 5,21" />
            </svg>
            {t('bubbles_play_again')}
          </button>
          <button
            type="button"
            onClick={onSwitchMode}
            style={{
              minHeight: 'var(--game-btn)', padding: '0.9rem 2rem',
              background: 'none', border: '1.5px solid rgba(255,255,255,0.25)',
              borderRadius: '0.875rem', color: 'rgba(255,255,255,0.75)',
              fontWeight: 600, fontSize: 'clamp(1rem, 2vw, 1.2rem)', cursor: 'pointer',
            }}
            lang={isHindi ? 'hi' : undefined}
          >
            {t('bubbles_switch_mode')}
          </button>
        </div>
      </div>
    );
  }

  // ── Game / settling screen ────────────────────────────────────────────────────
  const bubbleSize = bubbleSizeRef.current;

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <StarBackground intensity="calm" />

      {/* ── Top bar ─────────────────────────────────────────────────────────── */}
      <div
        style={{
          position: 'relative',
          zIndex: 3,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.75rem 1.5rem',
          background: 'rgba(13,16,53,0.7)',
          borderBottom: '1px solid rgba(123,97,255,0.18)',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={() => navigate('/child/dashboard')}
          aria-label={t('bubbles_back')}
          style={{
            background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)',
            cursor: 'pointer', padding: '0.4rem',
            minHeight: 'var(--game-nav)', minWidth: 'var(--game-nav)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        {/* Crystal row */}
        <div
          role="status"
          aria-label={`${t('bubbles_crystals_label')}: ${crystalsLit}`}
          style={{ display: 'flex', gap: '6px', alignItems: 'center' }}
        >
          {Array.from({ length: MAX_CRYSTALS }, (_, i) => (
            <motion.div
              key={i}
              animate={i === crystalsLit - 1 ? { scale: [1, 1.3, 1] } : {}}
              transition={{ duration: 0.5 }}
            >
              <Crystal idx={i} lit={i < crystalsLit} />
            </motion.div>
          ))}
        </div>

        {/* Replay + StarVault */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={handleReplay}
            aria-label={t('bubbles_replay_label')}
            disabled={roundPhase !== 'playing' || isSpeaking}
            style={{
              width: 'var(--game-nav)', height: 'var(--game-nav)', borderRadius: '50%',
              background: 'rgba(0,194,255,0.15)',
              border: '2px solid rgba(0,194,255,0.35)',
              color: '#00c2ff', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              opacity: roundPhase !== 'playing' || isSpeaking ? 0.4 : 1,
              transition: 'opacity 0.2s',
            }}
          >
            <SpeakerIcon width={28} height={28} />
          </button>
          <StarVault />
        </div>
      </div>

      {/* ── Portal + timer + guide row ────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.5rem',
          padding: '0.75rem 1rem',
          flexShrink: 0,
          position: 'relative',
          zIndex: 2,
        }}
      >
        <Portal pulsing={portalPulsing} />

        {/* 30-second timer ring — centre top */}
        {timerEnabled && (
          <TimerRing
            drainPct={timerDrain}
            secsLeft={timerSecsLeft}
            warning={timerWarning}
            reduced={reduced}
          />
        )}

        {/* Guide character */}
        <div
          style={{
            background: 'rgba(13,16,53,0.55)',
            border: '1px solid rgba(123,97,255,0.25)',
            borderRadius: '0.875rem',
            padding: '0.4rem',
          }}
        >
          <CharacterAvatar characterKey={characterKey} mood={mood} size={90} />
        </div>
      </div>

      {/* Hindi voice notice */}
      {voiceMissing && isHindi && (
        <p
          style={{
            position: 'relative', zIndex: 2,
            margin: '0.25rem 1rem 0',
            fontSize: '0.8rem', color: 'rgba(255,215,0,0.8)',
            textAlign: 'center',
            flexShrink: 0,
          }}
          lang="hi"
        >
          {t('voice_missing_notice')}
        </p>
      )}

      {/* ── Bubble play area (fills remaining viewport) ─────────────────── */}
      <div
        ref={playAreaRef}
        style={{
          flex: 1,
          position: 'relative',
          overflow: 'hidden',
          minHeight: '200px',
        }}
        aria-live="polite"
        aria-label={t('bubbles_crystals_label')}
      >
        {renderBubbles.map((b, idx) => {
          const isActive = !b.burst;
          const activeIdx = renderBubbles.slice(0, idx + 1).filter((bb) => !bb.burst).length - 1;
          const sz = bubbleSize;

          return (
            <div
              key={b.id}
              ref={(el) => {
                bubbleDomRefs.current[idx] = el;
                // Bug B fix: write initial transform synchronously when the element
                // is first attached so it appears at the correct spawn position
                // even before the RAF loop fires its next frame.
                if (el) {
                  const p = physicsRef.current[idx];
                  if (p && !p.burst) {
                    el.style.transform = `translate3d(${p.x}px,${p.y}px,0)`;
                  }
                }
              }}
              aria-hidden={b.burst}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                // Bug A fix: explicit dimensions so the wrapper has real size.
                // (contain: layout paint was removed — it clips children in a 0×0 box)
                width: sz,
                height: sz,
                willChange: 'transform',
                pointerEvents: isActive ? 'auto' : 'none',
                zIndex: isActive ? 2 : 1,
              }}
            >
              <div style={{ position: 'relative' }}>
                <SparklesBurst show={b.burst} />
                <Bubble
                  letter={b.letter}
                  onTap={() => handleBubbleTap(idx)}
                  onPointerDown={() => handleBubblePtrDown(idx)}
                  onPointerUp={() => handleBubblePtrUp(idx)}
                  burst={b.burst}
                  red={b.red}
                  size={sz}
                  itemFont={itemFont}
                  isHindi={isHindi}
                  tabIndex={isActive ? (activeIdx === 0 ? 0 : -1) : -1}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Time's up overlay ─────────────────────────────────────────────── */}
      <AnimatePresence>
        {timesUpVisible && (
          <motion.div
            key="timesup"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, type: 'spring' }}
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 20,
              pointerEvents: 'none',
            }}
            aria-live="assertive"
            role="status"
          >
            <div
              style={{
                padding: '1.25rem 2.5rem',
                background: 'rgba(13,16,53,0.88)',
                border: '2px solid rgba(248,113,113,0.6)',
                borderRadius: '1.25rem',
                textAlign: 'center',
              }}
            >
              <span
                lang={isHindi ? 'hi' : undefined}
                style={{
                  fontSize: 'clamp(2rem, 8vw, 3.5rem)',
                  fontWeight: 900,
                  color: '#fca5a5',
                  lineHeight: 1.1,
                  display: 'block',
                  letterSpacing: isHindi ? '0.02em' : '0.04em',
                }}
              >
                {t('bubbles_times_up')}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        button:focus-visible .bubble-focus-ring {
          stroke: rgba(167,139,250,0.9) !important;
        }
        @keyframes bubble-shake {
          0%   { transform: translate(-50%,-50%) translateX(0);      }
          15%  { transform: translate(-50%,-50%) translateX(-6px);   }
          30%  { transform: translate(-50%,-50%) translateX(6px);    }
          45%  { transform: translate(-50%,-50%) translateX(-5px);   }
          60%  { transform: translate(-50%,-50%) translateX(5px);    }
          75%  { transform: translate(-50%,-50%) translateX(-3px);   }
          90%  { transform: translate(-50%,-50%) translateX(3px);    }
          100% { transform: translate(-50%,-50%) translateX(0);      }
        }
        .bubble-shake {
          animation: bubble-shake 0.60s ease-in-out;
        }
        @media (prefers-reduced-motion: reduce) {
          .bubble-shake { animation: none !important; }
          * { animation-duration: 0.001ms !important; transition-duration: 0.001ms !important; }
        }
      `}</style>
    </div>
  );
}
