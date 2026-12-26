/**
 * useLiveWordTracking.ts — Upgraded for Astrotales live reading.
 *
 * Drives continuous SpeechRecognition (continuous=true, interimResults=true,
 * maxAlternatives=5) and aligns each result against the target sentence using
 * the pure state-machine in lib/wordAlignment.ts.
 *
 * Key behaviours vs previous version:
 *  - Auto-restart on browser session end while child is still reading
 *  - 4-second silence → Paused mic state (marker stays, no lock)
 *  - Window-limited alignment (confirmedIndex..confirmedIndex+2)
 *  - Transcript-reset deduplication (processedTokenCount per session)
 *  - ~120ms debounce on interim updates (prevents flicker)
 *  - onerror: 'no-speech' → silent retry; 'not-allowed' → requiresFallback
 *
 * Exported MicState enum:
 *   Idle | Listening | Recognizing | Paused | Completed | Error
 *
 * Public API (unchanged shape for AstrotalesLite compatibility):
 *   startTracking(sentence, lang) — begins continuous recognition
 *   stopTracking()                — stops and finalises
 *   resetTracking()               — resets to blank state
 *   liveWords                     — LiveWord[], one per sentence word
 *   currentWordIdx                — −1 = none
 *   isFinal                       — true after recognition ends
 *   isActive                      — true while recognizer is running
 *   micState                      — MicState enum (NEW)
 *   isSupported                   — false in Firefox/Safari
 *   requiresFallback              — set after mic-denied error
 *   finalAlternatives             — all alternatives of last final result
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  alignTranscript,
  createInitialState,
  finalizeState,
  tokenize,
  type AlignmentState,
  type WordStatus,
} from '../lib/wordAlignment';

// ─── Types ────────────────────────────────────────────────────────────────────

export type LiveWordState = 'unread' | 'current' | 'correct' | 'wrong';

export interface LiveWord {
  target: string;
  spoken: string | null;
  state: LiveWordState;
}

export enum MicState {
  Idle = 'idle',
  Listening = 'listening',
  Recognizing = 'recognizing',
  Paused = 'paused',
  Completed = 'completed',
  Error = 'error',
}

interface SentenceSpec {
  words: string[];
  accepted: string[][];
}

// ─── Browser SpeechRecognition types ─────────────────────────────────────────

interface SREvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}
interface SRErrorEvent extends Event { error: string; }
interface SRInstance extends EventTarget {
  lang: string;
  maxAlternatives: number;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: ((e: Event) => void) | null;
}

function getSR(): (new () => SRInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/** Debounce delay (ms) for applying interim alignment updates to React state */
const INTERIM_DEBOUNCE_MS = 120;
/** Silence timeout (ms) before entering Paused state */
const SILENCE_PAUSE_MS = 4000;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Map internal WordStatus to the LiveWordState expected by the UI */
function toDisplayState(s: WordStatus): LiveWordState {
  if (s === 'correct') return 'correct';
  if (s === 'incorrect') return 'wrong';
  if (s === 'current') return 'current';
  return 'unread';
}

function buildLiveWords(targets: string[], statuses: WordStatus[]): LiveWord[] {
  return targets.map((target, i) => ({
    target,
    spoken: null,
    state: toDisplayState(statuses[i] ?? 'unread'),
  }));
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UseLiveWordTrackingResult {
  startTracking: (sentence: SentenceSpec, lang: 'en' | 'hi') => void;
  stopTracking: () => void;
  resetTracking: () => void;
  liveWords: LiveWord[];
  currentWordIdx: number;
  isFinal: boolean;
  isActive: boolean;
  micState: MicState;
  isSupported: boolean;
  requiresFallback: boolean;
  finalAlternatives: string[];
}

const BLANK_RESULT: UseLiveWordTrackingResult = {
  startTracking: () => {},
  stopTracking: () => {},
  resetTracking: () => {},
  liveWords: [],
  currentWordIdx: -1,
  isFinal: false,
  isActive: false,
  micState: MicState.Idle,
  isSupported: false,
  requiresFallback: false,
  finalAlternatives: [],
};

export function useLiveWordTracking(): UseLiveWordTrackingResult {
  const SRCtor = getSR();
  const isSupported = SRCtor !== null;

  const [liveWords, setLiveWords] = useState<LiveWord[]>([]);
  const [currentWordIdx, setCurrentWordIdx] = useState(-1);
  const [isFinal, setIsFinal] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [micState, setMicState] = useState<MicState>(MicState.Idle);
  const [requiresFallback, setRequiresFallback] = useState(!isSupported);
  const [finalAlternatives, setFinalAlternatives] = useState<string[]>([]);

  // Stable refs — avoid stale closures inside SR callbacks
  const sentenceRef = useRef<SentenceSpec | null>(null);
  const langRef = useRef<'en' | 'hi'>('en');
  const srRef = useRef<SRInstance | null>(null);

  // Core alignment state (the pure state-machine)
  const alignStateRef = useRef<AlignmentState>(createInitialState(0));

  // Debounce timer for interim updates
  const interimTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Pending (debounced) interim state
  const pendingInterimRef = useRef<AlignmentState | null>(null);

  // Silence detection
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Whether we should auto-restart on end (set to false by stopTracking / unmount)
  const shouldRestartRef = useRef(false);
  // Suppress restart during intentional stop
  const stoppingRef = useRef(false);

  /** Flush any pending interim update immediately */
  function flushInterim() {
    if (interimTimerRef.current) {
      clearTimeout(interimTimerRef.current);
      interimTimerRef.current = null;
    }
    if (pendingInterimRef.current) {
      const as = pendingInterimRef.current;
      pendingInterimRef.current = null;
      const sent = sentenceRef.current;
      if (!sent) return;
      setLiveWords(buildLiveWords(sent.words, as.statuses));
      const ci = as.pendingIndex >= 0 ? as.pendingIndex : as.confirmedIndex;
      setCurrentWordIdx(ci);
    }
  }

  function resetSilenceTimer() {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      // 4 seconds of silence → Paused
      setMicState(MicState.Paused);
    }, SILENCE_PAUSE_MS);
  }

  // Abort on unmount
  useEffect(() => {
    return () => {
      shouldRestartRef.current = false;
      stoppingRef.current = true;
      srRef.current?.abort();
      if (interimTimerRef.current) clearTimeout(interimTimerRef.current);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    };
  }, []);

  const resetTracking = useCallback(() => {
    shouldRestartRef.current = false;
    stoppingRef.current = true;
    srRef.current?.abort();
    srRef.current = null;
    sentenceRef.current = null;
    alignStateRef.current = createInitialState(0);
    if (interimTimerRef.current) clearTimeout(interimTimerRef.current);
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    pendingInterimRef.current = null;
    setLiveWords([]);
    setCurrentWordIdx(-1);
    setIsFinal(false);
    setIsActive(false);
    setMicState(MicState.Idle);
    setFinalAlternatives([]);
  }, []);

  const stopTracking = useCallback(() => {
    shouldRestartRef.current = false;
    stoppingRef.current = true;
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    flushInterim();
    srRef.current?.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Internal: create and start a new SR instance with the current sentence */
  function startSR(sentence: SentenceSpec, lang: 'en' | 'hi') {
    if (!SRCtor) return;
    const sr = new SRCtor();
    sr.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
    sr.maxAlternatives = 5;
    sr.continuous = true;
    sr.interimResults = true;
    srRef.current = sr;

    sr.onresult = (event: SREvent) => {
      if (!sentenceRef.current) return;
      const sent = sentenceRef.current;
      const l = langRef.current;

      // Reset silence timer on any speech activity
      resetSilenceTimer();
      setMicState(MicState.Recognizing);

      // Collect all alternative transcript strings
      const latestResult = event.results[event.results.length - 1];
      const latestIsFinal = latestResult.isFinal;

      // Build the full best transcript across all accumulated results
      let fullBestTranscript = '';
      for (let ri = 0; ri < event.results.length; ri++) {
        fullBestTranscript += (ri > 0 ? ' ' : '') + event.results[ri][0].transcript;
      }

      // Collect all alternatives for the latest result chunk only
      const latestAlts: string[] = [];
      for (let ai = 0; ai < latestResult.length; ai++) {
        latestAlts.push(latestResult[ai].transcript.trim().toLowerCase());
      }

      // Build alternatives array: best full transcript + individual chunk alternatives
      const alternatives: string[] = [fullBestTranscript, ...latestAlts.slice(1)];

      const prevState = alignStateRef.current;
      const { state: newState, advanced } = alignTranscript(
        sent.words,
        sent.accepted,
        prevState,
        { alternatives, isFinal: latestIsFinal, lang: l },
      );

      alignStateRef.current = newState;

      if (latestIsFinal) {
        // Final: flush any debounced interim, apply immediately
        if (interimTimerRef.current) {
          clearTimeout(interimTimerRef.current);
          interimTimerRef.current = null;
        }
        pendingInterimRef.current = null;

        setLiveWords(buildLiveWords(sent.words, newState.statuses));
        const ci = newState.pendingIndex >= 0 ? newState.pendingIndex : newState.confirmedIndex;
        setCurrentWordIdx(ci);

        // Store latest alternatives for external use
        setFinalAlternatives(latestAlts);

        // Check if all words are confirmed — auto-stop so child doesn't have to tap
        const allDone = newState.confirmedIndex >= sent.words.length - 1
          || newState.statuses.every((s) => s === 'correct' || s === 'incorrect');
        if (allDone) {
          shouldRestartRef.current = false;
          stoppingRef.current = true;
          srRef.current?.stop();
        }
      } else {
        // Interim: debounce the state update
        if (advanced) {
          pendingInterimRef.current = newState;
          if (interimTimerRef.current) clearTimeout(interimTimerRef.current);
          interimTimerRef.current = setTimeout(() => {
            interimTimerRef.current = null;
            const ps = pendingInterimRef.current;
            pendingInterimRef.current = null;
            if (!ps || !sentenceRef.current) return;
            setLiveWords(buildLiveWords(sentenceRef.current.words, ps.statuses));
            const ci = ps.pendingIndex >= 0 ? ps.pendingIndex : ps.confirmedIndex;
            setCurrentWordIdx(ci);
          }, INTERIM_DEBOUNCE_MS);
        }
      }
    };

    sr.onerror = (event: SRErrorEvent) => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (event.error === 'aborted') return; // intentional stop, ignore

      switch (event.error) {
        case 'not-allowed':
        case 'permission-denied':
          setRequiresFallback(true);
          setIsActive(false);
          setMicState(MicState.Error);
          shouldRestartRef.current = false;
          break;
        case 'no-speech':
          // Not an error — recognition timed out waiting for speech.
          // onend will fire and auto-restart if still active.
          break;
        case 'network':
          setMicState(MicState.Error);
          setIsActive(false);
          shouldRestartRef.current = false;
          break;
        default:
          // For unknown errors, let onend handle restart logic
          break;
      }
    };

    sr.onend = () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);

      // If we should auto-restart (child is still reading), do so
      if (shouldRestartRef.current && !stoppingRef.current) {
        try {
          // Tiny delay to let the browser recover before restarting
          setTimeout(() => {
            if (!shouldRestartRef.current || stoppingRef.current || !sentenceRef.current) return;
            const newSr = new SRCtor!();
            newSr.lang = srRef.current?.lang ?? (langRef.current === 'hi' ? 'hi-IN' : 'en-US');
            newSr.maxAlternatives = 5;
            newSr.continuous = true;
            newSr.interimResults = true;
            // Re-attach handlers from the current sr variable
            newSr.onresult = sr.onresult;
            newSr.onerror = sr.onerror;
            newSr.onend = sr.onend;
            srRef.current = newSr;
            try { newSr.start(); } catch { /* ignore if already started */ }
          }, 80);
        } catch { /* ignore */ }
        return;
      }

      // Intentional stop or error: finalize
      stoppingRef.current = false;
      setIsActive(false);

      const sent = sentenceRef.current;
      if (!sent) { setIsFinal(true); return; }

      flushInterim();
      const finalized = finalizeState(alignStateRef.current);
      alignStateRef.current = finalized;

      setLiveWords(buildLiveWords(sent.words, finalized.statuses));
      setCurrentWordIdx(-1);
      setIsFinal(true);
      setMicState(MicState.Completed);
    };

    stoppingRef.current = false;
    try {
      sr.start();
    } catch {
      setRequiresFallback(true);
      setIsActive(false);
    }
  }

  const startTracking = useCallback((sentence: SentenceSpec, lang: 'en' | 'hi') => {
    if (!SRCtor) { setRequiresFallback(true); return; }

    // Abort any existing session
    srRef.current?.abort();

    sentenceRef.current = sentence;
    langRef.current = lang;
    alignStateRef.current = createInitialState(sentence.words.length);
    shouldRestartRef.current = true;
    stoppingRef.current = false;

    if (interimTimerRef.current) clearTimeout(interimTimerRef.current);
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    pendingInterimRef.current = null;

    // Initialise live words — first word as 'current'
    const initialStatuses = createInitialState(sentence.words.length).statuses;
    setLiveWords(buildLiveWords(sentence.words, initialStatuses));
    setCurrentWordIdx(sentence.words.length > 0 ? 0 : -1);
    setIsFinal(false);
    setFinalAlternatives([]);
    setIsActive(true);
    setMicState(MicState.Listening);

    startSR(sentence, lang);
    resetSilenceTimer();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [SRCtor]);

  if (!isSupported) return BLANK_RESULT;

  return {
    startTracking,
    stopTracking,
    resetTracking,
    liveWords,
    currentWordIdx,
    isFinal,
    isActive,
    micState,
    isSupported,
    requiresFallback,
    finalAlternatives,
  };
}
