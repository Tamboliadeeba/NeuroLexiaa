/**
 * CharacterCard.tsx
 *
 * Reusable card for character selection screens. Shows the 2D SVG character
 * inside a GlassCard with the character name, short description, hover
 * "celebrate" animation, and a glow-ring selected state.
 *
 * No 3D / WebGL dependency.
 */

import { useState } from 'react';
import { GlassCard } from '../common';
import CharacterAvatar from '../child/characters/CharacterAvatar';
import type { CharacterMood } from '../child/characters/CharacterAvatar';

export interface CharacterCardData {
  id: string;
  key: string;
  name: string;
  fallback_svg: string;
  description_en: string;
  description_hi: string;
}

interface CharacterCardProps {
  character: CharacterCardData;
  selected?: boolean;
  language?: 'en' | 'hi';
  onSelect?: (id: string) => void;
  size?: number;
}

export default function CharacterCard({
  character,
  selected = false,
  language = 'en',
  onSelect,
  size = 160,
}: CharacterCardProps) {
  const [hovering, setHovering] = useState(false);

  const mood: CharacterMood = hovering ? 'celebrate' : 'idle';
  const description = language === 'hi' ? character.description_hi : character.description_en;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(character.id)}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={() => setHovering(false)}
      aria-pressed={selected}
      aria-label={`${character.name}: ${description}`}
      style={{
        background: 'none',
        border: 'none',
        padding: 0,
        cursor: 'pointer',
        width: size + 32,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          position: 'relative',
          borderRadius: '1.25rem',
          padding: '0.5rem',
          background: selected
            ? 'rgba(123,97,255,0.18)'
            : hovering
            ? 'rgba(123,97,255,0.09)'
            : 'rgba(13,16,53,0.5)',
          border: `2px solid ${selected ? 'var(--color-accent)' : hovering ? 'rgba(123,97,255,0.5)' : 'rgba(123,97,255,0.18)'}`,
          boxShadow: selected
            ? '0 0 0 3px rgba(123,97,255,0.4), 0 0 24px rgba(123,97,255,0.25)'
            : 'none',
          transition: 'border-color 0.25s, background 0.25s, box-shadow 0.25s',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.5rem',
          width: '100%',
        }}
      >
        {/* 2D character illustration */}
        <CharacterAvatar
          characterKey={character.key}
          mood={mood}
          size={size}
        />

        {/* Name */}
        <span
          style={{
            color: selected ? 'var(--color-highlight)' : 'var(--color-text)',
            fontWeight: 700,
            fontSize: '1rem',
            letterSpacing: '0.04em',
            transition: 'color 0.2s',
          }}
        >
          {character.name}
        </span>

        {/* Description */}
        <span
          style={{
            color: 'var(--color-muted)',
            fontSize: '0.78rem',
            lineHeight: 1.5,
            textAlign: 'center',
            padding: '0 0.25rem',
          }}
          lang={language === 'hi' ? 'hi' : undefined}
        >
          {description}
        </span>

        {/* Selected checkmark ring */}
        {selected && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: 'var(--color-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 8px rgba(123,97,255,0.6)',
            }}
          >
            <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
              <path d="M2 6.5l3.5 3.5L11 3" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}
      </div>
    </button>
  );
}
