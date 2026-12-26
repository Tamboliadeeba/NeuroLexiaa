/**
 * ModeSelectLayout.tsx
 *
 * Shared "Pick a mode" screen used by both Math Mission and Echo Galaxy.
 *
 * Layout (ONE SCREEN, 100dvh):
 *   flex-column, space-evenly
 *   ├── Back button (top-left, absolutely positioned)
 *   ├── Guide character (fully visible, never cropped)
 *   ├── Title ("Pick a mode")
 *   └── TWO HORIZONTAL CARDS side-by-side (stack on ≤559px)
 *       Each card: ~320-420px wide, 300-380px tall desktop
 *
 * Cards:
 *   - Large rich SVG icon (~140px in glowing glass tile)
 *   - Colour swatch strip
 *   - Mode name at bottom (32px+)
 *   - Floating card glow + gentle bob animation
 *   - Hover/focus: stronger glow, slight lift
 *   - Whole card is the interaction target (48px+ minimum)
 *
 * Accessibility:
 *   - Keyboard order: left card first
 *   - Focus rings using :focus-visible
 *   - aria-labels from caller
 *   - 48px+ touch targets guaranteed
 *
 * Motion:
 *   - Icons float gently + glow pulses (≥600ms)
 *   - prefers-reduced-motion → static
 */

import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import type { MotionStyle } from 'framer-motion';
import CharacterAvatar from '../child/characters/CharacterAvatar';

// ── CSS injected once ────────────────────────────────────────────────────────

const STYLE_ID = 'nl-msl-styles';

const CSS = `
@keyframes nl-msl-bob {
  0%,100% { transform: translateY(0); }
  50%     { transform: translateY(-8px); }
}
@keyframes nl-msl-glow-pulse {
  0%,100% { filter: drop-shadow(0 0 8px var(--card-glow)); }
  50%     { filter: drop-shadow(0 0 22px var(--card-glow)); }
}
@keyframes nl-msl-icon-float {
  0%,100% { transform: translateY(0) scale(1); }
  50%     { transform: translateY(-6px) scale(1.03); }
}
.nl-msl-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 0;
  cursor: pointer;
  border: none;
  outline: none;
  touch-action: manipulation;
  overflow: hidden;
  transition: transform 0.22s cubic-bezier(.34,1.56,.64,1),
              box-shadow 0.22s ease,
              border-color 0.22s ease;
}
.nl-msl-card:focus-visible {
  outline: 3px solid var(--card-accent, #7b61ff);
  outline-offset: 3px;
}
.nl-msl-card:hover .nl-msl-icon,
.nl-msl-card:focus-visible .nl-msl-icon {
  animation-duration: 1.8s;
}
.nl-msl-icon {
  animation: nl-msl-icon-float 3s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .nl-msl-card, .nl-msl-icon {
    animation: none !important;
    transition: none !important;
  }
}
`;

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = CSS;
  document.head.appendChild(s);
}

// ── Icon components ───────────────────────────────────────────────────────────

/** Math Mission Numbers: spaceship + two number orbs + symbols */
function IconNumbers() {
  return (
    <svg width={140} height={130} viewBox="0 0 140 130" fill="none" aria-hidden="true" style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id="nl-ino-ship" cx="40%" cy="30%">
          <stop offset="0%" stopColor="var(--card-accent,#3b82d4)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--color-bg,#05071a)" />
        </radialGradient>
        <radialGradient id="nl-ino-orb7" cx="38%" cy="35%">
          <stop offset="0%" stopColor="#a0d8ff" />
          <stop offset="100%" stopColor="var(--card-accent,#3b82d4)" />
        </radialGradient>
        <radialGradient id="nl-ino-orb3" cx="38%" cy="35%">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="100%" stopColor="var(--card-accent-2,#7c5cd8)" />
        </radialGradient>
        <filter id="nl-ino-glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      {/* Engine glow trail */}
      <ellipse cx={28} cy={68} rx={14} ry={5} fill="var(--card-accent,#3b82d4)" opacity={0.25}
        style={{ filter: 'blur(4px)' }} />
      {/* Spaceship body */}
      <g filter="url(#nl-ino-glow)">
        <path d="M46 58 L28 65 L28 72 L46 78 L58 68 Z" fill="url(#nl-ino-ship)" />
        <path d="M46 58 L54 52 L62 60 L58 68 Z" fill="var(--card-accent,#3b82d4)" opacity={0.6} />
        <ellipse cx={48} cy={68} rx={4} ry={3} fill="rgba(255,255,255,0.4)" />
      </g>
      {/* "7" orb */}
      <g filter="url(#nl-ino-glow)">
        <circle cx={90} cy={42} r={26} fill="url(#nl-ino-orb7)" opacity={0.92} />
        <circle cx={90} cy={42} r={26} fill="none" stroke="var(--card-accent,#3b82d4)" strokeWidth={1.5} opacity={0.7} />
        <text x="90" y="50" textAnchor="middle" fontSize="26" fontWeight="900"
          fill="white" fontFamily="system-ui,sans-serif">7</text>
      </g>
      {/* "3" orb */}
      <g filter="url(#nl-ino-glow)">
        <circle cx={105} cy={92} r={20} fill="url(#nl-ino-orb3)" opacity={0.88} />
        <circle cx={105} cy={92} r={20} fill="none" stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.5} opacity={0.7} />
        <text x="105" y="100" textAnchor="middle" fontSize="20" fontWeight="900"
          fill="white" fontFamily="system-ui,sans-serif">3</text>
      </g>
      {/* Floating + symbol */}
      <text x="32" y="42" textAnchor="middle" fontSize="22" fontWeight="900"
        fill="var(--card-accent,#3b82d4)" opacity={0.75} fontFamily="system-ui,sans-serif">+</text>
      {/* Floating − symbol */}
      <text x="122" y="56" textAnchor="middle" fontSize="22" fontWeight="900"
        fill="var(--card-accent-2,#7c5cd8)" opacity={0.65} fontFamily="system-ui,sans-serif">−</text>
      {/* Stars */}
      <circle cx={66} cy={24} r={2.5} fill="white" opacity={0.7} />
      <circle cx={130} cy={72} r={2}   fill="white" opacity={0.5} />
      <circle cx={20}  cy={90} r={1.8} fill="white" opacity={0.5} />
    </svg>
  );
}

/** Math Mission Story: open book with glowing star + rocket */
function IconStory() {
  return (
    <svg width={140} height={130} viewBox="0 0 140 130" fill="none" aria-hidden="true" style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id="nl-ist-page" cx="50%" cy="50%">
          <stop offset="0%" stopColor="rgba(167,139,250,0.18)" />
          <stop offset="100%" stopColor="rgba(124,92,216,0.05)" />
        </radialGradient>
        <filter id="nl-ist-glow">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      {/* Book glow */}
      <ellipse cx={70} cy={88} rx={48} ry={12} fill="var(--card-accent-2,#7c5cd8)" opacity={0.15}
        style={{ filter: 'blur(8px)' }} />
      {/* Book pages */}
      <path d="M22 44 C22 44 30 40 70 42 C110 40 118 44 118 44 L118 96 C118 96 110 92 70 94 C30 92 22 96 22 96 Z"
        fill="url(#nl-ist-page)" stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.5} strokeLinejoin="round" />
      {/* Spine */}
      <line x1={70} y1={42} x2={70} y2={94} stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.5} opacity={0.6} />
      {/* Left page lines */}
      <line x1={32} y1={56} x2={64} y2={55} stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.2} opacity={0.5} strokeLinecap="round" />
      <line x1={32} y1={64} x2={64} y2={63} stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.2} opacity={0.5} strokeLinecap="round" />
      <line x1={32} y1={72} x2={64} y2={71} stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.2} opacity={0.4} strokeLinecap="round" />
      {/* Right page lines */}
      <line x1={76} y1={56} x2={108} y2={55} stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.2} opacity={0.5} strokeLinecap="round" />
      <line x1={76} y1={64} x2={108} y2={63} stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.2} opacity={0.5} strokeLinecap="round" />
      {/* Glowing star on right page */}
      <g filter="url(#nl-ist-glow)">
        <polygon points="92,44 95,53 104,53 97,59 100,68 92,62 84,68 87,59 80,53 89,53"
          fill="var(--color-highlight,#ffd700)" opacity={0.92} />
      </g>
      {/* Tiny rocket rising from book */}
      <g filter="url(#nl-ist-glow)" transform="translate(50,10) rotate(-10)">
        <path d="M6 24 C6 24 0 28 0 34 L12 34 C12 28 6 24 6 24 Z" fill="var(--card-accent-2,#7c5cd8)" opacity={0.8} />
        <ellipse cx={6} cy={24} rx={5} ry={10} fill="var(--card-accent-2,#7c5cd8)" />
        <path d="M1 34 L-3 38 L1 38 Z" fill="var(--card-accent-2,#7c5cd8)" opacity={0.6} />
        <path d="M11 34 L15 38 L11 38 Z" fill="var(--card-accent-2,#7c5cd8)" opacity={0.6} />
        <ellipse cx={6} cy={16} rx={2.5} ry={2} fill="rgba(255,255,255,0.4)" />
        {/* Flame */}
        <ellipse cx={6} cy={36} rx={3} ry={4} fill="var(--color-highlight,#ffd700)" opacity={0.7}
          style={{ filter: 'blur(2px)' }} />
      </g>
      {/* Decorative stars */}
      <circle cx={28} cy={30} r={2}   fill="white" opacity={0.6} />
      <circle cx={118} cy={38} r={1.8} fill="white" opacity={0.5} />
      <circle cx={112} cy={78} r={1.5} fill="white" opacity={0.4} />
    </svg>
  );
}

/** Echo Galaxy Speak: microphone + concentric rings + small planet */
function IconSpeak() {
  return (
    <svg width={140} height={130} viewBox="0 0 140 130" fill="none" aria-hidden="true" style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id="nl-isp-mic" cx="40%" cy="30%">
          <stop offset="0%" stopColor="#a0d8ff" />
          <stop offset="100%" stopColor="var(--card-accent,#00c2ff)" />
        </radialGradient>
        <filter id="nl-isp-glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      {/* Concentric sound rings */}
      {[38, 52, 66, 80].map((r, i) => (
        <circle key={i} cx={70} cy={62} r={r} fill="none"
          stroke="var(--card-accent,#00c2ff)" strokeWidth={1.2}
          opacity={0.12 - i * 0.025} />
      ))}
      {/* Mic body */}
      <g filter="url(#nl-isp-glow)">
        <rect x={54} y={22} width={32} height={54} rx={16}
          fill="url(#nl-isp-mic)" />
        <rect x={54} y={22} width={32} height={54} rx={16}
          fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth={1.5} />
        {/* Mic grille lines */}
        <line x1={62} y1={38} x2={78} y2={38} stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} strokeLinecap="round" />
        <line x1={62} y1={46} x2={78} y2={46} stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} strokeLinecap="round" />
        <line x1={62} y1={54} x2={78} y2={54} stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} strokeLinecap="round" />
        {/* Specular */}
        <ellipse cx={62} cy={32} rx={5} ry={3} fill="rgba(255,255,255,0.3)" transform="rotate(-20 62 32)" />
      </g>
      {/* Stand arc */}
      <path d="M40 76 C40 98 100 98 100 76" stroke="var(--card-accent,#00c2ff)"
        strokeWidth={2.5} strokeLinecap="round" fill="none" opacity={0.85} />
      {/* Stand base */}
      <line x1={70} y1={98} x2={70} y2={110} stroke="var(--card-accent,#00c2ff)" strokeWidth={2.5} strokeLinecap="round" />
      <line x1={56} y1={110} x2={84} y2={110} stroke="var(--card-accent,#00c2ff)" strokeWidth={2.5} strokeLinecap="round" />
      {/* Small planet */}
      <g filter="url(#nl-isp-glow)" transform="translate(104, 28)">
        <circle cx={0} cy={0} r={14} fill="var(--card-accent,#00c2ff)" opacity={0.7} />
        <circle cx={0} cy={0} r={14} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={1} />
        <ellipse cx={-4} cy={-5} rx={5} ry={2} fill="rgba(255,255,255,0.25)" transform="rotate(-25 -4 -5)" />
      </g>
      {/* Stars */}
      <circle cx={22} cy={24} r={2}   fill="white" opacity={0.6} />
      <circle cx={32} cy={108} r={1.8} fill="white" opacity={0.5} />
    </svg>
  );
}

/** Echo Galaxy Bubbles: three shiny bubbles with letters A B C + star */
function IconBubbles() {
  return (
    <svg width={140} height={130} viewBox="0 0 140 130" fill="none" aria-hidden="true" style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id="nl-ibu-b1" cx="32%" cy="28%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.35)" />
          <stop offset="60%" stopColor="rgba(167,139,250,0.18)" />
          <stop offset="100%" stopColor="rgba(124,92,216,0.06)" />
        </radialGradient>
        <radialGradient id="nl-ibu-b2" cx="32%" cy="28%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.30)" />
          <stop offset="60%" stopColor="rgba(0,194,255,0.15)" />
          <stop offset="100%" stopColor="rgba(0,150,200,0.05)" />
        </radialGradient>
        <radialGradient id="nl-ibu-b3" cx="32%" cy="28%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
          <stop offset="60%" stopColor="rgba(253,186,116,0.18)" />
          <stop offset="100%" stopColor="rgba(234,160,60,0.05)" />
        </radialGradient>
        <filter id="nl-ibu-glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      {/* Bubble 1 — large, centre-left */}
      <g filter="url(#nl-ibu-glow)">
        <circle cx={50} cy={70} r={36} fill="url(#nl-ibu-b1)" />
        <circle cx={50} cy={70} r={36} fill="none" stroke="var(--card-accent-2,#7c5cd8)" strokeWidth={1.8} opacity={0.7} />
        <ellipse cx={38} cy={56} rx={10} ry={5} fill="rgba(255,255,255,0.28)" transform="rotate(-25 38 56)" />
        <text x="50" y="77" textAnchor="middle" fontSize="26" fontWeight="900"
          fill="white" fontFamily="system-ui,sans-serif" opacity={0.85}>A</text>
      </g>
      {/* Bubble 2 — medium, top-right */}
      <g filter="url(#nl-ibu-glow)">
        <circle cx={104} cy={48} r={28} fill="url(#nl-ibu-b2)" />
        <circle cx={104} cy={48} r={28} fill="none" stroke="var(--card-accent,#00c2ff)" strokeWidth={1.5} opacity={0.7} />
        <ellipse cx={94} cy={38} rx={8} ry={4} fill="rgba(255,255,255,0.25)" transform="rotate(-25 94 38)" />
        <text x="104" y="55" textAnchor="middle" fontSize="20" fontWeight="900"
          fill="white" fontFamily="system-ui,sans-serif" opacity={0.85}>B</text>
      </g>
      {/* Bubble 3 — small, bottom-right */}
      <g filter="url(#nl-ibu-glow)">
        <circle cx={112} cy={100} r={20} fill="url(#nl-ibu-b3)" />
        <circle cx={112} cy={100} r={20} fill="none" stroke="rgba(253,186,116,0.6)" strokeWidth={1.5} opacity={0.7} />
        <ellipse cx={104} cy={92} rx={6} ry={3} fill="rgba(255,255,255,0.22)" transform="rotate(-25 104 92)" />
        <text x="112" y="107" textAnchor="middle" fontSize="16" fontWeight="900"
          fill="white" fontFamily="system-ui,sans-serif" opacity={0.85}>C</text>
      </g>
      {/* Floating star */}
      <g filter="url(#nl-ibu-glow)">
        <polygon points="30,22 32.6,29.5 40.2,29.5 34.3,34 36.5,41.5 30,37 23.5,41.5 25.7,34 19.8,29.5 27.4,29.5"
          fill="var(--color-highlight,#ffd700)" opacity={0.9} />
      </g>
      {/* Stars */}
      <circle cx={18} cy={90} r={2}   fill="white" opacity={0.5} />
      <circle cx={128} cy={18} r={1.8} fill="white" opacity={0.5} />
    </svg>
  );
}

// ── Card component ────────────────────────────────────────────────────────────

interface CardDef {
  label: string;
  ariaLabel: string;
  icon: React.ReactNode;
  accent: string;      // CSS colour value for border + glow
  accent2?: string;    // secondary accent
  onClick: () => void;
}

function ModeCard({ card, reduced, lang }: { card: CardDef; reduced: boolean; lang?: string }) {
  return (
    <motion.button
      type="button"
      className="nl-msl-card"
      onClick={card.onClick}
      aria-label={card.ariaLabel}
      lang={lang}
      whileHover={reduced ? {} : { y: -6, boxShadow: `0 0 40px ${card.accent}66` }}
      whileTap={reduced  ? {} : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 340, damping: 24 }}
      style={{
        /* Size: large on desktop, fill on mobile */
        flex: '1 1 clamp(260px, 34vw, 420px)',
        maxWidth: 'clamp(280px, 38vw, 440px)',
        minHeight: 'clamp(240px, 36vh, 370px)',
        /* Glass surface */
        background: `linear-gradient(145deg, ${card.accent}18 0%, ${card.accent}08 100%)`,
        border: `2px solid ${card.accent}55`,
        borderRadius: 24,
        boxShadow: `0 0 18px ${card.accent}28, inset 0 1px 0 rgba(255,255,255,0.08)`,
        /* Layout */
        padding: 'clamp(20px, 3vw, 32px)',
        color: '#fff',
        '--card-accent':   card.accent,
        '--card-accent-2': card.accent2 ?? card.accent,
        '--card-glow':     `${card.accent}80`,
      } as MotionStyle}
    >
      {/* ── Faint star particles inside card ── */}
      <svg style={{ position:'absolute', inset:0, width:'100%', height:'100%', pointerEvents:'none', opacity:0.06 }}
        aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        <defs>
          <pattern id={`np-${card.label}`} width="40" height="40" patternUnits="userSpaceOnUse">
            <circle cx={20} cy={20} r={1} fill="white" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#np-${card.label})`} />
      </svg>

      {/* ── Decorative corner orb ── */}
      <div aria-hidden="true" style={{
        position: 'absolute', top: -20, right: -20,
        width: 80, height: 80, borderRadius: '50%',
        background: `radial-gradient(circle, ${card.accent}30 0%, transparent 70%)`,
        filter: 'blur(12px)',
      }} />

      {/* ── Icon area ── */}
      <div
        className="nl-msl-icon"
        style={{
          flex: '1 1 auto',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          animationDelay: '0s',
        }}
      >
        {card.icon}
      </div>

      {/* ── Colour swatch strip ── */}
      <div aria-hidden="true" style={{
        width: '60%', height: 4, borderRadius: 2,
        background: `linear-gradient(90deg, ${card.accent}, ${card.accent2 ?? card.accent})`,
        opacity: 0.6,
        marginBottom: 10,
      }} />

      {/* ── Name label ── */}
      <div style={{
        padding: '8px 12px',
        background: 'rgba(0,0,0,0.35)',
        borderRadius: 12,
        backdropFilter: 'blur(6px)',
        width: '100%',
        textAlign: 'center',
      }}>
        <span style={{
          fontSize: 'clamp(1.6rem, 2.8vw, 2.1rem)',
          fontWeight: 800,
          letterSpacing: '0.04em',
          color: '#fff',
          lineHeight: 1.15,
          /* Ensure 7:1 contrast — text on dark glass is always white */
        }}>
          {card.label}
        </span>
      </div>
    </motion.button>
  );
}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface ModeSelectCard {
  key: string;
  label: string;
  ariaLabel: string;
  accent: string;
  accent2?: string;
  onClick: () => void;
}

export interface ModeSelectLayoutProps {
  /** Guide character model key */
  characterKey: string;
  /** "Pick a mode" title line */
  title: string;
  /** Language code for lang attr */
  lang: 'en' | 'hi';
  /** Two cards, in left-to-right order */
  cards: [ModeSelectCard, ModeSelectCard];
  /** Which icon set — 'numbers' or 'sounds' */
  variant: 'numbers' | 'sounds';
  /** prefers-reduced-motion */
  reduced: boolean;
  /** Called when back is pressed */
  onBack: () => void;
  /** aria-label for the back button */
  backLabel: string;
}

// ── Icon resolver ─────────────────────────────────────────────────────────────

type IconKey = 'numbers' | 'story' | 'speak' | 'bubbles';

const ICONS: Record<string, React.ReactNode> = {
  numbers: <IconNumbers />,
  story:   <IconStory />,
  speak:   <IconSpeak />,
  bubbles: <IconBubbles />,
};

export function getIcon(key: IconKey): React.ReactNode {
  return ICONS[key] ?? null;
}

// ── Main layout ───────────────────────────────────────────────────────────────

export default function ModeSelectLayout({
  characterKey, title, lang, cards, reduced, onBack, backLabel,
}: ModeSelectLayoutProps) {
  injectStyles();
  const isHi = lang === 'hi';

  // Style injected inline so @media can control the stack breakpoint
  const RESPONSIVE_ID = 'nl-msl-responsive';
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById(RESPONSIVE_ID)) return;
    const s = document.createElement('style');
    s.id = RESPONSIVE_ID;
    s.textContent = `
      .nl-msl-row {
        display: flex;
        flex-direction: row;
        justify-content: center;
        align-items: stretch;
        gap: clamp(20px, 3vw, 48px);
        width: 100%;
        max-width: 960px;
      }
      @media (max-width: 559px) {
        .nl-msl-row {
          flex-direction: column;
          align-items: center;
          gap: 16px;
        }
        .nl-msl-card {
          max-width: min(95vw, 360px) !important;
          min-height: clamp(180px, 42vw, 260px) !important;
        }
      }
      /* Desktop-only numeral items */
      @media (max-width: 560px) {
        .nl-mpbg-desktop { display: none !important; }
      }
    `;
    document.head.appendChild(s);
  }, []);

  const cardDefs: [CardDef, CardDef] = [
    {
      label:     cards[0].label,
      ariaLabel: cards[0].ariaLabel,
      icon:      ICONS[cards[0].key] ?? null,
      accent:    cards[0].accent,
      accent2:   cards[0].accent2,
      onClick:   cards[0].onClick,
    },
    {
      label:     cards[1].label,
      ariaLabel: cards[1].ariaLabel,
      icon:      ICONS[cards[1].key] ?? null,
      accent:    cards[1].accent,
      accent2:   cards[1].accent2,
      onClick:   cards[1].onClick,
    },
  ];

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 10,
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-evenly',
        padding: 'clamp(60px, 8vh, 80px) clamp(12px, 3vw, 32px) clamp(20px, 4vh, 40px)',
        boxSizing: 'border-box',
        gap: 'clamp(12px, 2.5vh, 24px)',
      }}
    >
      {/* ── Back button ── */}
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        style={{
          position: 'absolute',
          top: 'clamp(10px, 2vh, 20px)',
          left: 'clamp(10px, 2vw, 20px)',
          background: 'rgba(255,255,255,0.06)',
          border: '1.5px solid rgba(255,255,255,0.15)',
          borderRadius: 12,
          color: 'rgba(255,255,255,0.7)',
          cursor: 'pointer',
          minWidth: 56, minHeight: 56,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backdropFilter: 'blur(6px)',
          transition: 'background 0.18s',
        }}
      >
        <svg viewBox="0 0 24 24" width={28} height={28} fill="none"
          stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      {/* ── Guide character ── */}
      <div style={{ flexShrink: 0 }}>
        <CharacterAvatar
          characterKey={characterKey}
          mood="wave"
          size={Math.min(160, window.innerHeight * 0.2)}
        />
      </div>

      {/* ── Title ── */}
      <h1
        lang={isHi ? 'hi' : undefined}
        style={{
          fontSize: 'clamp(1.5rem, 3.5vw, 2.4rem)',
          fontWeight: 800,
          color: '#fff',
          letterSpacing: '0.04em',
          margin: 0,
          textAlign: 'center',
          textShadow: '0 2px 12px rgba(0,0,0,0.5)',
          flexShrink: 0,
        }}
      >
        {title}
      </h1>

      {/* ── Two cards ── */}
      <div className="nl-msl-row" style={{ flexShrink: 0 }}>
        {cardDefs.map((card) => (
          <ModeCard key={card.label} card={card} reduced={reduced} lang={isHi ? 'hi' : undefined} />
        ))}
      </div>
    </div>
  );
}
