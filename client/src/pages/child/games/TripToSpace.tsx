/**
 * TripToSpace.tsx — Phase 4: Trip to Space maze game
 *
 * Rules:
 *   - Seeded, solvable maze. 4x4 (L1-3), 6x6 (L4-6), 8x8 (L7+)
 *   - Player token: small SVG spaceship. Goal: child's character (oops/idle mood)
 *   - Controls: 4 arrow buttons (48px+) + keyboard arrows
 *   - Tutorial on L1: guide highlights each arrow button
 *   - Every valid move: ship glides, guide speaks direction
 *   - Wall hit: bump animation, guide says "Oops", character mood = oops
 *   - Rescue: character celebrates, star burst, +points badge
 *   - NO timer; completion_time_ms recorded silently
 *   - Session submitted on level complete; next_level from server response
 *   - Resuming: reads current_level from child_game_progress
 */

import {
  useEffect, useCallback, useRef, useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { StarBackground, GlassCard, GlowButton } from '../../../components/common';
import CharacterAvatar from '../../../components/child/characters/CharacterAvatar';
import type { CharacterMood } from '../../../components/child/characters/AstroSvg';
import { useSpeechSynthesis } from '../../../hooks/useSpeechSynthesis';
import { useChildStore } from '../../../store/childStore';
import { useGameStore } from '../../../store/gameStore';
import { api } from '../../../services/api';
import LevelRewardStars from '../../../components/child/LevelRewardStars';
import StarVault from '../../../components/child/StarVault';
import {
  generateMaze,
  advanceObstacles,
  isObstacleAt,
  hasWall,
  type MazeState,
  type MazeCell,
} from '../../../lib/maze';
import { SpeakerIcon } from '../../../components/common/icons';
import { stopWinSong } from '../../../services/soundService';

// ── Direction type ────────────────────────────────────────────────────────────

type Dir = 'up' | 'down' | 'left' | 'right';

// ── Spaceship SVG token ───────────────────────────────────────────────────────

function ShipToken({ size = 36, bumping = false }: { size?: number; bumping?: boolean }) {
  return (
    <motion.svg
      width={size} height={size}
      viewBox="0 0 36 36"
      aria-hidden="true"
      animate={bumping ? { x: [0, 4, -4, 0], transition: { duration: 0.35, ease: 'easeInOut' } } : {}}
    >
      {/* Body */}
      <ellipse cx="18" cy="22" rx="9" ry="11" fill="#7b61ff" stroke="#a58fff" strokeWidth="1.2" />
      {/* Nose */}
      <path d="M12 20 L18 6 L24 20 Z" fill="#a58fff" />
      {/* Window */}
      <circle cx="18" cy="19" r="4" fill="#0d1035" stroke="#b8e0ff" strokeWidth="1" />
      <circle cx="17" cy="18" r="1.5" fill="#b8e0ff" opacity="0.6" />
      {/* Fins */}
      <path d="M12 26 L8 32 L12 30 Z" fill="#5540cc" />
      <path d="M24 26 L28 32 L24 30 Z" fill="#5540cc" />
      {/* Flame */}
      <ellipse cx="18" cy="34" rx="3.5" ry="4" fill="#ff9a3c" opacity="0.85" />
      <ellipse cx="18" cy="35" rx="2" ry="2.5" fill="#ffe066" opacity="0.8" />
    </motion.svg>
  );
}

// ── Arrow Button ──────────────────────────────────────────────────────────────

type ArrowDir = 'up' | 'down' | 'left' | 'right';

const ARROW_PATHS: Record<ArrowDir, string> = {
  up:    'M12 19 L20 7 L28 19',
  down:  'M12 13 L20 25 L28 13',
  left:  'M21 10 L9 20 L21 30',
  right: 'M11 10 L23 20 L11 30',
};

function ArrowButton({
  dir,
  label,
  onPress,
  highlighted,
  disabled,
}: {
  dir: ArrowDir;
  label: string;
  onPress: () => void;
  highlighted?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onPress}
      disabled={disabled}
      style={{
        width: 'var(--game-btn)',
        height: 'var(--game-btn)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '4px',
        background: highlighted
          ? 'rgba(255,215,0,0.28)'
          : 'rgba(123,97,255,0.18)',
        border: highlighted
          ? '2.5px solid #ffe066'
          : '2px solid rgba(123,97,255,0.45)',
        borderRadius: '1.25rem',
        cursor: disabled ? 'default' : 'pointer',
        boxShadow: highlighted ? '0 0 20px rgba(255,215,0,0.6)' : 'none',
        transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
        outline: 'none',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        opacity: disabled ? 0.4 : 1,
      }}
      onFocus={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 0 0 3px rgba(123,97,255,0.6)'; }}
      onBlur={(e)  => { (e.currentTarget as HTMLButtonElement).style.boxShadow = highlighted ? '0 0 20px rgba(255,215,0,0.6)' : 'none'; }}
    >
      <svg width="42" height="42" viewBox="0 0 32 32" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={ARROW_PATHS[dir]} />
      </svg>
      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-text)', letterSpacing: '0.04em' }}>
        {label}
      </span>
    </button>
  );
}

// ── Star burst after rescue ───────────────────────────────────────────────────

function StarBurst() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.2 }}
      animate={{ opacity: [0, 1, 0], scale: [0.2, 1.6, 2.2], transition: { duration: 1.1, ease: 'easeOut' } }}
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      aria-hidden="true"
    >
      <svg width="160" height="160" viewBox="0 0 160 160">
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((angle) => (
          <line
            key={angle}
            x1="80" y1="80"
            x2={80 + Math.cos((angle * Math.PI) / 180) * 70}
            y2={80 + Math.sin((angle * Math.PI) / 180) * 70}
            stroke="#ffe066"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.85"
          />
        ))}
        <circle cx="80" cy="80" r="12" fill="#ffe066" opacity="0.9" />
      </svg>
    </motion.div>
  );
}

// ── Points badge ──────────────────────────────────────────────────────────────

function PointsBadge({ points, label }: { points: number; label: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -20, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.5, type: 'spring' } }}
      exit={{ opacity: 0, y: -30, transition: { duration: 0.5 } }}
      style={{
        position: 'absolute',
        top: '12px',
        left: '50%',
        transform: 'translateX(-50%)',
        background: 'rgba(255,215,0,0.18)',
        border: '1.5px solid #ffe066',
        borderRadius: '2rem',
        padding: '0.3rem 1rem',
        color: '#ffe066',
        fontWeight: 700,
        fontSize: '1.1rem',
        letterSpacing: '0.06em',
        zIndex: 30,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </motion.div>
  );
}

// ── Obstacle SVG token ────────────────────────────────────────────────────────

function ObstacleToken({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="13" fill="rgba(255,60,60,0.18)" stroke="#ff4444" strokeWidth="1.5" />
      <circle cx="14" cy="14" r="7" fill="#ff4444" opacity="0.7" />
      <line x1="8" y1="8" x2="20" y2="20" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="20" y1="8" x2="8" y2="20" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

// ── Tutorial step type ────────────────────────────────────────────────────────

type TutorialStep = 'intro' | 'arrows' | 'up' | 'down' | 'left' | 'right' | 'done';

// ── Game state ────────────────────────────────────────────────────────────────

interface GamePhase {
  phase: 'playing' | 'rescued' | 'submitting' | 'level_complete';
  pointsEarned: number;
  nextLevel: number;
}

// ── Main component ────────────────────────────────────────────────────────────

export default function TripToSpace() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const updatePoints = useChildStore((s) => s.updatePoints);
  const updateStars = useChildStore((s) => s.updateStars);
  const setSelectedGame = useGameStore((s) => s.setSelectedGame);
  const setLastSpokenLine = useGameStore((s) => s.setLastSpokenLine);
  const { speak, replay, isSpeaking } = useSpeechSynthesis();

  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';
  const characterKey = profile?.character_model_key ?? 'astro';

  // Level from game progress (default 1)
  const savedLevel = profile?.child_game_progress
    ?.find(p => p.game_type === 'trip_to_space')?.current_level ?? 1;

  const [level, setLevel] = useState(savedLevel);
  const [maze, setMaze] = useState<MazeState>(() => generateMaze(level, level * 137));
  const [playerPos, setPlayerPos] = useState<MazeCell>(maze.start);
  const [obstacles, setObstacles] = useState(maze.obstacles);
  const [gamePhase, setGamePhase] = useState<GamePhase>({
    phase: 'playing', pointsEarned: 0, nextLevel: level + 1,
  });
  const [starsEarned, setStarsEarned] = useState<0 | 1 | 2 | 3>(0);
  const [totalStarsBefore, setTotalStarsBefore] = useState(0);
  const [totalStarsAfter, setTotalStarsAfter] = useState(0);
  const [showReward, setShowReward] = useState(false);
  const [rewardDone, setRewardDone] = useState(false);
  const [characterMood, setCharacterMood] = useState<CharacterMood>('idle');
  const [bumping, setBumping] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  const [showPoints, setShowPoints] = useState(false);
  const [highlightDir, setHighlightDir] = useState<Dir | null>(null);
  const [tutorialStep, setTutorialStep] = useState<TutorialStep>(level === 1 ? 'intro' : 'done');
  const [inputLocked, setInputLocked] = useState(level === 1); // locked during tutorial

  // Session tracking
  const sessionId = useRef(crypto.randomUUID());
  const startedAt = useRef(new Date().toISOString());
  const totalMoves = useRef(0);
  const wrongMoves = useRef(0);
  const tutorialReplays = useRef(0);

  useEffect(() => {
    setSelectedGame('trip-to-space');
    return () => stopWinSong();
  }, [setSelectedGame]);

  // ── Speak helper ───────────────────────────────────────────────────────────

  const say = useCallback((key: string, opts?: Record<string, unknown>) => {
    const line = t(key, opts);
    setLastSpokenLine(line);
    speak(line, lang);
  }, [t, lang, speak, setLastSpokenLine]);

  // ── Re-speak on language change ────────────────────────────────────────────

  const prevLang = useRef(lang);
  useEffect(() => {
    if (lang !== prevLang.current) {
      prevLang.current = lang;
      if (gamePhase.phase === 'playing') {
        say('trip_resume', { level });
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // ── Tutorial sequence ─────────────────────────────────────────────────────

  const TUTORIAL_STEPS: TutorialStep[] = ['intro', 'arrows', 'up', 'down', 'left', 'right', 'done'];
  const TUTORIAL_KEYS: Partial<Record<TutorialStep, string>> = {
    intro: 'trip_tutorial_intro',
    arrows: 'trip_tutorial_arrows',
    up: 'trip_tutorial_up',
    down: 'trip_tutorial_down',
    left: 'trip_tutorial_left',
    right: 'trip_tutorial_right',
  };
  const TUTORIAL_HIGHLIGHT: Partial<Record<TutorialStep, Dir>> = {
    up: 'up', down: 'down', left: 'left', right: 'right',
  };

  useEffect(() => {
    if (tutorialStep === 'done') {
      setHighlightDir(null);
      setInputLocked(false);
      say('trip_resume', { level });
      return;
    }
    const key = TUTORIAL_KEYS[tutorialStep];
    if (key) say(key);
    setHighlightDir(TUTORIAL_HIGHLIGHT[tutorialStep] ?? null);
    // Auto-advance tutorial after speech completes (fallback 2.5s)
    const timer = window.setTimeout(() => {
      const idx = TUTORIAL_STEPS.indexOf(tutorialStep);
      const next = TUTORIAL_STEPS[idx + 1];
      if (next) setTutorialStep(next);
    }, 2500);
    return () => window.clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutorialStep]);

  // ── Update character mood based on speech ────────────────────────────────

  useEffect(() => {
    if (gamePhase.phase !== 'playing' && gamePhase.phase !== 'level_complete') return;
    setCharacterMood(isSpeaking ? 'speaking' : 'idle');
  }, [isSpeaking, gamePhase.phase]);

  // ── Move logic ───────────────────────────────────────────────────────────

  const move = useCallback((dir: Dir) => {
    if (inputLocked || gamePhase.phase !== 'playing') return;

    const { row: pr, col: pc } = playerPos;
    const deltas: Record<Dir, [number, number]> = {
      up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1],
    };
    const [dr, dc] = deltas[dir];
    const nr = pr + dr; const nc = pc + dc;

    totalMoves.current++;

    // Out of bounds or wall
    if (
      nr < 0 || nr >= maze.size ||
      nc < 0 || nc >= maze.size ||
      hasWall(maze.walls, pr, pc, nr, nc)
    ) {
      wrongMoves.current++;
      setBumping(true);
      window.setTimeout(() => setBumping(false), 400);
      setCharacterMood('oops');
      say('trip_wall');
      window.setTimeout(() => setCharacterMood('idle'), 1800);
      return;
    }

    // Obstacle in destination
    if (isObstacleAt(obstacles, nr, nc)) {
      wrongMoves.current++;
      setBumping(true);
      window.setTimeout(() => setBumping(false), 400);
      setCharacterMood('oops');
      say('trip_obstacle_hit');
      window.setTimeout(() => setCharacterMood('idle'), 1800);
      return;
    }

    // Valid move
    const moveKey: Record<Dir, string> = {
      up: 'trip_move_up', down: 'trip_move_down',
      left: 'trip_move_left', right: 'trip_move_right',
    };
    say(moveKey[dir]);

    const newPos: MazeCell = { row: nr, col: nc };
    setPlayerPos(newPos);
    setObstacles(advanceObstacles(obstacles));

    // Reached goal?
    if (nr === maze.goal.row && nc === maze.goal.col) {
      handleRescue();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerPos, maze, obstacles, inputLocked, gamePhase.phase, say]);

  // ── Keyboard ──────────────────────────────────────────────────────────────

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const map: Record<string, Dir> = {
        ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      };
      const dir = map[e.key];
      if (dir) { e.preventDefault(); move(dir); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  // ── Rescue sequence ───────────────────────────────────────────────────────

  async function handleRescue() {
    setInputLocked(true);
    setCharacterMood('celebrate');
    setShowBurst(true);
    say('trip_rescue');
    window.setTimeout(() => setShowBurst(false), 1300);

    // Submit session
    const endedAt = new Date().toISOString();
    setGamePhase(p => ({ ...p, phase: 'submitting' }));

    try {
      const res = await api.post('/api/child/sessions', {
        client_session_id: sessionId.current,
        game_type: 'trip_to_space',
        started_at: startedAt.current,
        ended_at: endedAt,
        level,
        score: Math.max(0, 100 - wrongMoves.current * 5),
        attempts: 1,
        errors: {},
        self_reported_count: 0,
        metadata: {
          total_moves: totalMoves.current,
          wrong_moves: wrongMoves.current,
          completion_time_ms: Date.now() - new Date(startedAt.current).getTime(),
          tutorial_replays: tutorialReplays.current,
        },
      });
      const { points_earned, total_points, points_balance, next_level, stars_earned, total_stars } = res.data;
      updatePoints(total_points, points_balance);
      const before = profile?.total_stars ?? 0;
      setStarsEarned((stars_earned ?? 0) as 0 | 1 | 2 | 3);
      setTotalStarsBefore(before);
      setTotalStarsAfter(total_stars ?? before + (stars_earned ?? 0));
      if (total_stars != null) updateStars(total_stars);
      setGamePhase({ phase: 'level_complete', pointsEarned: points_earned, nextLevel: next_level });
      setShowPoints(true);
      setShowReward(true);
      window.setTimeout(() => setShowPoints(false), 3000);
    } catch {
      // Network error — still show completion with local points estimate
      const pts = level * 10;
      const before = profile?.total_stars ?? 0;
      setStarsEarned(0);
      setTotalStarsBefore(before);
      setTotalStarsAfter(before);
      setGamePhase({ phase: 'level_complete', pointsEarned: pts, nextLevel: level + 1 });
      setShowPoints(true);
      setShowReward(true);
      window.setTimeout(() => setShowPoints(false), 3000);
    }
  }

  // ── Start next level ─────────────────────────────────────────────────────

  function startNextLevel() {
    const next = gamePhase.nextLevel;
    setLevel(next);
    const newMaze = generateMaze(next, next * 137);
    setMaze(newMaze);
    setPlayerPos(newMaze.start);
    setObstacles(newMaze.obstacles);
    setCharacterMood('idle');
    setGamePhase({ phase: 'playing', pointsEarned: 0, nextLevel: next + 1 });
    setTutorialStep('done');
    setInputLocked(false);
    setShowReward(false);
    setRewardDone(false);
    sessionId.current = crypto.randomUUID();
    startedAt.current = new Date().toISOString();
    totalMoves.current = 0;
    wrongMoves.current = 0;
    tutorialReplays.current = 0;
    say('trip_resume', { level: next });
  }

  // ── Render helpers ────────────────────────────────────────────────────────

  // Larger cells: 4×4 fills ~80% of a 480px container (96px each),
  // 6×6 uses 72px, 8×8 uses 56px — scales with viewport via clamp below.
  const CELL_SIZE_PX = maze.size === 4 ? 96 : maze.size === 6 ? 72 : 56;

  function renderMaze() {
    return (
      <div
        role="grid"
        aria-label={t('trip_level', { level })}
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${maze.size}, ${CELL_SIZE_PX}px)`,
          gridTemplateRows: `repeat(${maze.size}, ${CELL_SIZE_PX}px)`,
          gap: 0,
          position: 'relative',
        }}
      >
        {Array.from({ length: maze.size }, (_, row) =>
          Array.from({ length: maze.size }, (_, col) => {
            const isStart = row === maze.start.row && col === maze.start.col;
            const isGoal  = row === maze.goal.row  && col === maze.goal.col;
            const isPlayer = playerPos.row === row && playerPos.col === col;
            const isObstacle = isObstacleAt(obstacles, row, col);

            // Wall borders
            const wallTop    = row > 0 && hasWall(maze.walls, row - 1, col, row, col);
            const wallBottom = row < maze.size - 1 && hasWall(maze.walls, row, col, row + 1, col);
            const wallLeft   = col > 0 && hasWall(maze.walls, row, col - 1, row, col);
            const wallRight  = col < maze.size - 1 && hasWall(maze.walls, row, col, row, col + 1);
            // Outer boundary walls
            const outerTop    = row === 0;
            const outerBottom = row === maze.size - 1;
            const outerLeft   = col === 0;
            const outerRight  = col === maze.size - 1;

            const WALL_COLOR = 'rgba(123,97,255,0.75)';
            const WALL_W = '3px';

            const cellStyle: React.CSSProperties = {
              width: CELL_SIZE_PX,
              height: CELL_SIZE_PX,
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: isStart
                ? 'rgba(123,97,255,0.08)'
                : isGoal
                ? 'rgba(255,215,0,0.08)'
                : 'rgba(13,16,53,0.5)',
              borderTop:    (outerTop    || wallTop)    ? `${WALL_W} solid ${WALL_COLOR}` : '1px solid rgba(123,97,255,0.12)',
              borderBottom: (outerBottom || wallBottom) ? `${WALL_W} solid ${WALL_COLOR}` : '1px solid rgba(123,97,255,0.12)',
              borderLeft:   (outerLeft   || wallLeft)   ? `${WALL_W} solid ${WALL_COLOR}` : '1px solid rgba(123,97,255,0.12)',
              borderRight:  (outerRight  || wallRight)  ? `${WALL_W} solid ${WALL_COLOR}` : '1px solid rgba(123,97,255,0.12)',
              boxSizing: 'border-box',
            };

            return (
              <div key={`${row}-${col}`} style={cellStyle} role="gridcell" aria-label={`${row},${col}`}>
                {/* Goal glow */}
                {isGoal && (
                  <div style={{
                    position: 'absolute', inset: 4,
                    borderRadius: '0.5rem',
                    background: 'rgba(255,215,0,0.08)',
                    boxShadow: '0 0 14px 4px rgba(255,215,0,0.22)',
                    pointerEvents: 'none',
                  }} />
                )}

                {/* Guide character at goal */}
                {isGoal && !isPlayer && (
                  <div style={{ position: 'relative', zIndex: 3 }}>
                    <CharacterAvatar
                      characterKey={characterKey}
                      mood={characterMood}
                      size={Math.round(CELL_SIZE_PX * 0.85)}
                    />
                  </div>
                )}

                {/* Obstacle */}
                {isObstacle && (
                  <div style={{ position: 'absolute', zIndex: 4 }}>
                    <ObstacleToken size={Math.round(CELL_SIZE_PX * 0.6)} />
                  </div>
                )}

                {/* Player ship */}
                {isPlayer && (
                  <motion.div
                    key={`ship-${playerPos.row}-${playerPos.col}`}
                    initial={{ scale: 0.7, opacity: 0.6 }}
                    animate={{ scale: 1, opacity: 1, transition: { duration: 0.22, ease: 'easeOut' } }}
                    style={{ position: 'absolute', zIndex: 5 }}
                  >
                    <ShipToken size={Math.round(CELL_SIZE_PX * 0.72)} bumping={bumping} />
                  </motion.div>
                )}
              </div>
            );
          })
        )}
      </div>
    );
  }

  // ── Layout ────────────────────────────────────────────────────────────────

  const levelComplete = gamePhase.phase === 'level_complete';

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'flex-start',
      padding: 'clamp(0.5rem, 2vw, 1.5rem) clamp(0.5rem, 2vw, 1rem) 3rem',
      position: 'relative',
      userSelect: 'none',
    }}>
      <StarBackground intensity="calm" />

      {/* Top bar */}
      <div style={{
        width: '100%',
        maxWidth: '640px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '1rem',
        position: 'relative',
        zIndex: 5,
      }}>
        <span style={{ fontWeight: 700, fontSize: 'clamp(1.1rem, 2.5vw, 1.5rem)', color: 'var(--color-highlight)', letterSpacing: '0.06em' }}>
          {t('trip_level', { level })}
        </span>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <StarVault />
          {/* Replay last spoken line */}
          <button
            type="button"
            onClick={() => { tutorialReplays.current++; replay(); }}
            aria-label={t('replay')}
            title={t('replay')}
            style={{
              background: 'rgba(123,97,255,0.15)',
              border: '1.5px solid rgba(123,97,255,0.4)',
              borderRadius: '50%',
              width: 'var(--game-nav)', height: 'var(--game-nav)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'var(--color-text)',
            }}
          >
            <SpeakerIcon width={26} height={26} />
          </button>
        </div>
      </div>

      {/* Main game area */}
      <div style={{
        position: 'relative',
        zIndex: 2,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--game-gap)',
        width: '100%',
        maxWidth: '640px',
      }}>

        {/* Points badge */}
        <AnimatePresence>
          {showPoints && (
            <PointsBadge
              points={gamePhase.pointsEarned}
              label={t('trip_points_earned', { points: gamePhase.pointsEarned })}
            />
          )}
        </AnimatePresence>

        {/* Maze grid */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          {renderMaze()}
          {showBurst && <StarBurst />}
        </div>

        {/* Level complete panel */}
        {levelComplete && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            style={{ width: '100%' }}
          >
            <GlassCard style={{ textAlign: 'center', padding: '2rem 1.5rem' }}>
              {/* Star reward sequence */}
              {showReward && !rewardDone && (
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
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '1rem' }}>
                  <GlowButton variant="highlight" size="lg" onClick={startNextLevel}>
                    {t('trip_next')}
                  </GlowButton>
                  <GlowButton variant="ghost" size="lg" onClick={() => navigate('/child/dashboard')}>
                    {t('trip_back')}
                  </GlowButton>
                </div>
              )}
            </GlassCard>
          </motion.div>
        )}

        {/* Controls: 4 arrow buttons (D-pad layout) */}
        {!levelComplete && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'var(--game-btn) var(--game-btn) var(--game-btn)',
            gridTemplateRows: 'var(--game-btn) var(--game-btn)',
            gap: 'clamp(8px, 1.5vw, 16px)',
            userSelect: 'none',
          }}>
            {/* Row 1: [empty] [UP] [empty] */}
            <div />
            <ArrowButton dir="up"    label={t('trip_up')}    onPress={() => move('up')}    highlighted={highlightDir === 'up'}    disabled={inputLocked && tutorialStep !== 'done'} />
            <div />
            {/* Row 2: [LEFT] [DOWN] [RIGHT] */}
            <ArrowButton dir="left"  label={t('trip_left')}  onPress={() => move('left')}  highlighted={highlightDir === 'left'}  disabled={inputLocked && tutorialStep !== 'done'} />
            <ArrowButton dir="down"  label={t('trip_down')}  onPress={() => move('down')}  highlighted={highlightDir === 'down'}  disabled={inputLocked && tutorialStep !== 'done'} />
            <ArrowButton dir="right" label={t('trip_right')} onPress={() => move('right')} highlighted={highlightDir === 'right'} disabled={inputLocked && tutorialStep !== 'done'} />
          </div>
        )}
      </div>
    </div>
  );
}
