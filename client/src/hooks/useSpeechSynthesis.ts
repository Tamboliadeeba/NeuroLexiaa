/**
 * useSpeechSynthesis.ts
 *
 * Wraps Web SpeechSynthesis API.
 *
 * speak(text, lang, options?)
 *   - cancels current speech by default (unless { queue: true })
 *   - waits for voiceschanged before choosing a voice
 *   - if no matching voice found, sets voiceMissing = true (visible notice)
 *
 * replay()  — re-speaks the last utterance
 * cancel()  — silences immediately
 *
 * Route-change: import and call cancel() in a useEffect cleanup,
 * OR use the useLocation pattern shown in LanguagePicker.
 *
 * prefers-reduced-motion: speak() becomes a no-op; text is still shown large.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export interface SpeakOptions {
  /** queue=true appends instead of cancelling (celebration lines only) */
  queue?: boolean;
}

export interface UseSpeechSynthesisResult {
  speak: (text: string, lang: 'en' | 'hi', opts?: SpeakOptions) => void;
  replay: () => void;
  cancel: () => void;
  isSpeaking: boolean;
  voiceMissing: boolean;
}

// ── Voice cache: keyed by language tag ──────────────────────────────────────
const _voiceCache: Partial<Record<'en' | 'hi', SpeechSynthesisVoice | null>> = {};

/**
 * Resolve the best available voice for a language.
 * Hindi: prefers hi-IN (Google/Microsoft), then any hi-* voice.
 * English: prefers en-US, then en-GB, then any en-* voice.
 * Results are cached after first successful pick; cache is cleared on voiceschanged.
 */
function pickVoice(lang: 'en' | 'hi'): Promise<SpeechSynthesisVoice | null> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;

    function findVoice(): SpeechSynthesisVoice | null {
      const all = synth.getVoices();
      if (!all.length) return null;

      if (lang === 'hi') {
        // 1. Exact hi-IN
        const hiIN = all.find((v) => v.lang.toLowerCase() === 'hi-in');
        if (hiIN) return hiIN;
        // 2. Google/Microsoft hi voice
        const hiGoogle = all.find((v) =>
          v.lang.toLowerCase().startsWith('hi') &&
          (v.name.toLowerCase().includes('google') || v.name.toLowerCase().includes('microsoft'))
        );
        if (hiGoogle) return hiGoogle;
        // 3. Any hi-* voice
        return all.find((v) => v.lang.toLowerCase().startsWith('hi')) ?? null;
      }

      // English — prefer standard en-US to avoid accent mismatch
      // 1. en-US
      const enUS = all.find((v) => v.lang.toLowerCase() === 'en-us');
      if (enUS) return enUS;
      // 2. en-GB
      const enGB = all.find((v) => v.lang.toLowerCase() === 'en-gb');
      if (enGB) return enGB;
      // 3. Any en-*
      return all.find((v) => v.lang.toLowerCase().startsWith('en')) ?? null;
    }

    // Return from cache if available
    if (_voiceCache[lang] !== undefined) {
      resolve(_voiceCache[lang]);
      return;
    }

    const initial = findVoice();
    if (initial) {
      _voiceCache[lang] = initial;
      resolve(initial);
      return;
    }

    // Not yet loaded — wait for voiceschanged
    function handler() {
      synth.removeEventListener('voiceschanged', handler);
      // Clear cache so we re-evaluate all languages
      delete _voiceCache.en;
      delete _voiceCache.hi;
      const v = findVoice();
      _voiceCache[lang] = v;
      resolve(v);
    }
    synth.addEventListener('voiceschanged', handler);
    // Timeout fallback — some browsers never fire voiceschanged
    setTimeout(() => {
      synth.removeEventListener('voiceschanged', handler);
      const v = findVoice();
      _voiceCache[lang] = v ?? null;
      resolve(v);
    }, 2000);
  });
}

// Clear voice cache when voiceschanged fires so subsequent picks re-evaluate.
if (typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    delete _voiceCache.en;
    delete _voiceCache.hi;
  });
}

export function useSpeechSynthesis(): UseSpeechSynthesisResult {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceMissing, setVoiceMissing] = useState(false);
  const lastRef = useRef<{ text: string; lang: 'en' | 'hi' } | null>(null);
  const location = useLocation();

  // Cancel on route change
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [location.pathname]);

  const cancel = useCallback(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, []);

  const speak = useCallback(async (text: string, lang: 'en' | 'hi', opts: SpeakOptions = {}) => {
    if (!window.speechSynthesis) return;

    // Respect prefers-reduced-motion — no audio, but text is still shown
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    lastRef.current = { text, lang };

    if (!opts.queue) {
      window.speechSynthesis.cancel();
    }

    const voice = await pickVoice(lang);

    if (lang === 'hi' && !voice) {
      setVoiceMissing(true);
    } else {
      setVoiceMissing(false);
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
    if (voice) utterance.voice = voice;
    utterance.rate = 0.9;
    utterance.pitch = 1.05;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }, []);

  const replay = useCallback(() => {
    if (lastRef.current) {
      speak(lastRef.current.text, lastRef.current.lang);
    }
  }, [speak]);

  return { speak, replay, cancel, isSpeaking, voiceMissing };
}
