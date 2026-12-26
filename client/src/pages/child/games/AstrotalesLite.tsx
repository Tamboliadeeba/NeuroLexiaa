/**
 * AstrotalesLite.tsx — Phase 12 (amended): Sentence-by-sentence guided reading.
 *
 * Upgraded:
 *  - ReadingText component: floating highlight element over current word.
 *  - MicState enum: Idle/Listening/Recognizing/Paused/Completed/Error.
 *  - Auto-restart STT on browser session end; 4s silence → Paused state.
 *  - Click sounds suppressed while STT is active (data-no-click-sound).
 *  - Privacy note in mic button tooltip (Web Speech API data notice).
 *  - Keyboard accessible: Enter/Space toggle mic, Esc stop.
 *
 * Preserved (unchanged):
 *  - One sentence at a time, guide reads first, replay button.
 *  - Up to 3 tries per sentence, then kind skip.
 *  - Override PIN, "I read it" fallback, no timer.
 *  - POST /api/child/sessions with full metadata.
 *  - EN + HI, Noto Sans Devanagari for Hindi.
 *  - All scoring, sounds, animations, star system.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';

import { StarBackground } from '../../../components/common';
import CharacterAvatar from '../../../components/child/characters/CharacterAvatar';
import { MicIcon, SpeakerIcon, LockIcon, StarIcon } from '../../../components/common/icons';
import { useSpeechSynthesis } from '../../../hooks/useSpeechSynthesis';
import { useLiveWordTracking, MicState } from '../../../hooks/useLiveWordTracking';
import { useChildStore } from '../../../store/childStore';
import { useGameStore } from '../../../store/gameStore';
import { api } from '../../../services/api';
import LevelRewardStars from '../../../components/child/LevelRewardStars';
import StarVault from '../../../components/child/StarVault';
import type { CharacterMood } from '../../../components/child/characters/AstroSvg';
import { alignAndScore, type AlignedWord } from '../../../lib/wordAligner';
import {
  playResultSound,
  classifyResult,
  primeAudioContext,
  isSoundEnabled,
} from '../../../lib/resultSounds';
import ReadingText from '../../../components/child/ReadingText';
import { playWinSong, stopWinSong } from '../../../services/soundService';

import enContent from '../../../content/en/astrotales.json';
import hiContent from '../../../content/hi/astrotales.json';

// ─── Types ────────────────────────────────────────────────────────────────────

interface StorySentence {
  text: string;
  words: string[];
  accepted: string[][];
}

interface Story {
  id: string;
  title: string;
  level: number;
  sentences: StorySentence[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function uuidv4(): string { return crypto.randomUUID(); }
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ─── SVG illustrations (unchanged from original) ─────────────────────────────

function IllustrationRocket() {
  return (
    <svg viewBox="0 0 120 100" width="120" height="100" aria-hidden="true">
      <circle cx="10" cy="15" r="2" fill="#ffd700" />
      <circle cx="100" cy="20" r="1.5" fill="#ffd700" />
      <circle cx="60" cy="8" r="1.5" fill="#ffd700" />
      <ellipse cx="60" cy="55" rx="14" ry="26" fill="#7c5cd8" />
      <polygon points="60,20 46,46 74,46" fill="#3b82d4" />
      <circle cx="60" cy="52" r="7" fill="#e0f2fe" />
      <circle cx="60" cy="52" r="4" fill="#7dd3fc" />
      <polygon points="46,72 38,88 54,78" fill="#1d4ed8" />
      <polygon points="74,72 82,88 66,78" fill="#1d4ed8" />
      <ellipse cx="60" cy="84" rx="7" ry="10" fill="#f59e0b" opacity="0.8" />
      <ellipse cx="60" cy="84" rx="4" ry="6" fill="#fff" opacity="0.5" />
    </svg>
  );
}
function IllustrationStar() {
  return (
    <svg viewBox="0 0 120 100" width="120" height="100" aria-hidden="true">
      <circle cx="60" cy="50" r="36" fill="#ffd700" opacity="0.12" />
      <circle cx="60" cy="50" r="24" fill="#ffd700" opacity="0.18" />
      <polygon points="60,14 68,38 94,38 73,54 81,78 60,62 39,78 47,54 26,38 52,38" fill="#ffd700" />
      <circle cx="54" cy="46" r="3" fill="#1f2328" />
      <circle cx="66" cy="46" r="3" fill="#1f2328" />
      <path d="M52 56 Q60 63 68 56" stroke="#1f2328" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
function IllustrationPlanet() {
  return (
    <svg viewBox="0 0 120 100" width="120" height="100" aria-hidden="true">
      <ellipse cx="60" cy="75" rx="46" ry="8" fill="#1d4ed8" opacity="0.18" />
      <ellipse cx="60" cy="58" rx="46" ry="10" fill="none" stroke="#7c5cd8" strokeWidth="7" opacity="0.55" />
      <circle cx="60" cy="50" r="30" fill="#3b82d4" />
      <ellipse cx="52" cy="38" rx="12" ry="8" fill="#60a5fa" opacity="0.5" />
      <ellipse cx="60" cy="58" rx="46" ry="10" fill="none" stroke="#7c5cd8" strokeWidth="5" strokeDasharray="28 20" opacity="0.8" />
    </svg>
  );
}
const ILLUSTRATIONS = [IllustrationRocket, IllustrationStar, IllustrationPlanet];

// ─── Listening ring ───────────────────────────────────────────────────────────

function ListeningRing() {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: '-12px', borderRadius: '50%', pointerEvents: 'none' }}>
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <circle cx="50" cy="50" r="47" fill="none" stroke="rgba(0,194,255,0.55)" strokeWidth="3"
          style={{ animation: 'at-pulse 1.4s ease-in-out infinite' }} />
      </svg>
      <style>{`
        @keyframes at-pulse { 0%,100%{opacity:0.3;} 50%{opacity:1;} }
        @media(prefers-reduced-motion:reduce){@keyframes at-pulse{0%,100%{opacity:0.5;}}}
      `}</style>
    </div>
  );
}

// ─── PIN overlay ─────────────────────────────────────────────────────────────

function PinOverlay({ onSuccess, onClose, lang }: { onSuccess: () => void; onClose: () => void; lang: 'en' | 'hi'; }) {
  const { t } = useTranslation('child');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!pin || loading) return;
    setLoading(true); setError('');
    try {
      await api.post('/api/child/verify-override-pin', { pin });
      onSuccess();
    } catch (err: any) {
      setError(err?.response?.status === 429 ? t('echo_override_too_many') : t('echo_override_wrong_pin'));
    } finally { setLoading(false); }
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
      style={{
        position: 'absolute', bottom: 8, right: 8, background: 'rgba(13,16,53,0.95)',
        border: '1px solid rgba(123,97,255,0.4)', borderRadius: '0.75rem',
        padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem',
        zIndex: 20, minWidth: '160px',
      }}
      role="dialog" aria-label={t('echo_override_lock_label')}>
      <label htmlFor="at-pin" style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)' }}>
        {t('echo_override_pin_label')}
      </label>
      <input id="at-pin" type="password" inputMode="numeric" maxLength={8} value={pin}
        onChange={(e) => setPin(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); }}
        style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(123,97,255,0.4)', borderRadius: '0.4rem', color: '#fff', padding: '0.4rem 0.6rem', fontSize: '1rem', minHeight: '40px', width: '100%', boxSizing: 'border-box' }}
      />
      {error && <p style={{ margin: 0, fontSize: '0.75rem', color: '#ff6b8a' }}>{error}</p>}
      <div style={{ display: 'flex', gap: '0.4rem' }}>
        <button type="button" onClick={handleSubmit} disabled={loading || !pin}
          style={{ flex: 1, minHeight: '40px', background: 'rgba(123,97,255,0.7)', border: 'none', borderRadius: '0.4rem', color: '#fff', fontWeight: 700, cursor: loading ? 'default' : 'pointer', opacity: (!pin || loading) ? 0.5 : 1 }}>
          {t('echo_override_pin_submit')}
        </button>
        <button type="button" onClick={onClose} aria-label={t('aria_close')}
          style={{ minHeight: '40px', minWidth: '40px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '0.4rem', color: '#fff', cursor: 'pointer' }}>
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="4" y1="4" x2="16" y2="16" /><line x1="16" y1="4" x2="4" y2="16" />
          </svg>
        </button>
      </div>
    </motion.div>
  );
}

// ─── Summary screen ───────────────────────────────────────────────────────────

function SummaryScreen({
  correctWords, totalWords, starsEarned, onContinue, t, lang,
}: {
  correctWords: number; totalWords: number; starsEarned: number;
  onContinue: () => void; t: (k: string, o?: any) => string; lang: 'en' | 'hi';
}) {
  const reduced = prefersReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: reduced ? 0 : 0.4 }}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24, padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ display: 'flex', gap: 12 }}>
        {Array.from({ length: 3 }, (_, i) => (
          <motion.div key={i} initial={{ scale: 0 }}
            animate={{ scale: i < starsEarned ? 1 : 0.5 }}
            transition={{ duration: reduced ? 0 : 0.35, delay: i * 0.12 }}>
            <StarIcon width={40} height={40} style={{ color: i < starsEarned ? '#ffd700' : '#334155' }} />
          </motion.div>
        ))}
      </div>
      <p style={{ fontSize: 22, fontWeight: 700, color: '#fff', margin: 0 }} lang={lang === 'hi' ? 'hi' : undefined}>
        {t('tale_summary_words', { correct: correctWords, total: totalWords })}
      </p>
      <button onClick={onContinue}
        style={{ minHeight: 56, minWidth: 160, padding: '0 28px', background: 'rgba(59,130,212,0.9)', border: 'none', borderRadius: 16, color: '#fff', fontSize: 18, fontWeight: 700, cursor: 'pointer' }}
        lang={lang === 'hi' ? 'hi' : undefined}>
        {t('tale_continue')}
      </button>
    </motion.div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function AstrotalesLite() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const reduced = prefersReducedMotion();
  const profile = useChildStore((s) => s.profile);
  const updatePoints = useChildStore((s) => s.updatePoints);
  const updateStars = useChildStore((s) => s.updateStars);
  useGameStore((s) => s.selectedGame);

  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';
  const characterKey = profile?.character_model_key ?? 'astro';
  const hasOverridePin = Boolean((profile as any)?.has_override_pin);

  const itemFont = lang === 'hi'
    ? '"Noto Sans Devanagari", "Noto Sans", sans-serif'
    : (profile?.preferred_font === 'atkinson'
        ? '"Atkinson Hyperlegible", "OpenDyslexic", sans-serif'
        : profile?.preferred_font === 'default'
          ? 'var(--font-family)'
          : '"OpenDyslexic", "Atkinson Hyperlegible", sans-serif');

  const { speak, isSpeaking, cancel: cancelSpeech } = useSpeechSynthesis();
  const {
    startTracking, stopTracking, resetTracking,
    liveWords, currentWordIdx, isFinal: trackingFinal,
    isActive: trackingActive,
    micState,
    isSupported: sttSupported,
    requiresFallback, finalAlternatives,
  } = useLiveWordTracking();

  // ── Pick story ────────────────────────────────────────────────────────────
  const allStories: Story[] = (lang === 'hi' ? hiContent : enContent).stories as unknown as Story[];
  const savedProgress = profile?.child_game_progress?.find(
    (p: { game_type: string }) => p.game_type === 'astrotales',
  );
  const startLevel = savedProgress?.current_level ?? 1;
  const story = allStories.find((s) => s.level === startLevel) ?? allStories[0];

  // ── Sentence cursor ───────────────────────────────────────────────────────
  const [sentIdx, setSentIdx] = useState(0);
  const [tries, setTries] = useState(0);
  const [replayCount, setReplayCount] = useState(0);
  const sentence: StorySentence | undefined = story.sentences[sentIdx];

  // ── Word-level feedback ───────────────────────────────────────────────────
  // Final scored results (after mic stops)
  const [wordResults, setWordResults] = useState<AlignedWord[]>([]);
  const [showFeedback, setShowFeedback] = useState(false);
  // Which word is pulsing (spoken aloud by guide during correction)
  const [pulsingWordIdx, setPulsingWordIdx] = useState<number>(-1);
  // Left-to-right result sweep: reveal index (-1 = not sweeping, words.length-1 = all revealed)
  const [sweepRevealIdx, setSweepRevealIdx] = useState<number | undefined>(undefined);
  // Ref to track sentence index at time of result, used for auto-rearm guard
  const resultSentIdxRef = useRef<number>(-1);

  // ── Summary / done ────────────────────────────────────────────────────────
  const [storyDone, setStoryDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [summaryCorrect, setSummaryCorrect] = useState(0);
  const [summaryTotal, setSummaryTotal] = useState(0);
  const [starsEarned, setStarsEarned] = useState<0 | 1 | 2 | 3>(0);
  const [totalStarsBefore, setTotalStarsBefore] = useState(0);
  const [totalStarsAfter, setTotalStarsAfter] = useState(0);
  const [rewardDone, setRewardDone] = useState(false);

  // ── Guide mood ────────────────────────────────────────────────────────────
  const [mood, setMood] = useState<CharacterMood>('wave');
  useEffect(() => {
    const tid = window.setTimeout(() => setMood('idle'), 5500);
    return () => clearTimeout(tid);
  }, []);
  useEffect(() => {
    setMood((prev) => {
      if (prev === 'wave') return prev;
      return isSpeaking ? 'speaking' : 'idle';
    });
  }, [isSpeaking]);

  // ── PIN overlay ───────────────────────────────────────────────────────────
  const [showPin, setShowPin] = useState(false);

  // ── Session data ──────────────────────────────────────────────────────────
  interface SentenceRecord {
    sentIdx: number;
    tries: number;
    skipped: boolean;
    first_try_all_correct: boolean;
    all_wrong: boolean;
    wordResults: { target: string; state: string; spoken: string | null }[];
    replayCount: number;
  }
  const sessionRef = useRef({
    client_session_id: uuidv4(),
    started_at: new Date().toISOString(),
    verified_words: 0,
    correct_words: 0,
    self_reported_count: 0,
    skipped_sentences: 0,
    sentences_perfect: 0,       // new: first-try all-correct sentences
    mispronounced: [] as string[],
    match_methods: {} as Record<string, number>,
    sentences: [] as SentenceRecord[],
    sounds_played: 0,
  });

  // ── Unmount / route change: stop tracking, cancel speech ─────────────────
  useEffect(() => {
    return () => {
      stopTracking();
      cancelSpeech();
      stopWinSong();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Speak current sentence ───────────────────────────────────────────────
  const speakSentence = useCallback((text: string) => {
    speak(text, lang, { queue: false });
  }, [speak, lang]);

  useEffect(() => {
    if (!sentence) return;
    resetTracking();
    setShowFeedback(false);
    setWordResults([]);
    setPulsingWordIdx(-1);
    const tid = window.setTimeout(() => speakSentence(sentence.text), 400);
    return () => clearTimeout(tid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentIdx]);

  // ─── React when live tracking finalises ──────────────────────────────────
  useEffect(() => {
    if (!trackingFinal || !sentence) return;

    // Build final scored results from the accumulated alternatives
    const alts = finalAlternatives.length > 0 ? finalAlternatives : [''];
    const aligned = alignAndScore(sentence.words, sentence.accepted, alts, lang);
    processAlignedResult(aligned, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackingFinal]);

  // ─── Core result processor ────────────────────────────────────────────────
  function processAlignedResult(aligned: AlignedWord[], isSelfReported: boolean) {
    if (!sentence) return;

    setWordResults(aligned);
    setShowFeedback(true);

    // ── Result sweep: reveal words left-to-right at 120ms/word ──────────────
    const totalWords = aligned.length;
    setSweepRevealIdx(-1); // start hidden
    for (let i = 0; i < totalWords; i++) {
      const capturedI = i;
      // minimum first-reveal at 600ms, then +120ms per word
      const revealDelay = Math.max(600, 600 + capturedI * 120);
      setTimeout(() => setSweepRevealIdx(capturedI), revealDelay);
    }

    const correctCount = aligned.filter((w) => w.state === 'correct').length;
    const total = aligned.length;
    const allCorrect = correctCount === total;
    const allWrong = correctCount === 0 && !isSelfReported;
    const isFirstTry = tries === 0;

    if (!isSelfReported) {
      sessionRef.current.verified_words += total;
      sessionRef.current.correct_words += correctCount;
      const mispr = aligned.filter((w) => w.state === 'wrong' && w.spoken).map((w) => w.target);
      sessionRef.current.mispronounced.push(...mispr);
      aligned.forEach((w) => {
        const m = w.matchResult.method;
        sessionRef.current.match_methods[m] = (sessionRef.current.match_methods[m] ?? 0) + 1;
      });
      if (allCorrect && isFirstTry) {
        sessionRef.current.sentences_perfect += 1;
      }
    }

    // Determine and play result sound (only after mic stopped)
    const soundType = classifyResult(correctCount, total, isSelfReported);
    const isWinFirstTry = soundType === 'win' && isFirstTry && !isSelfReported;
    // Cancel speech before playing so mic doesn't pick it up
    cancelSpeech();
    if (isSoundEnabled()) {
      // Small delay to ensure SR has fully stopped
      if (isWinFirstTry) {
        setTimeout(() => {
          sessionRef.current.sounds_played += 1;
          const praiseText = isSelfReported ? t('tale_guide_correct') : t('tale_perfect_sentence');
          void playWinSong().then(() => {
            setMood('celebrate');
            speak(praiseText, lang, { queue: false });
            setTimeout(() => {
              setMood('idle');
              advanceSentence(aligned, false, isSelfReported);
            }, 1400);
          });
        }, 180);
      } else {
        setTimeout(() => {
          playResultSound(soundType);
          sessionRef.current.sounds_played += 1;
        }, 180);
      }
    }

    if (allCorrect) {
      setMood('celebrate');
      // If playing win song, praise is queued in the .then() above; skip here
      if (!isWinFirstTry || !isSoundEnabled()) {
        speak(isSelfReported ? t('tale_guide_correct') : t('tale_perfect_sentence'), lang, { queue: true });
        setTimeout(() => {
          setMood('idle');
          advanceSentence(aligned, false, isSelfReported);
        }, 1400);
      }
      return;
    }

    if (allWrong) {
      setMood('oops');
      speak(t('tale_all_wrong_try'), lang, { queue: true });
    } else {
      setMood('oops');
      speak(t('tale_mixed_guide'), lang, { queue: true });
    }

    // Speak each red word one-by-one, pulsing each as it's said
    const wrongWords = aligned
      .map((w, i) => ({ ...w, idx: i }))
      .filter((w) => w.state === 'wrong');

    let delay = allWrong ? 1400 : 1200;
    for (const ww of wrongWords) {
      const capturedIdx = ww.idx;
      const capturedTarget = ww.target;
      setTimeout(() => {
        setPulsingWordIdx(capturedIdx);
        speak(capturedTarget, lang, { queue: true });
      }, delay);
      delay += 700;
    }
    setTimeout(() => {
      setPulsingWordIdx(-1);
      setMood('idle');
    }, delay);

    const newTries = tries + 1;
    setTries(newTries);
    if (newTries >= 3) {
      speak(t('tale_guide_skip'), lang, { queue: true });
      setTimeout(() => advanceSentence(aligned, true, isSelfReported), delay + 400);
    } else {
      // Prompt child to re-read, then auto-rearm mic
      speak(t('tale_try_again_sentence'), lang, { queue: true });
      const rearmDelay = delay + 1200;
      const guardSentIdx = sentIdx;
      resultSentIdxRef.current = guardSentIdx;
      setTimeout(() => {
        // Only re-arm if still on the same sentence
        if (resultSentIdxRef.current !== guardSentIdx) return;
        if (!sentence) return;
        resetTracking();
        setShowFeedback(false);
        setWordResults([]);
        setSweepRevealIdx(undefined);
        startTracking({ words: sentence.words, accepted: sentence.accepted }, lang);
      }, rearmDelay);
    }
  }

  // ─── Advance sentence ─────────────────────────────────────────────────────
  function advanceSentence(aligned: AlignedWord[], skipped: boolean, isSelfReported: boolean) {
    const correctCount = aligned.filter((w) => w.state === 'correct').length;
    const allCorrect = correctCount === aligned.length;
    sessionRef.current.sentences.push({
      sentIdx,
      tries,
      skipped,
      first_try_all_correct: tries === 0 && allCorrect && !isSelfReported,
      all_wrong: correctCount === 0 && !isSelfReported && aligned.length > 0,
      wordResults: aligned.map((w) => ({ target: w.target, state: w.state, spoken: w.spoken })),
      replayCount,
    });
    if (skipped) sessionRef.current.skipped_sentences += 1;

    setSummaryCorrect((c) => c + correctCount);
    setSummaryTotal((tot) => tot + aligned.length);

    setShowFeedback(false);
    setWordResults([]);
    setSweepRevealIdx(undefined);
    setTries(0);
    setReplayCount(0);
    setPulsingWordIdx(-1);
    resultSentIdxRef.current = -1;
    resetTracking();

    if (sentIdx + 1 < story.sentences.length) {
      setSentIdx((s) => s + 1);
    } else {
      setStoryDone(true);
    }
  }

  // ─── "I read it" (fallback) ───────────────────────────────────────────────
  function handleISaidIt() {
    sessionRef.current.self_reported_count += 1;
    setMood('celebrate');
    const fakeAligned: AlignedWord[] = (sentence?.words ?? []).map((w) => ({
      target: w, spoken: w, state: 'correct',
      matchResult: { matched: true, method: 'exact' },
    }));
    processAlignedResult(fakeAligned, true);
  }

  // ─── PIN override ─────────────────────────────────────────────────────────
  function handlePinSuccess() {
    setShowPin(false);
    sessionRef.current.self_reported_count += 1;
    const fakeAligned: AlignedWord[] = (sentence?.words ?? []).map((w) => ({
      target: w, spoken: w, state: 'correct',
      matchResult: { matched: true, method: 'exact' },
    }));
    speak(t('echo_override_success'), lang, { queue: false });
    processAlignedResult(fakeAligned, true);
  }

  // ─── Submit session ───────────────────────────────────────────────────────
  async function submitSession() {
    if (submitting) return;
    setSubmitting(true);
    const s = sessionRef.current;
    const endedAt = new Date().toISOString();
    const accuracy = s.verified_words > 0
      ? Math.round((s.correct_words / s.verified_words) * 1000) / 1000
      : null;
    try {
      const res = await api.post('/api/child/sessions', {
        client_session_id: s.client_session_id,
        game_type: 'astrotales',
        started_at: s.started_at,
        ended_at: endedAt,
        level: story.level,
        score: s.correct_words,
        attempts: s.verified_words,
        errors: {
          mispronounced_words: s.mispronounced.reduce((acc: Record<string, number>, w) => {
            acc[w] = (acc[w] ?? 0) + 1; return acc;
          }, {}),
          match_methods: s.match_methods,
        },
        self_reported_count: s.self_reported_count,
        metadata: {
          total_moves: s.verified_words + s.self_reported_count,
          wrong_moves: s.verified_words - s.correct_words,
          completion_time_ms: new Date(endedAt).getTime() - new Date(s.started_at).getTime(),
          tutorial_replays: 0,
          accuracy,
          skipped_sentences: s.skipped_sentences,
          sentences_perfect: s.sentences_perfect,
          sounds_played: s.sounds_played,
          per_sentence: s.sentences,
        },
      });
      if (res.data?.total_points != null && updatePoints) {
        updatePoints(res.data.total_points, res.data.points_balance);
      }
      const before = profile?.total_stars ?? 0;
      setStarsEarned((res.data?.stars_earned ?? 0) as 0 | 1 | 2 | 3);
      setTotalStarsBefore(before);
      setTotalStarsAfter(res.data?.total_stars ?? before + (res.data?.stars_earned ?? 0));
      if (res.data?.total_stars != null) updateStars(res.data.total_stars);
    } catch {
      const before = profile?.total_stars ?? 0;
      setStarsEarned(0);
      setTotalStarsBefore(before);
      setTotalStarsAfter(before);
    } finally {
      setSubmitting(false);
    }
  }

  // ─── Mic button ───────────────────────────────────────────────────────────
  function handleMicTap() {
    primeAudioContext(); // ensure AC alive after user gesture
    if (trackingActive) {
      stopTracking();
      return;
    }
    if (!sentence) return;
    resetTracking();
    setShowFeedback(false);
    setWordResults([]);
    setSweepRevealIdx(undefined);
    resultSentIdxRef.current = sentIdx;
    startTracking({ words: sentence.words, accepted: sentence.accepted }, lang);
  }

  // Keyboard handler: Enter/Space = toggle mic, Esc = stop
  function handleMicKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleMicTap();
    } else if (e.key === 'Escape' && trackingActive) {
      e.preventDefault();
      stopTracking();
    }
  }

  // ─── Replay ───────────────────────────────────────────────────────────────
  function handleReplay() {
    if (!sentence) return;
    setReplayCount((r) => r + 1);
    speakSentence(sentence.text);
  }

  // ─── Illustration ─────────────────────────────────────────────────────────
  const IllComp = ILLUSTRATIONS[sentIdx % ILLUSTRATIONS.length];

  // ─── Determine word statuses for ReadingText ──────────────────────────────
  // Priority: showFeedback (final scored) > live tracking > plain text mode
  const showReadingText = (showFeedback && wordResults.length > 0)
    || (trackingActive && liveWords.length > 0);

  // Map word result states to WordStatus for ReadingText.
  // During live reading: no green/red — use 'spoken' for confirmed words (cyan tint).
  // After scoring (showFeedback): use correct/incorrect for final display.
  const displayStatuses = showFeedback && wordResults.length > 0
    ? wordResults.map((w) =>
        w.state === 'correct' ? ('correct' as const)
        : w.state === 'wrong' ? ('incorrect' as const)
        : ('unread' as const)
      )
    : liveWords.map((w) =>
        w.state === 'correct' ? ('spoken' as const)   // confirmed during reading → soft cyan
        : w.state === 'wrong' ? ('spoken' as const)   // confirmed during reading → soft cyan
        : w.state === 'current' ? ('current' as const)
        : ('unread' as const)
      );

  // ─── Story done — auto-submit then reward ─────────────────────────────────
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    if (storyDone && !submitting && starsEarned === 0 && totalStarsBefore === 0 && totalStarsAfter === 0) {
      submitSession();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyDone]);

  if (storyDone) {
    return (
      <div style={{ position: 'relative', minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <StarBackground intensity="full" />
        <div style={{ position: 'relative', zIndex: 10, width: '100%', maxWidth: 520, padding: '1.5rem' }}>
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
          {rewardDone && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1rem' }}>
              <button
                onClick={() => navigate('/child/dashboard')}
                style={{ minHeight: 56, minWidth: 160, padding: '0 28px', background: 'rgba(59,130,212,0.9)', border: 'none', borderRadius: 16, color: '#fff', fontSize: 18, fontWeight: 700, cursor: 'pointer' }}
                lang={lang === 'hi' ? 'hi' : undefined}
              >
                {t('tale_continue')}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!sentence) return null;

  const isListening = trackingActive;
  const isUsingFallback = requiresFallback || !sttSupported;
  // Paused = 4s silence, show visual indicator
  const isPaused = micState === MicState.Paused;
  const isError = micState === MicState.Error;

  return (
    <div style={{ position: 'relative', minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', overflowX: 'hidden', overflowY: 'auto', paddingBottom: 32 }}>
      <StarBackground intensity="calm" />

      {/* ── Top bar ──────────────────────────────────────────────────────── */}
      <div style={{ position: 'relative', zIndex: 10, width: '100%', maxWidth: 640, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px' }}>
        <button onClick={() => navigate('/child/dashboard')} aria-label={t('tale_back')}
          style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', minWidth: 'var(--game-nav)', minHeight: 'var(--game-nav)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width={28} height={28} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M13 4l-6 6 6 6" stroke="#94a3b8" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <span style={{ color: '#94a3b8', fontSize: 'clamp(1rem, 2vw, 1.3rem)' }} lang={lang === 'hi' ? 'hi' : undefined}>
          {t('tale_sentence_of', { current: sentIdx + 1, total: story.sentences.length })}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <StarVault />
          <button onClick={handleReplay} aria-label={t('tale_replay')}
            style={{ background: 'rgba(0,194,255,0.12)', border: '1.5px solid rgba(0,194,255,0.3)', borderRadius: '50%', cursor: 'pointer', minWidth: 'var(--game-nav)', minHeight: 'var(--game-nav)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <SpeakerIcon width={28} height={28} style={{ color: '#00c2ff' }} />
          </button>
        </div>
      </div>

      {/* ── Character guide ───────────────────────────────────────────────── */}
      <div style={{ position: 'relative', zIndex: 10, marginTop: 4 }}>
        <CharacterAvatar characterKey={characterKey} mood={mood} size={160} />
      </div>

      {/* ── Illustration ──────────────────────────────────────────────────── */}
      <div style={{ position: 'relative', zIndex: 10, marginTop: 12, transform: 'scale(1.4)', transformOrigin: 'top center' }}>
        <IllComp />
      </div>

      {/* ── Sentence display (crossfade on sentence change) ───────────────── */}
      <div style={{ position: 'relative', zIndex: 10, width: '100%', maxWidth: 640, padding: '0 20px', marginTop: 40, minHeight: 120 }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={sentIdx}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.6 }}
          >
            {showReadingText && sentence ? (
              <ReadingText
                words={sentence.words}
                statuses={displayStatuses}
                activeIndex={showFeedback ? -1 : currentWordIdx}
                lang={lang}
                itemFont={itemFont}
                pulsingWordIdx={pulsingWordIdx}
                sweepRevealIdx={showFeedback ? sweepRevealIdx : undefined}
                reduced={reduced}
              />
            ) : (
              <p
                aria-live="polite"
                role="status"
                lang={lang === 'hi' ? 'hi' : undefined}
                style={{
                  fontSize: 'clamp(26px, 3.5vw, 40px)',
                  fontWeight: 700,
                  lineHeight: lang === 'hi' ? 2.0 : 1.85,
                  wordSpacing: '0.18em',
                  letterSpacing: '0.12em',
                  color: '#e2e8f0',
                  margin: 0,
                  fontFamily: itemFont,
                  background: 'rgba(5,7,26,0.72)',
                  borderRadius: 16,
                  padding: '18px 24px',
                  backdropFilter: 'blur(6px)',
                  WebkitBackdropFilter: 'blur(6px)',
                  border: '1px solid rgba(123,97,255,0.15)',
                }}
              >
                {sentence.text}
              </p>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* ── STT / fallback / error notice ────────────────────────────────── */}
      {!sttSupported && (
        <p style={{ color: '#94a3b8', fontSize: 13, margin: '8px 20px 0', textAlign: 'center' }}
          lang={lang === 'hi' ? 'hi' : undefined}>
          {t('tale_stt_notice')}
        </p>
      )}
      {isError && (
        <p style={{ color: '#fca5a5', fontSize: 13, margin: '8px 20px 0', textAlign: 'center' }}
          lang={lang === 'hi' ? 'hi' : undefined}>
          {t('tale_mic_error', 'Microphone error. Please tap the mic to try again.')}
        </p>
      )}
      {isPaused && isListening && (
        <p style={{ color: '#93c5fd', fontSize: 13, margin: '8px 20px 0', textAlign: 'center' }}
          lang={lang === 'hi' ? 'hi' : undefined}>
          {t('tale_paused', 'Paused — keep reading!')}
        </p>
      )}

      {/* ── Action area ───────────────────────────────────────────────────── */}
      {/* data-no-click-sound: suppress click sound while STT is active so mic doesn't pick it up */}
      <div
        style={{ position: 'relative', zIndex: 10, marginTop: 'var(--game-gap)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--game-gap)' }}
        {...(isListening ? { 'data-no-click-sound': true } : {})}
      >
        {isUsingFallback ? (
          /* Fallback: "I read it" button */
          <motion.button
            onClick={handleISaidIt}
            whileTap={reduced ? {} : { scale: 0.94 }}
            aria-label={t('tale_i_read_it')}
            style={{
              minWidth: 240, minHeight: 'var(--game-btn)',
              background: 'rgba(124,92,216,0.85)', border: 'none', borderRadius: 20,
              color: '#fff', fontSize: 'clamp(18px, 2.5vw, 24px)', fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14,
              touchAction: 'manipulation',
            }}
            lang={lang === 'hi' ? 'hi' : undefined}
          >
            <svg width={32} height={32} viewBox="0 0 26 26" fill="none" aria-hidden="true">
              <rect x="2" y="3" width="10" height="20" rx="2" fill="#fff" opacity="0.9" />
              <rect x="14" y="3" width="10" height="20" rx="2" fill="#fff" opacity="0.6" />
              <line x1="13" y1="3" x2="13" y2="23" stroke="#7c5cd8" strokeWidth="2" />
            </svg>
            {t('tale_i_read_it')}
          </motion.button>
        ) : (
          /* Mic button — data-no-click-sound while listening so STT doesn't hear click */
          <div style={{ position: 'relative' }}>
            {(isListening || isPaused) && <ListeningRing />}
            <motion.button
              onClick={handleMicTap}
              onKeyDown={handleMicKeyDown}
              whileTap={reduced ? {} : { scale: 0.93 }}
              aria-label={
                isPaused ? t('tale_paused', 'Paused') :
                isListening ? t('tale_listening') :
                t('tale_tap_mic')
              }
              aria-pressed={isListening}
              title={t('tale_mic_privacy', 'Voice is processed by your browser\'s speech service.')}
              style={{
                width: 'var(--game-btn)', height: 'var(--game-btn)', borderRadius: '50%',
                background: isPaused ? 'rgba(251,191,36,0.22)'
                  : isListening ? 'rgba(0,194,255,0.22)'
                  : 'rgba(124,92,216,0.85)',
                border: `3px solid ${
                  isPaused ? 'rgba(251,191,36,0.8)'
                  : isListening ? 'rgba(0,194,255,0.8)'
                  : 'rgba(124,92,216,0.4)'
                }`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', position: 'relative', touchAction: 'manipulation',
                boxShadow: isPaused ? '0 0 28px rgba(251,191,36,0.5)'
                  : isListening ? '0 0 28px rgba(0,194,255,0.6)'
                  : '0 0 18px rgba(124,92,216,0.5)',
              }}
            >
              <MicIcon width={44} height={44} style={{ color: '#fff' }} />
            </motion.button>
          </div>
        )}

        {/* Tries indicator */}
        {tries > 0 && (
          <div style={{ display: 'flex', gap: 10 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{
                width: 14, height: 14, borderRadius: '50%',
                background: i < tries ? '#fbbf24' : 'rgba(255,255,255,0.2)',
              }} />
            ))}
          </div>
        )}
      </div>

      {/* ── PIN override ──────────────────────────────────────────────────── */}
      {hasOverridePin && !showPin && (
        <button
          onClick={() => setShowPin(true)}
          aria-label={t('echo_override_lock_label')}
          style={{
            position: 'absolute', bottom: 12, right: 12,
            background: 'none', border: 'none', cursor: 'pointer',
            minWidth: 40, minHeight: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <LockIcon width={20} height={20} style={{ color: '#475569' }} />
        </button>
      )}
      <AnimatePresence>
        {showPin && (
          <PinOverlay lang={lang} onSuccess={handlePinSuccess} onClose={() => setShowPin(false)} />
        )}
      </AnimatePresence>

      {/* Keyboard/motion styles */}
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          * { animation-duration: 0.001ms !important; transition-duration: 0.001ms !important; }
        }
      `}</style>
    </div>
  );
}
