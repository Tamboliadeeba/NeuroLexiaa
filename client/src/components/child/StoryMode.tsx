/**
 * StoryMode.tsx — Math Mission Story Mode
 *
 * Handles the full story problem flow for one level (6 questions):
 * 1. Guide reads problem aloud.
 * 2. Scene shows two groups of space objects + a short question label.
 * 3. Child taps one of 4 asteroid answer buttons (72px+).
 * 4. After 2 wrong tries the correct answer glows (hints_used++).
 * 5. "Show me" scaffold button triggers group merge/split animation.
 * 6. "Words" toggle shows the sentence text in child's font.
 * 7. Replay button re-reads without penalty.
 * 8. Level complete → POST session + offer Next / Switch / Back.
 *
 * No timer. No negative language. prefers-reduced-motion respected.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { SpeakerIcon } from '../../components/common/icons';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { useChildStore } from '../../store/childStore';
import { api } from '../../services/api';
import CharacterAvatar from './characters/CharacterAvatar';
import StoryProblemScene from './StoryProblemScene';
import MathHintChit from './MathHintChit';
import LevelRewardStars from './LevelRewardStars';
import {
  generateStoryProblems,
  renderTemplate,
  buildTemplateVars,
  computeStoryAnswer,
  STORY_QUESTIONS_PER_LEVEL,
  type StoryProblem,
  type StoryProblemType,
} from '../../lib/storyGenerator';

import enContent from '../../content/en/math_mission.json';
import hiContent from '../../content/hi/math_mission.json';

type AnyContent = typeof enContent;

function uuidv4() { return crypto.randomUUID(); }
function prefersReducedMotion() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

// ─── Types ────────────────────────────────────────────────────────────────────

interface StoryQuestionRecord {
  type: StoryProblemType;
  a: number;
  b: number;
  answer_given: number;
  correct: boolean;
  replay_count: number;
  show_me_count: number;
  hints_used: number;
  response_time_ms: number;
}

export interface StoryModeProps {
  level: number;
  characterKey: string;
  lang: 'en' | 'hi';
  ttsLang: 'en-US' | 'hi-IN';
  reduced: boolean;
  onLevelComplete: (nextLevel: number) => void;
  onSwitchMode: () => void;
  onBack: () => void;
  /** Lifted hint state — controlled by the parent (MathMission top bar). */
  isHintOpen?: boolean;
  hintsUsedThisQ?: number;
  onHintOpen?: () => void;
  onHintClose?: () => void;
  /** Reports wrong count per question so parent can nudge the hint bulb. */
  onWrongCountChange?: (n: number) => void;
}

// ─── Asteroid answer button ───────────────────────────────────────────────────

function StoryAsteroid({
  value, label, onTap, glow, state, reduced,
}: {
  value: number; label: string;
  onTap: () => void;
  glow: boolean;
  state: 'idle' | 'correct' | 'wrong';
  reduced: boolean;
}) {
  const borderColor = state === 'correct' ? '#22c55e' : state === 'wrong' ? '#ef4444' : glow ? '#f59e0b' : '#7c5cd8';
  return (
    <motion.button
      onClick={onTap}
      aria-label={label}
      style={{
        minWidth: 80, minHeight: 80,
        border: `3px solid ${borderColor}`,
        borderRadius: '50%',
        background: 'rgba(124,92,216,0.18)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', position: 'relative', padding: 8,
        touchAction: 'manipulation',
      }}
      whileHover={reduced ? {} : { scale: 1.06 }}
      whileTap={reduced ? {} : { scale: 0.93 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    >
      {glow && (
        <motion.div
          style={{ position: 'absolute', inset: -6, borderRadius: '50%', border: '3px solid #f59e0b', pointerEvents: 'none' }}
          animate={reduced ? {} : { opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      <span style={{
        fontSize: 28, fontWeight: 700, lineHeight: 1, color: '#fff',
        fontFamily: 'var(--font-dyslexic, "OpenDyslexic", "Atkinson Hyperlegible", sans-serif)',
      }}>
        {value}
      </span>
    </motion.button>
  );
}

// ─── Star burst (reuse concept) ───────────────────────────────────────────────

function MiniStarBurst({ reduced }: { reduced: boolean }) {
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      {[
        { x: 50, y: 25 }, { x: 75, y: 12 }, { x: 25, y: 12 },
        { x: 85, y: 55 }, { x: 15, y: 55 },
      ].map((s, i) => (
        <motion.div key={i}
          initial={{ opacity: 0, scale: 0, x: '50%', y: '50%' }}
          animate={reduced ? { opacity: 1 } : { opacity: [0, 1, 0], scale: [0, 1.3, 0], x: `${s.x}%`, y: `${s.y}%` }}
          transition={{ duration: 0.75, delay: i * 0.07, ease: 'easeOut' }}
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
              fill="#f59e0b" />
          </svg>
        </motion.div>
      ))}
    </div>
  );
}

// ─── Main StoryMode component ─────────────────────────────────────────────────

export default function StoryMode({
  level, characterKey, lang, ttsLang, reduced,
  onLevelComplete, onSwitchMode, onBack,
  isHintOpen: isHintOpenProp,
  hintsUsedThisQ: hintsUsedThisQProp,
  onHintOpen: onHintOpenProp,
  onHintClose: onHintCloseProp,
  onWrongCountChange,
}: StoryModeProps) {
  const { t } = useTranslation('child');
  const { speak } = useSpeechSynthesis();
  const profile = useChildStore((s) => s.profile);
  const updateStars = useChildStore((s) => s.updateStars);

  const content = (lang === 'hi' ? hiContent : enContent) as AnyContent;
  const storyContent = content.story as {
    characters: string[];
    objects: Record<string, { singular: string; plural: string }>;
    question_labels: Record<string, string>;
    problem_types: Record<string, { templates: string[]; spoken: string[] }>;
    error_labels: Record<string, string>;
    mode_select_numbers: string;
    mode_select_story: string;
    switch_mode: string;
    show_words: string;
    show_me: string;
    hint_label: string;
  };

  // ── Problems for this level ─────────────────────────────────────────────────
  const [problems, setProblems] = useState<StoryProblem[]>(() => generateStoryProblems(level));
  const [qIdx, setQIdx] = useState(0);
  const problem = problems[qIdx];

  // ── Answer state ────────────────────────────────────────────────────────────
  const [wrongCount, setWrongCount] = useState(0);
  const [answerFeedback, setAnswerFeedback] = useState<Record<number, 'idle' | 'correct' | 'wrong'>>({});
  const hintsUsedRef = useRef(0);
  const replayCountRef = useRef(0);
  const showMeCountRef = useRef(0);
  const questionStartRef = useRef(Date.now());

  // ── UI state ────────────────────────────────────────────────────────────────
  const [mood, setMood] = useState<'idle' | 'speaking' | 'celebrate' | 'oops'>('idle');
  const [showBurst, setShowBurst] = useState(false);
  const [showWords, setShowWords] = useState(false);
  const [showMe, setShowMe] = useState(false);
  const [pulseA, setPulseA] = useState(false);
  const [pulseB, setPulseB] = useState(false);
  const [levelDone, setLevelDone] = useState(false);
  // ── Reward state ────────────────────────────────────────────────────────────
  const [showReward, setShowReward] = useState(false);
  const [rewardDone, setRewardDone] = useState(false);
  const [starsEarned, setStarsEarned] = useState<0 | 1 | 2 | 3>(0);
  const [totalStarsBefore, setTotalStarsBefore] = useState(0);
  const [totalStarsAfter, setTotalStarsAfter] = useState(0);
  // Hint state — lifted to parent when props are provided, otherwise internal
  const [_showHintInternal, _setShowHintInternal] = useState(false);
  const [_hintsUsedInternal, _setHintsUsedInternal] = useState(0);
  const isControlled = isHintOpenProp !== undefined;
  const showHint       = isControlled ? (isHintOpenProp ?? false) : _showHintInternal;
  const hintsUsedThisQ = isControlled ? (hintsUsedThisQProp ?? 0) : _hintsUsedInternal;

  // ── Session tracking ────────────────────────────────────────────────────────
  const sessionId = useRef(uuidv4());
  const startedAt = useRef(new Date().toISOString());
  const [correctFirstTry, setCorrectFirstTry] = useState(0);
  const [questionsAnswered, setQuestionsAnswered] = useState(0);
  const [errorCounts, setErrorCounts] = useState<Record<string, number>>({});
  const questionRecordsRef = useRef<StoryQuestionRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // ── Build rendered text for current problem ─────────────────────────────────
  function getRendered(spoken: boolean): string {
    if (!problem) return '';
    const vars = buildTemplateVars(problem, { story: storyContent as any, number_words: content.number_words as any });
    const ptData = storyContent.problem_types[problem.type];
    if (!ptData) return '';
    const arr = spoken ? ptData.spoken : ptData.templates;
    return renderTemplate(arr[problem.templateIdx] ?? arr[0] ?? '', vars);
  }

  // ── Speak current problem ───────────────────────────────────────────────────
  const speakProblem = useCallback(() => {
    const text = getRendered(true);
    if (!text) return;
    setMood('speaking');
    speak(text, lang === 'hi' ? 'hi' : 'en');
    // Pulse groups sequentially
    setPulseA(true);
    setPulseB(false);
    const t1 = window.setTimeout(() => { setPulseA(false); setPulseB(true); }, 900);
    const t2 = window.setTimeout(() => { setPulseB(false); setMood('idle'); }, 1800);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [problem, lang, speak]); // eslint-disable-line react-hooks/exhaustive-deps

  // Speak on question change
  useEffect(() => {
    if (!problem) return;
    setWrongCount(0);
    if (onWrongCountChange) onWrongCountChange(0);
    setAnswerFeedback({});
    hintsUsedRef.current = 0;
    replayCountRef.current = 0;
    showMeCountRef.current = 0;
    setShowMe(false);
    setShowWords(false);
    _setShowHintInternal(false);
    _setHintsUsedInternal(0);
    questionStartRef.current = Date.now();
    speakProblem();
  }, [qIdx, level]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Handle hint open ─────────────────────────────────────────────────────────
  const handleHintOpen = useCallback(() => {
    if (isControlled) {
      if (onHintOpenProp) onHintOpenProp();
    } else {
      _setShowHintInternal(true);
      _setHintsUsedInternal((c) => c + 1);
    }
    hintsUsedRef.current += 1;
    speak(t('math_guide_hint'), lang === 'hi' ? 'hi' : 'en', { queue: false });
  }, [isControlled, onHintOpenProp, speak, t, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Submit session ──────────────────────────────────────────────────────────
  const submitSession = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    const endedAt = new Date().toISOString();
    const totalQ = questionsAnswered > 0 ? questionsAnswered : STORY_QUESTIONS_PER_LEVEL;
    const accuracy = totalQ > 0 ? Math.round((correctFirstTry / totalQ) * 1000) / 1000 : null;
    const before = profile?.total_stars ?? 0;
    try {
      const res = await api.post('/api/child/sessions', {
        client_session_id: sessionId.current,
        game_type: 'math_mission',
        started_at: startedAt.current,
        ended_at: endedAt,
        level,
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
          mode: 'story',
          per_question: questionRecordsRef.current,
          hints_used: questionRecordsRef.current.reduce((s, r) => s + r.hints_used, 0),
          show_me_count: questionRecordsRef.current.reduce((s, r) => s + r.show_me_count, 0),
        },
      });
      setStarsEarned((res.data.stars_earned ?? 0) as 0 | 1 | 2 | 3);
      setTotalStarsBefore(before);
      setTotalStarsAfter(res.data.total_stars ?? before + (res.data.stars_earned ?? 0));
      if (res.data.total_stars != null) updateStars(res.data.total_stars);
    } catch {
      // non-fatal — show 0-star reward anyway
      setStarsEarned(0);
      setTotalStarsBefore(before);
      setTotalStarsAfter(before);
    } finally {
      setSubmitting(false);
    }
  }, [submitting, questionsAnswered, correctFirstTry, level, errorCounts, profile, updateStars]);

  // ── Handle answer tap ────────────────────────────────────────────────────────
  const handleAnswerTap = useCallback((chosen: number) => {
    if (!problem || answerFeedback[chosen] === 'wrong') return;
    const isCorrect = chosen === problem.answer;
    const responseTimeMs = Date.now() - questionStartRef.current;

    if (isCorrect) {
      setAnswerFeedback({ [chosen]: 'correct' });
      const firstTry = wrongCount === 0;
      if (firstTry) setCorrectFirstTry((c) => c + 1);
      setQuestionsAnswered((q) => q + 1);
      setMood('celebrate');
      setShowBurst(true);

      questionRecordsRef.current.push({
        type: problem.type,
        a: problem.a, b: problem.b,
        answer_given: chosen, correct: true,
        replay_count: replayCountRef.current,
        show_me_count: showMeCountRef.current,
        hints_used: hintsUsedRef.current,
        response_time_ms: responseTimeMs,
      });

      speak(t('math_guide_correct'), lang === 'hi' ? 'hi' : 'en', { queue: true });
      const nextIdx = qIdx + 1;
      window.setTimeout(() => {
        setShowBurst(false);
        setMood('idle');
        if (nextIdx < problems.length) {
          setQIdx(nextIdx);
        } else {
          speak(t('math_level_done_spoken'), lang === 'hi' ? 'hi' : 'en', { queue: true });
          submitSession().then(() => {
            setLevelDone(true);
            setShowReward(true);
          });
        }
      }, 1100);

    } else {
      setAnswerFeedback((prev) => ({ ...prev, [chosen]: 'wrong' }));
      const newWrong = wrongCount + 1;
      setWrongCount(newWrong);
      if (onWrongCountChange) onWrongCountChange(newWrong);
      setMood('oops');
      if (newWrong >= 2) hintsUsedRef.current += 1;

      const errKey = `${problem.type}_error`;
      setErrorCounts((prev) => ({ ...prev, [errKey]: (prev[errKey] ?? 0) + 1 }));

      speak(t('math_guide_try_again'), lang === 'hi' ? 'hi' : 'en', { queue: false });
      window.setTimeout(() => {
        setMood('idle');
        window.setTimeout(() => setAnswerFeedback((prev) => {
          const next = { ...prev };
          delete next[chosen];
          return next;
        }), 500);
      }, 700);
    }
  }, [problem, answerFeedback, wrongCount, qIdx, problems.length, lang, speak, t, submitSession]);

  // ── Handle show-me ───────────────────────────────────────────────────────────
  const handleShowMe = useCallback(() => {
    showMeCountRef.current += 1;
    setShowMe(true);
    window.setTimeout(() => setShowMe(false), 1200);
  }, []);

  // ── Handle replay ────────────────────────────────────────────────────────────
  const handleReplay = useCallback(() => {
    replayCountRef.current += 1;
    speakProblem();
  }, [speakProblem]);

  // ── Render ───────────────────────────────────────────────────────────────────
  if (!problem) return null;

  const hintGlow = wrongCount >= 2 ? problem.answer : null;
  const questionLabel = storyContent.question_labels[problem.type] ?? '?';
  const displayText = getRendered(false);

  // ── Level done: reward stars sequence then Next/Switch/Back buttons ──────────
  if (levelDone) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', gap: 24, padding: '32px 20px',
        position: 'relative', zIndex: 10, width: '100%', maxWidth: 520,
      }}>
        {/* Star reward sequence */}
        {showReward && !rewardDone && (
          <LevelRewardStars
            starsEarned={starsEarned}
            totalStarsBefore={totalStarsBefore}
            totalStarsAfter={totalStarsAfter}
            lang={lang === 'hi' ? 'hi' : 'en'}
            characterKey={characterKey}
            onDone={() => setRewardDone(true)}
          />
        )}

        {/* Next / Switch / Back buttons — shown after reward sequence */}
        {rewardDone && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            {/* Next level */}
            <button
              type="button"
              onClick={() => onLevelComplete(level + 1)}
              style={levelDoneBtnStyle('#7c5cd8')}
              aria-label={t('trip_next')}
            >
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 18 15 12 9 6" />
              </svg>
              {t('trip_next')}
            </button>
            {/* Switch mode */}
            <button
              type="button"
              onClick={onSwitchMode}
              style={levelDoneBtnStyle('#3b82f6')}
              aria-label={storyContent.switch_mode}
            >
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M17 1l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" />
                <path d="M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" />
              </svg>
              {storyContent.switch_mode}
            </button>
            {/* Back to dashboard */}
            <button
              type="button"
              onClick={onBack}
              style={levelDoneBtnStyle('#475569')}
              aria-label={t('math_back')}
            >
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="15 18 9 12 15 6" />
              </svg>
              {t('math_back')}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{
      position: 'relative', zIndex: 10,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      width: '100%', maxWidth: 480, padding: '0 12px', gap: 0,
    }}>
      {/* Character + star burst */}
      <div style={{ position: 'relative' }}>
        <CharacterAvatar characterKey={characterKey} mood={mood} size={90} />
        <AnimatePresence>
          {showBurst && (
            <motion.div key="burst" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ position: 'absolute', inset: 0, zIndex: 20, pointerEvents: 'none' }}>
              <MiniStarBurst reduced={reduced} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Progress indicator */}
      <div style={{ display: 'flex', gap: 6, marginTop: 8, marginBottom: 4 }}>
        {problems.map((_, i) => (
          <div key={i} style={{
            width: 10, height: 10, borderRadius: '50%',
            background: i < qIdx ? '#3b82d4' : i === qIdx ? '#f59e0b' : 'rgba(255,255,255,0.18)',
            border: i === qIdx ? '2px solid #f59e0b' : 'none',
          }} />
        ))}
      </div>

      {/* Scene — groups + question */}
      <div style={{ width: '100%', marginTop: 8, display: 'flex', justifyContent: 'center' }}>
        <StoryProblemScene
          a={problem.a}
          b={problem.b}
          problemType={problem.type}
          objKey={problem.objKey}
          pulseA={pulseA}
          pulseB={pulseB}
          showMe={showMe}
          reduced={reduced}
          questionLabel={questionLabel}
        />
      </div>

      {/* Optional words toggle */}
      {showWords && (
        <p
          style={{
            color: 'var(--color-text)',
            fontSize: 16, fontWeight: 600, lineHeight: 1.6,
            textAlign: 'center', margin: '6px 0 0',
            fontFamily: lang === 'hi' ? '"Noto Sans Devanagari", sans-serif' : undefined,
          }}
          lang={lang === 'hi' ? 'hi' : undefined}
        >
          {displayText}
        </p>
      )}

      {/* Answer asteroids */}
      <div style={{ display: 'flex', gap: 14, marginTop: 18, flexWrap: 'wrap', justifyContent: 'center', padding: '0 8px' }}>
        {problem.options.map((val, i) => (
          <StoryAsteroid
            key={`${qIdx}-${i}-${val}`}
            value={val}
            label={t('math_option_label', { n: val })}
            onTap={() => handleAnswerTap(val)}
            glow={hintGlow === val}
            state={answerFeedback[val] ?? 'idle'}
            reduced={reduced}
          />
        ))}
      </div>

      {/* Hint chit — only the chit pop-up; trigger button lives in the top bar */}
      {showHint && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 14, width: '100%' }}>
          <MathHintChit
            answer={problem.answer}
            lang={lang === 'hi' ? 'hi' : 'en'}
            hintsUsed={hintsUsedThisQ}
            maxHints={2}
            isOpen={showHint}
            onOpen={handleHintOpen}
            onClose={() => {
              if (isControlled) { if (onHintCloseProp) onHintCloseProp(); }
              else { _setShowHintInternal(false); }
            }}
            reduced={reduced}
          />
        </div>
      )}

      {/* Tool row: replay, show-me, words toggle */}
      <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        {/* Replay */}
        <button type="button" onClick={handleReplay} aria-label={t('math_replay')}
          style={toolBtnStyle}>
          <SpeakerIcon width={20} height={20} />
        </button>
        {/* Show me */}
        <button type="button" onClick={handleShowMe} aria-label={storyContent.show_me}
          style={toolBtnStyle}>
          {/* Eye-like SVG */}
          <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.3 }}>{storyContent.show_me}</span>
        </button>
        {/* Words toggle */}
        <button type="button" onClick={() => setShowWords((v) => !v)}
          aria-label={storyContent.show_words}
          aria-pressed={showWords}
          style={{ ...toolBtnStyle, background: showWords ? 'rgba(123,97,255,0.3)' : 'rgba(124,92,216,0.12)' }}>
          <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <polyline points="4 7 4 4 20 4 20 7" />
            <line x1="9" y1="20" x2="15" y2="20" />
            <line x1="12" y1="4" x2="12" y2="20" />
          </svg>
          <span style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.3 }}>{storyContent.show_words}</span>
        </button>
      </div>
    </div>
  );
}

// ─── Style helpers ────────────────────────────────────────────────────────────

const toolBtnStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column',
  alignItems: 'center', justifyContent: 'center', gap: 3,
  background: 'rgba(124,92,216,0.12)',
  border: '1px solid rgba(124,92,216,0.3)',
  borderRadius: 12, padding: '6px 12px',
  color: '#94a3b8', cursor: 'pointer',
  minWidth: 48, minHeight: 48,
  touchAction: 'manipulation',
};

function levelDoneBtnStyle(color: string): React.CSSProperties {
  return {
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '10px 20px', minHeight: 48,
    background: `${color}22`, border: `2px solid ${color}66`,
    borderRadius: 12, color: '#e8eaf6',
    fontWeight: 700, fontSize: 14, cursor: 'pointer',
    touchAction: 'manipulation',
  };
}
