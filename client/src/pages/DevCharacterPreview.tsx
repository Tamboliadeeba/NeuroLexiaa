/**
 * DevCharacterPreview.tsx
 *
 * Development-only route: /dev/characters
 * Shows both characters (Astro + Nova) with buttons to trigger each mood state.
 * Not linked from normal UI. Unavailable when VITE_APP_ENV !== 'development'.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StarBackground, GlassCard } from '../components/common';
import { CharacterAvatar } from '../components/child/characters';
import type { CharacterMood } from '../components/child/characters';

const CHARS = [
  { key: 'astro', name: 'Astro' },
  { key: 'nova',  name: 'Nova'  },
] as const;

const MOODS: CharacterMood[] = ['idle', 'speaking', 'celebrate', 'oops'];

export default function DevCharacterPreview() {
  const [mood, setMood]     = useState<CharacterMood>('idle');
  const [size, setSize]     = useState(200);

  const isDevMode =
    import.meta.env.VITE_APP_ENV === 'development' || import.meta.env.DEV;

  if (!isDevMode) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontFamily: 'monospace', background: '#05071a' }}>
        <GlassCard style={{ maxWidth: 420, textAlign: 'center' }}>
          <p style={{ color: '#ff6b6b', fontWeight: 700, margin: '0 0 1rem' }}>
            /dev/characters is not available in this environment.
          </p>
          <Link to="/" style={{ color: '#7b61ff' }}>Return home</Link>
        </GlassCard>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', padding: '2rem', position: 'relative', zIndex: 0 }}>
      <StarBackground intensity="calm" />

      <div style={{ position: 'relative', zIndex: 2 }}>
        {/* Header */}
        <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h1 style={{ color: '#ffd700', fontSize: '1.6rem', fontWeight: 700, margin: 0, letterSpacing: '0.04em' }}>
            Character Preview
          </h1>
          <Link to="/" style={{ color: '#7b61ff', fontSize: '0.9rem', textDecoration: 'none' }}>
            Back to home
          </Link>
          <span style={{
            padding: '0.2rem 0.6rem',
            background: 'rgba(123,97,255,0.2)',
            border: '1px solid rgba(123,97,255,0.4)',
            borderRadius: '0.4rem',
            color: '#7b61ff',
            fontSize: '0.75rem',
            fontWeight: 700,
            letterSpacing: '0.06em',
          }}>
            DEV ONLY
          </span>
        </div>

        {/* Controls */}
        <GlassCard style={{ marginBottom: '2rem', padding: '1.25rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', alignItems: 'flex-start' }}>
            {/* Mood buttons */}
            <div>
              <p style={{ color: '#8b8fb3', fontSize: '0.8rem', fontWeight: 600, margin: '0 0 0.5rem', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Mood
              </p>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {MOODS.map((m) => (
                  <button
                    key={m}
                    onClick={() => setMood(m)}
                    style={{
                      padding: '0.35rem 0.75rem',
                      background: mood === m ? 'var(--color-accent)' : 'rgba(13,16,53,0.85)',
                      color: mood === m ? '#fff' : '#e8eaf6',
                      border: '1px solid rgba(123,97,255,0.4)',
                      borderRadius: '0.5rem',
                      fontWeight: 600,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      transition: 'background 0.2s',
                      minHeight: '36px',
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Size slider */}
            <div>
              <p style={{ color: '#8b8fb3', fontSize: '0.8rem', fontWeight: 600, margin: '0 0 0.5rem', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Size: {size}px
              </p>
              <input
                type="range" min="80" max="320" value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                style={{ accentColor: '#7b61ff' }}
              />
            </div>
          </div>
        </GlassCard>

        {/* Character grid */}
        <div style={{ display: 'flex', gap: '2rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          {CHARS.map(({ key, name }) => (
            <GlassCard
              key={key}
              style={{
                padding: '2rem',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1rem',
                minWidth: '260px',
              }}
            >
              <h2 style={{ color: '#ffd700', fontSize: '1.3rem', fontWeight: 700, margin: 0, letterSpacing: '0.04em' }}>
                {name}
              </h2>
              <p style={{ color: '#8b8fb3', fontSize: '0.75rem', margin: 0, letterSpacing: '0.06em' }}>
                key: <code style={{ color: '#7b61ff' }}>{key}</code>
              </p>

              <CharacterAvatar characterKey={key} mood={mood} size={size} />

              <div style={{ fontSize: '0.78rem', color: '#8b8fb3', textAlign: 'center' }}>
                mood: <strong style={{ color: '#e8eaf6' }}>{mood}</strong>
              </div>
            </GlassCard>
          ))}
        </div>

        {/* Note */}
        <GlassCard style={{ marginTop: '2rem', padding: '1rem' }}>
          <p style={{ color: '#8b8fb3', fontSize: '0.82rem', margin: 0, lineHeight: 1.7 }}>
            <strong style={{ color: '#e8eaf6' }}>2D SVG characters:</strong>{' '}
            Both Astro and Nova are original illustrated designs rendered entirely in SVG with
            Framer Motion animations — no WebGL, no external model files, no third-party IP.
            Optional GLB overrides are no longer supported; delete any{' '}
            <code style={{ color: '#7b61ff' }}>astro.glb</code> /{' '}
            <code style={{ color: '#7b61ff' }}>nova.glb</code> files from{' '}
            <code style={{ color: '#7b61ff' }}>client/public/models/</code>.
          </p>
        </GlassCard>
      </div>
    </div>
  );
}
