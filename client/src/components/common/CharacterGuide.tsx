/**
 * CharacterGuide.tsx
 *
 * Renders the child's chosen guide character (2D SVG) with a speech bubble.
 *
 * - mood="wave" on first render / re-trigger; then settles to idle or speaking.
 * - Speech bubble shows a short line (≤ ~6 words) — the full message is spoken.
 * - Clicking/tapping the character re-triggers the wave.
 * - Replay button re-speaks the last utterance.
 */

import { useEffect, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { SpeakerIcon } from '../../components/common/icons';
import CharacterAvatar from '../child/characters/CharacterAvatar';
import type { CharacterMood } from '../child/characters/AstroSvg';

export interface CharacterGuideProps {
  /** model_key from the characters table — "astro" or "nova" */
  characterKey: string | null;
  /** Kept for API compatibility; no longer used */
  fallbackSvg?: string | null;
  /** Full message spoken aloud. A short ≤6-word version is shown in the bubble. */
  message: string;
  /** Short bubble text (≤ 6 words). Defaults to first 6 words of message. */
  bubbleText?: string;
  /** Language for TTS */
  lang: 'en' | 'hi';
  /** If true, speaks message on mount and whenever message changes */
  autoSpeak?: boolean;
  /** Size of the character illustration in px */
  size?: number;
  /** Called when the wave finishes so parent can reset to idle if needed */
  onWaveDone?: () => void;
}

const DEFAULT_KEY = 'astro';

/** Truncate to ≤6 words for the bubble display */
function toShortLine(text: string): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= 6) return text;
  return words.slice(0, 6).join(' ') + '…';
}

// Wave duration: 0.55 raise + 3 × (0.7 + 0.7) swing + 0.6 lower ≈ 5.35 s
const WAVE_DURATION_MS = 5500;

export default function CharacterGuide({
  characterKey,
  message,
  bubbleText,
  lang,
  autoSpeak = false,
  size = 180,
}: CharacterGuideProps) {
  const { t } = useTranslation('child');
  const { speak, replay, isSpeaking, voiceMissing } = useSpeechSynthesis();
  const key = characterKey ?? DEFAULT_KEY;

  // mood state: wave → speaking/idle
  const [mood, setMood] = useState<CharacterMood>('wave');

  // On mount: wave, then settle based on speech
  useEffect(() => {
    setMood('wave');
    const timer = window.setTimeout(() => {
      setMood(isSpeaking ? 'speaking' : 'idle');
    }, WAVE_DURATION_MS);
    return () => window.clearTimeout(timer);
  // run on mount only
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update mood based on speaking state (after initial wave)
  useEffect(() => {
    setMood((prev) => {
      if (prev === 'wave') return prev; // let wave finish
      return isSpeaking ? 'speaking' : 'idle';
    });
  }, [isSpeaking]);

  // Speak when message/lang changes (autoSpeak)
  useEffect(() => {
    if (autoSpeak && message) {
      speak(message, lang);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message, lang, autoSpeak]);

  // Re-trigger wave when language changes mid-session
  const [prevLang, setPrevLang] = useState(lang);
  useEffect(() => {
    if (lang !== prevLang) {
      setPrevLang(lang);
      setMood('wave');
      const timer = window.setTimeout(() => setMood('idle'), WAVE_DURATION_MS);
      return () => window.clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const handleReplay = useCallback(() => replay(), [replay]);

  // Tapping the character re-waves
  function handleCharacterClick() {
    setMood('wave');
    window.setTimeout(() => setMood('idle'), WAVE_DURATION_MS);
    if (message) speak(message, lang);
  }

  const displayText = bubbleText ?? toShortLine(message);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.5rem',
      }}
    >
      {/* Character — clickable to re-wave; soft glow ring in theme accent colour */}
      <button
        type="button"
        onClick={handleCharacterClick}
        aria-label={t('replay')}
        style={{
          background: 'none',
          border: 'none',
          padding: 0,
          cursor: 'pointer',
          lineHeight: 0,
          borderRadius: '50%',
          /* Theme accent glow ring — uses CSS custom property set per theme */
          boxShadow: '0 0 0 4px transparent, 0 0 18px var(--glow, rgba(123,97,255,0.3))',
          transition: 'box-shadow 0.4s ease',
        }}
      >
        <CharacterAvatar characterKey={key} mood={mood} size={size} />
      </button>

      {/* Speech bubble — short line only */}
      {displayText && (
        <div
          style={{
            position: 'relative',
            background: 'rgba(13, 16, 53, 0.82)',
            border: '1.5px solid rgba(123, 97, 255, 0.4)',
            borderRadius: '1.1rem',
            padding: '0.6rem 1rem',
            maxWidth: '260px',
            backdropFilter: 'blur(8px)',
          }}
        >
          {/* Bubble tail pointing up */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '-9px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '7px solid transparent',
              borderRight: '7px solid transparent',
              borderBottom: '9px solid rgba(123, 97, 255, 0.4)',
            }}
          />

          <p
            style={{
              color: 'var(--color-text)',
              fontSize: 'clamp(1.125rem, 3vw, 1.2rem)',
              lineHeight: 1.8,
              margin: 0,
              letterSpacing: '0.06em',
              wordSpacing: '0.1em',
              textAlign: 'center',
              fontWeight: 600,
            }}
            lang={lang === 'hi' ? 'hi' : undefined}
          >
            {displayText}
          </p>

          {/* Replay button — icon only with tooltip */}
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.5rem' }}>
            <button
              type="button"
              onClick={handleReplay}
              aria-label={t('replay')}
              title={t('replay')}
              disabled={isSpeaking}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: '48px',
                minHeight: '48px',
                width: '48px',
                height: '48px',
                background: isSpeaking ? 'rgba(123,97,255,0.1)' : 'rgba(123,97,255,0.2)',
                border: '1px solid rgba(123,97,255,0.45)',
                borderRadius: '50%',
                color: 'var(--color-text)',
                cursor: isSpeaking ? 'default' : 'pointer',
                opacity: isSpeaking ? 0.55 : 1,
                transition: 'opacity 0.2s, background 0.2s',
              }}
            >
              <SpeakerIcon width={18} height={18} />
            </button>
          </div>
        </div>
      )}

      {/* Hindi voice missing — icon + tooltip only */}
      {voiceMissing && (
        <div
          title={t('voice_missing_notice')}
          aria-label={t('voice_missing_notice')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            padding: '0.3rem 0.6rem',
            background: 'rgba(255,215,0,0.08)',
            border: '1px solid rgba(255,215,0,0.3)',
            borderRadius: '0.5rem',
          }}
        >
          <SpeakerIcon width={14} height={14} style={{ color: 'var(--color-highlight)' }} />
          <span style={{ fontSize: '0.75rem', color: 'var(--color-highlight)' }}>HI</span>
        </div>
      )}
    </div>
  );
}
