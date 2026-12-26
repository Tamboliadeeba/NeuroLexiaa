/**
 * MathMission.tsx — Phase 11 (amended + story mode): Two modes.
 *
 * MODE SELECT SCREEN
 *   Two big icon cards: "Numbers" (existing mode) and "Story" (new mode).
 *   Guide speaks the mode-select prompt. Each mode remembers its level.
 *
 * NUMBERS MODE (unchanged)
 *   STEP 1 — CHOOSE OPERATION
 *   STEP 2 — CHOOSE ANSWER
 *   8 questions per level. POST session with metadata.mode = "numbers".
 *
 * STORY MODE (new)
 *   Short space story problems read by guide.
 *   6 questions per level. POST session with metadata.mode = "story".
 *
 * Levels tracked separately per mode via savedProgress.phase:
 *   phase 1 = numbers mode level, phase 2 = story mode level (stored in DB)
 *
 * No timer, no negative language, prefers-reduced-motion respected.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';

import { StarBackground } from '../../../components/common';
import MathMissionScene from '../../../components/child/MathMissionScene';
import CharacterAvatar from '../../../components/child/characters/CharacterAvatar';
import { SpeakerIcon, StarIcon } from '../../../components/common/icons';
import { useSpeechSynthesis } from '../../../hooks/useSpeechSynthesis';
import { useChildStore } from '../../../store/childStore';
import { useGameStore } from '../../../store/gameStore';
import { api } from '../../../services/api';
import LevelRewardStars from '../../../components/child/LevelRewardStars';
import StarVault from '../../../components/child/StarVault';
import type { CharacterMood } from '../../../components/child/characters/AstroSvg';
import {
  generatePairs,
  buildOptionsForOp,
  checkAnswer,
  getAnswer,
  QUESTIONS_PER_LEVEL,
  type NumberPair,
  type MathOp,
  type AnswerOptions,
} from '../../../lib/mathGenerator';
import StoryMode from '../../../components/child/StoryMode';
import MathHintChit, { HintBulbTrigger } from '../../../components/child/MathHintChit';
import { stopWinSong } from '../../../services/soundService';

import enContent from '../../../content/en/math_mission.json';
import hiContent from '../../../content/hi/math_mission.json';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function uuidv4(): string { return crypto.randomUUID(); }
function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type GameMode = 'select' | 'numbers' | 'story';
type GameStep = 'pick_op' | 'pick_answer';

const ALL_OPS: MathOp[] = ['add', 'sub', 'mul', 'div'];

// ─── Quantity visual ─────────────────────────────────────────────────────────

function QuantityVisual({ n, label }: { n: number; label: string }) {
  if (n > 10) {
    const ticks = Math.min(n, 20);
    const w = ticks * 14 + 10;
    return (
      <svg width={Math.min(w, 200)} height={28} aria-label={label} role="img"
        style={{ display: 'block', margin: '0 auto 4px' }}>
        <line x1={5} y1={14} x2={w - 5} y2={14} stroke="#7c5cd8" strokeWidth={2} />
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <line key={i}
            x1={5 + i * ((w - 10) / ticks)} y1={i === n ? 5 : 8}
            x2={5 + i * ((w - 10) / ticks)} y2={i === n ? 23 : 20}
            stroke={i === n ? '#3b82d4' : '#7c5cd8'}
            strokeWidth={i === n ? 3 : 1.5}
          />
        ))}
      </svg>
    );
  }
  const rows = Math.ceil(n / 5);
  return (
    <svg width={5 * 16 + 8} height={rows * 16 + 8} aria-label={label} role="img"
      style={{ display: 'block', margin: '0 auto 4px' }}>
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={(i % 5) * 16 + 12} cy={Math.floor(i / 5) * 16 + 12}
          r={6} fill="#3b82d4" opacity={0.85} />
      ))}
    </svg>
  );
}

// ─── Operation button ─────────────────────────────────────────────────────────

const OP_SYMBOLS: Record<MathOp, string> = {
  add: '+', sub: '−', mul: '×', div: '÷',
};

interface OpButtonProps {
  op: MathOp;
  label: string;
  onTap: () => void;
  selected: boolean;
  reduced: boolean;
}

function OpButton({ op, label, onTap, selected, reduced }: OpButtonProps) {
  return (
    <motion.button
      onClick={onTap}
      aria-label={label}
      aria-pressed={selected}
      style={{
        minWidth: 'var(--game-btn)', minHeight: 'var(--game-btn)',
        border: `3px solid ${selected ? '#f59e0b' : '#7c5cd8'}`,
        borderRadius: 18,
        background: selected ? 'rgba(245,158,11,0.18)' : 'rgba(124,92,216,0.18)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 4,
        cursor: 'pointer', padding: 12, touchAction: 'manipulation',
        boxShadow: selected ? '0 0 20px rgba(245,158,11,0.4)' : 'none',
      }}
      whileHover={reduced ? {} : { scale: 1.06 }}
      whileTap={reduced ? {} : { scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
    >
      <span style={{ fontSize: 'clamp(32px, 4vw, 48px)', fontWeight: 700, lineHeight: 1, color: selected ? '#f59e0b' : '#fff' }}>
        {OP_SYMBOLS[op]}
      </span>
      <span style={{ fontSize: 'clamp(12px, 1.5vw, 16px)', color: '#94a3b8', letterSpacing: 0.3 }}>{label}</span>
    </motion.button>
  );
}

// ─── Asteroid answer option ───────────────────────────────────────────────────

interface AsteroidProps {
  value: number;
  label: string;
  onTap: () => void;
  glow: boolean;
  state: 'idle' | 'correct' | 'wrong';
  reduced: boolean;
}

function AsteroidOption({ value, label, onTap, glow, state, reduced }: AsteroidProps) {
  const borderColor = state === 'correct' ? '#22c55e' : state === 'wrong' ? '#ef4444' : glow ? '#f59e0b' : '#7c5cd8';
  return (
    <motion.button
      onClick={onTap} aria-label={label}
      style={{
        minWidth: 'var(--game-tile)', minHeight: 'var(--game-tile)',
        border: `3px solid ${borderColor}`,
        borderRadius: '50%',
        background: 'rgba(124,92,216,0.18)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', position: 'relative', padding: 12,
        touchAction: 'manipulation',
        boxShadow: glow ? '0 0 22px rgba(245,158,11,0.5)' : state === 'correct' ? '0 0 18px rgba(34,197,94,0.5)' : 'none',
      }}
      whileHover={reduced ? {} : { scale: 1.06 }}
      whileTap={reduced ? {} : { scale: 0.93 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    >
      {glow && (
        <motion.div
          style={{ position: 'absolute', inset: -8, borderRadius: '50%', border: '3px solid #f59e0b', pointerEvents: 'none' }}
          animate={reduced ? {} : { opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      <span style={{
        fontSize: 'clamp(28px, 3.5vw, 44px)', fontWeight: 700, lineHeight: 1, color: '#fff',
        fontFamily: 'var(--font-dyslexic, "OpenDyslexic", "Atkinson Hyperlegible", sans-serif)',
      }}>
        {value}
      </span>
    </motion.button>
  );
}

// ─── SVG Spaceship ───────────────────────────────────────────────────────────

function SpaceshipSvg({ x, glow }: { x: number; glow: boolean }) {
  return (
    <svg width={64} height={40} viewBox="0 0 64 40" aria-hidden="true"
      style={{
        position: 'absolute', bottom: 8, left: x,
        transition: 'left 0.7s ease-in-out',
        filter: glow ? 'drop-shadow(0 0 12px #22c55e)' : 'drop-shadow(0 0 8px #3b82d4)',
      }}>
      <ellipse cx={32} cy={24} rx={20} ry={10} fill="#3b82d4" />
      <polygon points="52,24 64,20 64,28" fill="#7c5cd8" />
      <circle cx={38} cy={22} r={5} fill="#e0f2fe" opacity={0.9} />
      <ellipse cx={13} cy={24} rx={5} ry={4} fill="#f59e0b" opacity={0.7} />
      <ellipse cx={13} cy={24} rx={3} ry={2.5} fill="#fff" opacity={0.5} />
      <polygon points="32,14 44,24 24,24" fill="#1d4ed8" />
      <polygon points="32,34 44,24 24,24" fill="#1d4ed8" />
    </svg>
  );
}

// ─── Star burst ───────────────────────────────────────────────────────────────

function StarBurst({ reduced }: { reduced: boolean }) {
  const stars = [
    { x: 50, y: 30, r: 0 }, { x: 80, y: 10, r: 30 }, { x: 20, y: 10, r: -30 },
    { x: 90, y: 50, r: 60 }, { x: 10, y: 50, r: -60 },
  ];
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      {stars.map((s, i) => (
        <motion.div key={i}
          initial={{ opacity: 0, scale: 0, x: '50%', y: '50%', rotate: s.r }}
          animate={reduced ? { opacity: 1 } : { opacity: [0, 1, 0], scale: [0, 1.4, 0], x: `${s.x}%`, y: `${s.y}%` }}
          transition={{ duration: 0.85, delay: i * 0.08, ease: 'easeOut' }}
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <StarIcon width={20} height={20} style={{ color: '#f59e0b' }} />
        </motion.div>
      ))}
    </div>
  );
}

// ─── Per-question record (for session metadata) ───────────────────────────────

interface QuestionRecord {
  a: number;
  b: number;
  op_chosen: MathOp;
  answer_chosen: number;
  correct: boolean;
  op_changes: number;
  replay_count: number;
  hints_used: number;
}

// ─── Mode Select Screen ───────────────────────────────────────────────────────

import ModeSelectLayout from '../../../components/child/ModeSelectLayout';
import ModePickerBackground from '../../../components/child/ModePickerBackground';

interface ModeSelectProps {
  characterKey: string;
  lang: 'en' | 'hi';
  ttsLang: 'en-US' | 'hi-IN';
  reduced: boolean;
  onSelect: (mode: 'numbers' | 'story') => void;
  onBack: () => void;
}

function ModeSelectScreen({ characterKey, lang, ttsLang, reduced, onSelect, onBack }: ModeSelectProps) {
  void ttsLang; // used by speak, passed down
  const { t } = useTranslation('child');
  const { speak } = useSpeechSynthesis();
  const content = lang === 'hi' ? hiContent : enContent;
  const storyContent = content.story as { mode_select_numbers: string; mode_select_story: string; mode_select_guide: string };

  useEffect(() => {
    speak(storyContent.mode_select_guide, lang, { queue: false });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <ModePickerBackground variant="numbers" />
      <ModeSelectLayout
        characterKey={characterKey}
        title={storyContent.mode_select_guide}
        lang={lang}
        variant="numbers"
        reduced={reduced}
        onBack={onBack}
        backLabel={t('math_back')}
        cards={[
          {
            key:       'numbers',
            label:     storyContent.mode_select_numbers,
            ariaLabel: storyContent.mode_select_numbers,
            accent:    'var(--theme-accent, #3b82d4)',
            accent2:   'var(--theme-accent-2, #7c5cd8)',
            onClick:   () => onSelect('numbers'),
          },
          {
            key:       'story',
            label:     storyContent.mode_select_story,
            ariaLabel: storyContent.mode_select_story,
            accent:    'var(--theme-accent-2, #7c5cd8)',
            accent2:   'var(--theme-accent, #3b82d4)',
            onClick:   () => onSelect('story'),
          },
        ]}
      />
    </>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function MathMission() {
  const { t } = useTranslation('child');
  const navigate = useNavigate();
  const reduced = prefersReducedMotion();

  const profile = useChildStore((s) => s.profile);
  const updateStars = useChildStore((s) => s.updateStars);
  const lang = (profile?.preferred_language ?? 'en') as 'en' | 'hi';
  const characterKey = profile?.character_model_key ?? 'astro';
  const ttsLang = lang === 'hi' ? 'hi-IN' : 'en-US';

  const { speak } = useSpeechSynthesis();
  useGameStore((s) => s.selectedGame); // kept for side-effect parity

  // ── Content ──────────────────────────────────────────────────────────────
  const content = lang === 'hi' ? hiContent : enContent;
  const numberWords = content.number_words as Record<string, string>;
  const spokenTemplates = content.spoken_templates as Record<string, string>;
  const opNames = content.operation_names as Record<string, string>;

  function nw(n: number): string { return numberWords[String(n)] ?? String(n); }

  // ── Mode state ────────────────────────────────────────────────────────────
  const [gameMode, setGameMode] = useState<GameMode>('select');

  // ── Resume levels ─────────────────────────────────────────────────────────
  const savedProgress = profile?.child_game_progress?.find(
    (p: { game_type: string }) => p.game_type === 'math_mission',
  );
  const [numbersLevel, setNumbersLevel] = useState<number>(savedProgress?.current_level ?? 1);
  const [storyLevel, setStoryLevel] = useState<number>(1);

  // ── Numbers mode state ────────────────────────────────────────────────────
  const [pairs, setPairs] = useState<NumberPair[]>(() => generatePairs(numbersLevel));
  const [qIdx, setQIdx] = useState(0);
  const pair = pairs[qIdx];

  const [step, setStep] = useState<GameStep>('pick_op');
  const [chosenOp, setChosenOp] = useState<MathOp | null>(null);
  const [options, setOptions] = useState<AnswerOptions | null>(null);
  const [wrongCount, setWrongCount] = useState(0);
  const [answerFeedback, setAnswerFeedback] = useState<Record<number, 'idle' | 'correct' | 'wrong'>>({});
  const opChangesRef = useRef(0);
  const replayCountRef = useRef(0);
  const hintsUsedRef = useRef(0);

  // ── Hint state (numbers mode) ─────────────────────────────────────────────
  const [showHint, setShowHint] = useState(false);
  const [hintsUsedThisQ, setHintsUsedThisQ] = useState(0);

  // ── Hint state (story mode) ───────────────────────────────────────────────
  const [storyShowHint, setStoryShowHint] = useState(false);
  const [storyHintsUsedThisQ, setStoryHintsUsedThisQ] = useState(0);
  const [storyWrongCount, setStoryWrongCount] = useState(0);

  // ── Session stats ─────────────────────────────────────────────────────────
  const sessionId = useRef(uuidv4());
  const startedAt = useRef(new Date().toISOString());
  const [correctFirstTry, setCorrectFirstTry] = useState(0);
  const [questionsAnswered, setQuestionsAnswered] = useState(0);
  const [errorCounts, setErrorCounts] = useState<Record<string, number>>({});
  const [opChosen, setOpChosen] = useState<Record<MathOp, number>>({ add: 0, sub: 0, mul: 0, div: 0 });
  const questionRecordsRef = useRef<QuestionRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const submitSessionRef = useRef<() => Promise<void>>(async () => {});
  const [starsEarned, setStarsEarned] = useState<0 | 1 | 2 | 3>(0);
  const [totalStarsBefore, setTotalStarsBefore] = useState(0);
  const [totalStarsAfter, setTotalStarsAfter] = useState(0);
  const [showReward, setShowReward] = useState(false);
  const [rewardDone, setRewardDone] = useState(false);

  // ── UI state ──────────────────────────────────────────────────────────────
  const [mood, setMood] = useState<CharacterMood>('idle');
  const [showBurst, setShowBurst] = useState(false);
  const [shipX, setShipX] = useState(8);
  const [shipGlow, setShipGlow] = useState(false);

  // ─── Speak step-1 intro ────────────────────────────────────────────────────
  const speakStep1 = useCallback((p: NumberPair) => {
    let text = spokenTemplates['step1_intro'] ?? '';
    text = text.replace('{{a_word}}', nw(p.a)).replace('{{b_word}}', nw(p.b));
    setMood('speaking');
    speak(text, lang, { queue: false });
    setTimeout(() => setMood('idle'), 2000);
  }, [spokenTemplates, nw, speak, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Speak step-2 prompt ──────────────────────────────────────────────────
  const speakStep2 = useCallback((p: NumberPair, op: MathOp) => {
    const key = `step2_${op}`;
    let text = spokenTemplates[key] ?? '';
    text = text.replace('{{a_word}}', nw(p.a)).replace('{{b_word}}', nw(p.b));
    setMood('speaking');
    speak(text, lang, { queue: false });
    setTimeout(() => setMood('idle'), 2000);
  }, [spokenTemplates, nw, speak, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stop win song on unmount / route change
  useEffect(() => () => stopWinSong(), []);

  // Speak step 1 on mount + question change (only in numbers mode)
  useEffect(() => {
    if (gameMode !== 'numbers') return;
    if (!pair) return;
    setStep('pick_op');
    setChosenOp(null);
    setOptions(null);
    setWrongCount(0);
    setAnswerFeedback({});
    setShowHint(false);
    setHintsUsedThisQ(0);
    opChangesRef.current = 0;
    replayCountRef.current = 0;
    hintsUsedRef.current = 0;
    speakStep1(pair);
  }, [qIdx, numbersLevel, gameMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Hint handler (numbers mode) ─────────────────────────────────────────
  const handleHintOpen = useCallback(() => {
    setShowHint(true);
    setHintsUsedThisQ((c) => c + 1);
    hintsUsedRef.current += 1;
    speak(t('math_guide_hint'), lang, { queue: false });
  }, [speak, t, lang]);

  const handleHintFocusSpeak = useCallback(() => {
    speak(t('math_hint_button'), lang, { queue: false });
  }, [speak, t, lang]);

  // ─── Hint handlers (story mode) ──────────────────────────────────────────
  const handleStoryHintOpen = useCallback(() => {
    setStoryShowHint(true);
    setStoryHintsUsedThisQ((c) => c + 1);
    speak(t('math_guide_hint'), lang, { queue: false });
  }, [speak, t, lang]);

  const handleStoryHintClose = useCallback(() => {
    setStoryShowHint(false);
  }, []);

  // ─── Handle operation pick ────────────────────────────────────────────────
  const handleOpPick = useCallback((op: MathOp) => {
    if (chosenOp !== null) opChangesRef.current += 1;
    setChosenOp(op);
    const opts = buildOptionsForOp(pair, op, numbersLevel, qIdx);
    setOptions(opts);
    setStep('pick_answer');
    setWrongCount(0);
    setAnswerFeedback({});
    setOpChosen((prev) => ({ ...prev, [op]: (prev[op] ?? 0) + 1 }));
    speakStep2(pair, op);
  }, [chosenOp, pair, numbersLevel, qIdx, speakStep2]);

  // ─── Submit session ───────────────────────────────────────────────────────
  const submitSession = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    const endedAt = new Date().toISOString();
    const accuracy = questionsAnswered > 0
      ? Math.round((correctFirstTry / questionsAnswered) * 1000) / 1000
      : null;
    try {
      const res = await api.post('/api/child/sessions', {
        client_session_id: sessionId.current,
        game_type: 'math_mission',
        started_at: startedAt.current,
        ended_at: endedAt,
        level: numbersLevel,
        score: correctFirstTry,
        attempts: questionsAnswered,
        errors: errorCounts,
        self_reported_count: 0,
        metadata: {
          total_moves: questionsAnswered,
          wrong_moves: questionsAnswered - correctFirstTry,
          completion_time_ms: new Date(endedAt).getTime() - new Date(startedAt.current).getTime(),
          tutorial_replays: 0,
          accuracy,
          mode: 'numbers',
          op_chosen_counts: opChosen,
          per_question: questionRecordsRef.current,
          hints_used: questionRecordsRef.current.reduce((s, r) => s + r.hints_used, 0),
        },
      });
      const before = profile?.total_stars ?? 0;
      setStarsEarned((res.data.stars_earned ?? 0) as 0 | 1 | 2 | 3);
      setTotalStarsBefore(before);
      setTotalStarsAfter(res.data.total_stars ?? before + (res.data.stars_earned ?? 0));
      if (res.data.total_stars != null) updateStars(res.data.total_stars);
      setShowReward(true);
    } catch {
      const before = profile?.total_stars ?? 0;
      setStarsEarned(0);
      setTotalStarsBefore(before);
      setTotalStarsAfter(before);
      setShowReward(true);
    } finally {
      setSubmitting(false);
    }
  }, [submitting, questionsAnswered, correctFirstTry, numbersLevel, errorCounts, opChosen, profile, updateStars]);

  // Keep ref in sync
  useEffect(() => { submitSessionRef.current = submitSession; }, [submitSession]);

  // ─── Handle answer tap ────────────────────────────────────────────────────
  const handleAnswerTap = useCallback((chosen: number) => {
    if (!chosenOp || !options || answerFeedback[chosen] === 'wrong') return;

    const isCorrect = checkAnswer(pair, chosenOp, chosen);

    if (isCorrect) {
      setAnswerFeedback({ [chosen]: 'correct' });
      const isFirstTry = wrongCount === 0;
      if (isFirstTry) setCorrectFirstTry((c) => c + 1);
      setQuestionsAnswered((q) => q + 1);
      setMood('celebrate');
      setShowBurst(true);

      questionRecordsRef.current.push({
        a: pair.a, b: pair.b,
        op_chosen: chosenOp,
        answer_chosen: chosen,
        correct: true,
        op_changes: opChangesRef.current,
        replay_count: replayCountRef.current,
        hints_used: hintsUsedRef.current,
      });

      const progress = (qIdx + 1) / pairs.length;
      setShipX(Math.round(8 + progress * 240));
      setShipGlow(true);
      speak(t('math_guide_correct'), lang, { queue: true });
      setTimeout(() => { setShowBurst(false); setShipGlow(false); }, 900);

      setTimeout(() => {
        setMood('idle');
        if (qIdx + 1 < pairs.length) {
          setQIdx((i) => i + 1);
        } else {
          speak(t('math_level_done_spoken'), lang, { queue: true });
          submitSessionRef.current();
        }
      }, 1100);

    } else {
      setAnswerFeedback((prev) => ({ ...prev, [chosen]: 'wrong' }));
      const newWrong = wrongCount + 1;
      setWrongCount(newWrong);
      setMood('oops');
      if (newWrong >= 2) hintsUsedRef.current += 1;

      const errorKey = `${chosenOp}_error`;
      setErrorCounts((prev) => ({ ...prev, [errorKey]: (prev[errorKey] ?? 0) + 1 }));

      speak(t('math_guide_try_again'), lang, { queue: false });
      setTimeout(() => {
        setMood('idle');
        speakStep2(pair, chosenOp);
        setTimeout(() => setAnswerFeedback((prev) => {
          const next = { ...prev };
          delete next[chosen];
          return next;
        }), 600);
      }, 800);
    }
  }, [
    chosenOp, options, answerFeedback, wrongCount, pair, pairs.length,
    qIdx, numbersLevel, t, ttsLang, speak, speakStep2,
  ]);

  // ─── Advance to next numbers level (called by reward onDone) ─────────────
  const handleNumbersLevelDone = useCallback(() => {
    const nextLevel = numbersLevel + 1;
    setNumbersLevel(nextLevel);
    setPairs(generatePairs(nextLevel));
    setQIdx(0);
    setCorrectFirstTry(0);
    setQuestionsAnswered(0);
    setErrorCounts({});
    setOpChosen({ add: 0, sub: 0, mul: 0, div: 0 });
    questionRecordsRef.current = [];
    sessionId.current = uuidv4();
    startedAt.current = new Date().toISOString();
    setShipX(8);
    setShowReward(false);
    setRewardDone(false);
    setStep('pick_op');
    setChosenOp(null);
    setOptions(null);
    setWrongCount(0);
    setAnswerFeedback({});
    setShowHint(false);
    setHintsUsedThisQ(0);
  }, [numbersLevel]);

  // ─── Replay ───────────────────────────────────────────────────────────────
  const handleReplay = useCallback(() => {
    replayCountRef.current += 1;
    if (step === 'pick_op') {
      speakStep1(pair);
    } else if (chosenOp) {
      speakStep2(pair, chosenOp);
    }
  }, [step, pair, chosenOp, speakStep1, speakStep2]);

  // ─── Mode switching ───────────────────────────────────────────────────────
  const handleSelectMode = useCallback((mode: 'numbers' | 'story') => {
    setGameMode(mode);
    // Reset numbers mode state if entering numbers
    if (mode === 'numbers') {
      setQIdx(0);
      setPairs(generatePairs(numbersLevel));
      setStep('pick_op');
      setChosenOp(null);
      setOptions(null);
      setWrongCount(0);
      setAnswerFeedback({});
      sessionId.current = uuidv4();
      startedAt.current = new Date().toISOString();
      setCorrectFirstTry(0);
      setQuestionsAnswered(0);
      setErrorCounts({});
      setOpChosen({ add: 0, sub: 0, mul: 0, div: 0 });
      questionRecordsRef.current = [];
      setShipX(8);
    }
  }, [numbersLevel]);

  // ─── Render mode select ───────────────────────────────────────────────────
  if (gameMode === 'select') {
    return (
      <div style={{
        position: 'relative', minHeight: '100dvh', background: 'var(--color-bg,#0a0a1a)',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        overflowX: 'hidden', overflowY: 'hidden',
      }}>
        <StarBackground intensity="full" />
        {/* ModePickerBackground + layout rendered inside ModeSelectScreen */}
        <ModeSelectScreen
          characterKey={characterKey}
          lang={lang}
          ttsLang={ttsLang}
          reduced={reduced}
          onSelect={handleSelectMode}
          onBack={() => navigate('/child/dashboard')}
        />
      </div>
    );
  }

  // ─── Render story mode ────────────────────────────────────────────────────
  if (gameMode === 'story') {
    return (
      <div style={{
        position: 'relative', minHeight: '100dvh', background: '#0a0a1a',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        overflowX: 'hidden', overflowY: 'auto', paddingBottom: 32,
      }}>
        <StarBackground intensity="full" />
        <MathMissionScene isHindi={lang === 'hi'} />

        {/* Top bar — back · level · star counter · hint bulb · speaker */}
        <div style={{
          position: 'relative', zIndex: 10, width: '100%', maxWidth: 480,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '8px 12px', gap: 4,
          flexWrap: 'nowrap',
        }}>
          <button
            onClick={() => { setGameMode('select'); setStoryShowHint(false); setStoryHintsUsedThisQ(0); setStoryWrongCount(0); }}
            aria-label={t('math_back')}
            style={{
              background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer',
              minWidth: 'var(--game-nav,48px)', minHeight: 'var(--game-nav,48px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}
          >
            <svg width={20} height={20} viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M13 4l-6 6 6 6" stroke="#94a3b8" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <span style={{ color: '#94a3b8', fontSize: 'clamp(0.75rem,1.8vw,0.95rem)', flex: '1 1 0', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {t('math_level_label', { level: storyLevel })}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <StarVault />
            <HintBulbTrigger
              hintsUsed={storyHintsUsedThisQ}
              maxHints={2}
              isOpen={storyShowHint}
              onOpen={handleStoryHintOpen}
              reduced={reduced}
              nudge={storyWrongCount >= 2}
              onFocusHint={handleHintFocusSpeak}
              ariaLabelHint={t('math_hint_button')}
              ariaLabelLimit={t('math_hint_limit')}
            />
            <button
              onClick={() => { speak(t('math_replay'), lang, { queue: false }); }}
              aria-label={t('math_replay')}
              style={{
                background: 'rgba(0,194,255,0.12)', border: '1.5px solid rgba(0,194,255,0.3)', borderRadius: '50%', cursor: 'pointer',
                minWidth: 'var(--game-nav,48px)', minHeight: 'var(--game-nav,48px)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
              <SpeakerIcon width={24} height={24} style={{ color: '#00c2ff' }} />
            </button>
          </div>
        </div>

        <StoryMode
          level={storyLevel}
          characterKey={characterKey}
          lang={lang}
          ttsLang={ttsLang}
          reduced={reduced}
          onLevelComplete={(nextLevel) => { setStoryLevel(nextLevel); setStoryShowHint(false); setStoryHintsUsedThisQ(0); setStoryWrongCount(0); }}
          onSwitchMode={() => setGameMode('select')}
          onBack={() => navigate('/child/dashboard')}
          isHintOpen={storyShowHint}
          hintsUsedThisQ={storyHintsUsedThisQ}
          onHintOpen={handleStoryHintOpen}
          onHintClose={handleStoryHintClose}
          onWrongCountChange={setStoryWrongCount}
        />
      </div>
    );
  }

  // ─── Render numbers mode ──────────────────────────────────────────────────

  if (!pair) return null;

  const hintGlowAnswer = wrongCount >= 2 && chosenOp ? getAnswer(pair, chosenOp) : null;

  const currentAnswer = chosenOp ? getAnswer(pair, chosenOp) : null;

  return (
    <div style={{
      position: 'relative', minHeight: '100dvh', background: '#0a0a1a',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      overflowX: 'hidden', overflowY: 'auto', paddingBottom: 32,
    }}>
      <StarBackground intensity="full" />
      <MathMissionScene currentAnswer={currentAnswer} isHindi={lang === 'hi'} />

      {/* ── Top bar — back · level · star counter · hint bulb · speaker ─── */}
      <div style={{
        position: 'relative', zIndex: 10, width: '100%', maxWidth: 640,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '8px 12px', gap: 4, flexWrap: 'nowrap',
      }}>
        <button onClick={() => setGameMode('select')} aria-label={t('math_back')}
          style={{
            background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer',
            minWidth: 'var(--game-nav)', minHeight: 'var(--game-nav)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
          <svg width={28} height={28} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M13 4l-6 6 6 6" stroke="#94a3b8" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <span style={{ color: '#94a3b8', fontSize: 'clamp(0.75rem, 1.8vw, 1.1rem)', flex: '1 1 0', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {t('math_level_label', { level: numbersLevel })}
          {'  '}
          <span style={{ color: '#7c5cd8' }}>
            {t('math_question_of', { current: qIdx + 1, total: pairs.length })}
          </span>
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <StarVault />
          {/* Hint bulb — only shown in pick_answer step */}
          {step === 'pick_answer' && chosenOp && (
            <MathHintChit
              answer={currentAnswer ?? 0}
              lang={lang}
              hintsUsed={hintsUsedThisQ}
              maxHints={2}
              isOpen={showHint}
              onOpen={handleHintOpen}
              onClose={() => setShowHint(false)}
              reduced={reduced}
              nudge={wrongCount >= 2}
              onFocusHint={handleHintFocusSpeak}
            />
          )}
          <button onClick={handleReplay} aria-label={t('math_replay')}
            style={{
              background: 'rgba(0,194,255,0.12)', border: '1.5px solid rgba(0,194,255,0.3)', borderRadius: '50%', cursor: 'pointer',
              minWidth: 'var(--game-nav)', minHeight: 'var(--game-nav)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
            <SpeakerIcon width={28} height={28} style={{ color: '#00c2ff' }} />
          </button>
        </div>
      </div>

      {/* ── Level reward overlay ─────────────────────────────────────────── */}
      {showReward && !rewardDone && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 50,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          background: 'rgba(10,10,26,0.92)',
          backdropFilter: 'blur(6px)',
          padding: '2rem',
        }}>
          <div style={{ width: '100%', maxWidth: 520 }}>
            <LevelRewardStars
              starsEarned={starsEarned}
              totalStarsBefore={totalStarsBefore}
              totalStarsAfter={totalStarsAfter}
              lang={lang}
              characterKey={characterKey}
              onDone={() => {
                setRewardDone(true);
                handleNumbersLevelDone();
              }}
            />
          </div>
        </div>
      )}

      {/* ── Character guide ───────────────────────────────────────────────── */}
      <div style={{ position: 'relative', zIndex: 10, marginTop: 4 }}>
        <CharacterAvatar characterKey={characterKey} mood={mood} size={160} />
      </div>

      {/* ── Star burst ────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showBurst && (
          <motion.div key="burst" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'absolute', inset: 0, zIndex: 20, pointerEvents: 'none' }}>
            <StarBurst reduced={reduced} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Two numbers display ───────────────────────────────────────────── */}
      <div style={{
        position: 'relative', zIndex: 10,
        display: 'flex', gap: 'var(--game-gap)', marginTop: 'var(--game-gap)',
        alignItems: 'flex-end', justifyContent: 'center',
        padding: '0 16px',
      }}>
        {[pair.a, pair.b].map((n, i) => (
          <div key={i} style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            background: 'rgba(5,7,26,0.62)', borderRadius: 20, padding: '12px 20px',
            border: '1px solid rgba(123,97,255,0.18)',
          }}>
            <QuantityVisual n={n} label={t('math_dots_label', { n })} />
            <span style={{
              fontSize: 'var(--game-hero)', fontWeight: 900, color: '#fff', lineHeight: 1,
              fontFamily: 'var(--font-dyslexic, "OpenDyslexic", "Atkinson Hyperlegible", sans-serif)',
            }}>
              {n}
            </span>
          </div>
        ))}
      </div>

      {/* ── Step 1: Operation picker ──────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {step === 'pick_op' && (
          <motion.div key="pick_op"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            transition={{ duration: reduced ? 0 : 0.3 }}
            style={{
              position: 'relative', zIndex: 10,
              display: 'flex', gap: 'var(--game-gap)', marginTop: 'var(--game-gap)',
              flexWrap: 'wrap', justifyContent: 'center', padding: '0 16px',
            }}>
            {ALL_OPS.map((op) => (
              <OpButton
                key={op} op={op}
                label={t(`math_op_${op}` as any)}
                onTap={() => handleOpPick(op)}
                selected={false}
                reduced={reduced}
              />
            ))}
          </motion.div>
        )}

        {/* ── Step 2: Equation + answer asteroids ──────────────────────── */}
        {step === 'pick_answer' && chosenOp && options && (
          <motion.div key="pick_answer"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            transition={{ duration: reduced ? 0 : 0.3 }}
            style={{ position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>

            {/* Equation line */}
            <p aria-live="polite" style={{
              fontSize: 'clamp(40px, 5vw, 64px)', fontWeight: 900, color: '#fff', margin: '24px 0 0',
              fontFamily: 'var(--font-dyslexic, "OpenDyslexic", "Atkinson Hyperlegible", sans-serif)',
              letterSpacing: 2, background: 'rgba(5,7,26,0.55)', borderRadius: 16, padding: '10px 24px',
              border: '1px solid rgba(123,97,255,0.15)',
            }}>
              {pair.a} {OP_SYMBOLS[chosenOp]} {pair.b} = ?
            </p>

            {/* Answer asteroids */}
            <div style={{
              display: 'flex', gap: 'var(--game-gap)', marginTop: 'var(--game-gap)',
              flexWrap: 'wrap', justifyContent: 'center', padding: '0 16px',
            }}>
              {options.map((optVal, i) => (
                <AsteroidOption
                  key={`${qIdx}-${chosenOp}-${i}-${optVal}`}
                  value={optVal}
                  label={t('math_option_label', { n: optVal })}
                  onTap={() => handleAnswerTap(optVal)}
                  glow={hintGlowAnswer === optVal}
                  state={answerFeedback[optVal] ?? 'idle'}
                  reduced={reduced}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Spaceship track ───────────────────────────────────────────────── */}
      <div style={{
        position: 'relative', zIndex: 10,
        width: '100%', maxWidth: 520, marginTop: 'var(--game-gap)',
        height: 'var(--game-nav)',
      }}>
        <div style={{
          position: 'absolute', bottom: 18, left: 12, right: 12,
          height: 4, borderRadius: 2, background: 'rgba(124,92,216,0.35)',
        }} />
        <SpaceshipSvg x={shipX} glow={shipGlow} />
        <div style={{
          position: 'absolute', bottom: 10, left: 12, right: 12,
          display: 'flex', gap: 8, justifyContent: 'space-around',
        }}>
          {pairs.map((_, i) => (
            <div key={i} style={{
              width: 14, height: 14, borderRadius: '50%',
              background: i < qIdx ? '#3b82d4' : i === qIdx ? '#f59e0b' : 'rgba(255,255,255,0.2)',
              border: i === qIdx ? '3px solid #f59e0b' : 'none',
            }} />
          ))}
        </div>
      </div>
    </div>
  );
}
