/**
 * useSpeechRecognition.ts
 *
 * Wraps Web Speech API SpeechRecognition (Chrome/Edge only).
 *
 * startListening(lang)  — starts recognition; up to 5 alternatives
 * stopListening()       — stops
 * transcript            — array of up to 5 candidate strings from the last result
 * isSupported           — false in Firefox / Safari → show "I said it!" fallback
 * requiresFallback      — becomes true on permission-denied / network / no-speech
 * errorMessage          — user-visible message when requiresFallback = true
 */

import { useState, useRef, useCallback, useEffect } from 'react';

export interface UseSpeechRecognitionResult {
  startListening: (lang: 'en' | 'hi') => void;
  stopListening: () => void;
  transcript: string[];
  isListening: boolean;
  isSupported: boolean;
  requiresFallback: boolean;
  errorMessage: string | null;
  resetTranscript: () => void;
}

// Polyfill type — SpeechRecognition not in all TS lib versions
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}
interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  maxAlternatives: number;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: ((event: Event) => void) | null;
}

function getSpeechRecognition(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeechRecognition(): UseSpeechRecognitionResult {
  const SpeechRecognitionCtor = getSpeechRecognition();
  const isSupported = SpeechRecognitionCtor !== null;

  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState<string[]>([]);
  const [requiresFallback, setRequiresFallback] = useState(!isSupported);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    isSupported ? null : null  // Firefox: no message until they try
  );

  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      recRef.current?.abort();
    };
  }, []);

  const startListening = useCallback((lang: 'en' | 'hi') => {
    if (!SpeechRecognitionCtor) {
      setRequiresFallback(true);
      return;
    }

    // Stop any active instance first
    recRef.current?.abort();

    const rec = new SpeechRecognitionCtor();
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
    rec.maxAlternatives = 5;
    rec.continuous = false;
    rec.interimResults = false;

    rec.onresult = (event: SpeechRecognitionEvent) => {
      const results = event.results[0];
      const alts: string[] = [];
      for (let i = 0; i < results.length; i++) {
        alts.push(results[i].transcript.trim().toLowerCase());
      }
      setTranscript(alts);
      setIsListening(false);
    };

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      setIsListening(false);
      switch (event.error) {
        case 'not-allowed':
        case 'permission-denied':
          setRequiresFallback(true);
          setErrorMessage('Microphone blocked. Tap "I said it!" to continue.');
          break;
        case 'no-speech':
          setRequiresFallback(true);
          setErrorMessage("I couldn't hear anything. Try again or tap \"I said it!\".");
          break;
        case 'network':
          setRequiresFallback(true);
          setErrorMessage('Speech check unavailable. Tap "I said it!" to continue.');
          break;
        case 'aborted':
          // Silent — user or code cancelled
          break;
        default:
          setRequiresFallback(true);
          setErrorMessage('Speech unavailable. Tap "I said it!" to continue.');
      }
    };

    rec.onend = () => {
      setIsListening(false);
    };

    recRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
      setTranscript([]);
    } catch {
      setRequiresFallback(true);
      setIsListening(false);
    }
  }, [SpeechRecognitionCtor]);

  const stopListening = useCallback(() => {
    recRef.current?.stop();
    setIsListening(false);
  }, []);

  const resetTranscript = useCallback(() => {
    setTranscript([]);
    setErrorMessage(null);
  }, []);

  return {
    startListening,
    stopListening,
    transcript,
    isListening,
    isSupported,
    requiresFallback,
    errorMessage,
    resetTranscript,
  };
}
