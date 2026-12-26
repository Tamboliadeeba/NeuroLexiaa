/**
 * CharacterAvatar.tsx
 *
 * Unified entry point: given a character key and a mood, renders the
 * correct 2D SVG character component.
 *
 * Usage:
 *   <CharacterAvatar characterKey="astro" mood="speaking" size={180} />
 *   <CharacterAvatar characterKey="nova"  mood="celebrate" size={120} />
 *
 * Falls back to an initials circle if the key is unknown.
 */

import AstroSvg from './AstroSvg';
import NovaSvg  from './NovaSvg';
import type { CharacterMood } from './AstroSvg';

export type { CharacterMood };

interface CharacterAvatarProps {
  characterKey: string | null;
  mood?: CharacterMood;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

/** Circle fallback (initials) when no character is selected */
function InitialsCircle({ size, label }: { size: number; label: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      style={{ borderRadius: '50%', background: 'rgba(123,97,255,0.18)' }}
    >
      <circle cx="50" cy="50" r="50" fill="rgba(123,97,255,0.25)" />
      <text
        x="50"
        y="58"
        textAnchor="middle"
        fill="#e8eaf6"
        fontSize="36"
        fontWeight="700"
        fontFamily="-apple-system, sans-serif"
      >
        {label.charAt(0).toUpperCase()}
      </text>
    </svg>
  );
}

export default function CharacterAvatar({
  characterKey,
  mood = 'idle',
  size = 180,
  className,
  style,
}: CharacterAvatarProps) {
  const key = characterKey ?? '';

  if (key === 'astro') {
    return <AstroSvg mood={mood} size={size} className={className} style={style} />;
  }
  if (key === 'nova') {
    return <NovaSvg mood={mood} size={size} className={className} style={style} />;
  }

  // Unknown key — show initials placeholder
  return <InitialsCircle size={size} label={key || '?'} />;
}
