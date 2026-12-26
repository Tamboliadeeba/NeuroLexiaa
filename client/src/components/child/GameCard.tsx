/**
 * GameCard.tsx — Phase 3 Amendment: rich illustrated game cards.
 *
 * Each card has its own space-themed colour identity, a large layered SVG
 * illustration scene, subtle star particles, a soft glow, and gentle floating
 * animation (paused when prefers-reduced-motion or tab is hidden).
 *
 * Props:
 *   variant  — 'trip' | 'echo' | 'astro' | 'orbit' | 'math'
 *   wide     — true for Math Mission (full-width horizontal bar)
 *   nameKey  — i18n key for the game name
 *   descKey  — i18n key for the spoken description
 *   route    — navigation path (unused here; parent passes onClick)
 *   onActivate — called with (name, desc) on focus / hover / tap-hold
 *   onClick  — navigate to the game
 */

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type GameCardVariant = 'trip' | 'echo' | 'astro' | 'orbit' | 'math';

export interface GameCardProps {
  variant: GameCardVariant;
  nameKey: string;
  descKey: string;
  route: string;
  wide?: boolean;
  level?: number;
  onActivate: (name: string, desc: string) => void;
  onClick: () => void;
}

// ─── Per-variant design tokens ────────────────────────────────────────────────

const VARIANTS: Record<GameCardVariant, {
  bg: string;           // card gradient
  border: string;       // border colour
  glow: string;         // box-shadow glow
  glowHover: string;    // stronger glow on hover/focus
  nameColor: string;    // game name text colour (≥7:1 on nameBg)
  nameBg: string;       // dark glass strip behind name
  accentColor: string;  // small icon / star tint
}> = {
  trip: {
    bg:         'linear-gradient(145deg, #071a3e 0%, #0d2a5e 50%, #071830 100%)',
    border:     'rgba(0,194,255,0.45)',
    glow:       '0 0 18px rgba(0,194,255,0.18), inset 0 1px 0 rgba(0,194,255,0.12)',
    glowHover:  '0 0 36px rgba(0,194,255,0.45), 0 8px 32px rgba(0,194,255,0.22), inset 0 1px 0 rgba(0,194,255,0.2)',
    nameColor:  '#b8e0ff',
    nameBg:     'rgba(5,14,42,0.78)',
    accentColor:'#00c2ff',
  },
  echo: {
    bg:         'linear-gradient(145deg, #130a3a 0%, #1e0f58 50%, #0e0730 100%)',
    border:     'rgba(123,97,255,0.55)',
    glow:       '0 0 18px rgba(123,97,255,0.22), inset 0 1px 0 rgba(123,97,255,0.14)',
    glowHover:  '0 0 36px rgba(123,97,255,0.55), 0 8px 32px rgba(123,97,255,0.28), inset 0 1px 0 rgba(123,97,255,0.22)',
    nameColor:  '#c8b8ff',
    nameBg:     'rgba(10,5,30,0.78)',
    accentColor:'#7b61ff',
  },
  astro: {
    bg:         'linear-gradient(145deg, #1e1100 0%, #2e1900 50%, #170f00 100%)',
    border:     'rgba(255,196,0,0.45)',
    glow:       '0 0 18px rgba(255,196,0,0.18), inset 0 1px 0 rgba(255,196,0,0.10)',
    glowHover:  '0 0 36px rgba(255,196,0,0.45), 0 8px 32px rgba(255,196,0,0.22), inset 0 1px 0 rgba(255,196,0,0.18)',
    nameColor:  '#ffe066',
    nameBg:     'rgba(20,11,0,0.80)',
    accentColor:'#ffc400',
  },
  orbit: {
    bg:         'linear-gradient(145deg, #1a0030 0%, #2a0048 50%, #12001e 100%)',
    border:     'rgba(240,80,200,0.45)',
    glow:       '0 0 18px rgba(240,80,200,0.18), inset 0 1px 0 rgba(240,80,200,0.12)',
    glowHover:  '0 0 36px rgba(240,80,200,0.50), 0 8px 32px rgba(240,80,200,0.25), inset 0 1px 0 rgba(240,80,200,0.2)',
    nameColor:  '#f0a0e8',
    nameBg:     'rgba(14,0,26,0.80)',
    accentColor:'#f050c8',
  },
  math: {
    bg:         'linear-gradient(145deg, #001a12 0%, #002a1e 50%, #001410 100%)',
    border:     'rgba(0,230,130,0.45)',
    glow:       '0 0 18px rgba(0,230,130,0.18), inset 0 1px 0 rgba(0,230,130,0.10)',
    glowHover:  '0 0 36px rgba(0,230,130,0.48), 0 8px 32px rgba(0,230,130,0.24), inset 0 1px 0 rgba(0,230,130,0.18)',
    nameColor:  '#7bf1a8',
    nameBg:     'rgba(0,14,8,0.80)',
    accentColor:'#00e682',
  },
};

// ─── SVG illustration scenes ──────────────────────────────────────────────────

/** Trip to Space — maze path with glowing trail and tiny ship */
function SceneTrip({ wide }: { wide?: boolean }) {
  const w = wide ? 340 : 200;
  const h = wide ? 130 : 160;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {/* Star particles */}
      <circle cx="12"  cy="10"  r="1"   fill="#b8e0ff" opacity="0.6" />
      <circle cx="170" cy="18"  r="0.8" fill="#ffe066" opacity="0.5" />
      <circle cx="40"  cy="130" r="1"   fill="#b8e0ff" opacity="0.4" />
      <circle cx="130" cy="8"   r="1.2" fill="#00c2ff" opacity="0.5" />
      <circle cx={w-20} cy="30" r="0.9" fill="#ffe066" opacity="0.45" />
      <circle cx={w-40} cy={h-15} r="1" fill="#b8e0ff" opacity="0.35" />
      {/* Glow behind scene */}
      <ellipse cx={w*0.5} cy={h*0.55} rx={w*0.35} ry={h*0.28}
        fill="rgba(0,194,255,0.07)" />
      {/* Maze walls */}
      <rect x={wide?18:14} y={wide?28:34} width={wide?70:56} height={wide?6:5} rx="3" fill="none" stroke="rgba(0,194,255,0.35)" strokeWidth="1.5"/>
      <rect x={wide?18:14} y={wide?52:58} width={wide?70:56} height={wide?6:5} rx="3" fill="none" stroke="rgba(0,194,255,0.35)" strokeWidth="1.5"/>
      <rect x={wide?18:14} y={wide?76:82} width={wide?70:56} height={wide?6:5} rx="3" fill="none" stroke="rgba(0,194,255,0.35)" strokeWidth="1.5"/>
      <rect x={wide?88:70} y={wide?28:34} width={wide?6:5}   height={wide?54:53} rx="3" fill="none" stroke="rgba(0,194,255,0.35)" strokeWidth="1.5"/>
      {/* Glowing trail */}
      <path d={wide
        ? `M28 55 L58 55 L58 31 L88 31`
        : `M24 61 L46 61 L46 37 L70 37`}
        fill="none" stroke="rgba(0,194,255,0.8)" strokeWidth="2.5" strokeLinecap="round"
        strokeDasharray="4 3"
        style={{ filter: 'drop-shadow(0 0 4px #00c2ff)' }} />
      {/* Ship at end of trail */}
      <g transform={wide ? 'translate(100,22)' : 'translate(74,28)'}
        style={{ filter: 'drop-shadow(0 0 6px #00c2ff)' }}>
        <ellipse cx="0" cy="0" rx="6" ry="11" fill="#3b82d4"/>
        <polygon points="0,-14 -6,0 6,0" fill="#60a5fa"/>
        <circle cx="0" cy="-2" r="3" fill="#0d1035" stroke="#b8e0ff" strokeWidth="1"/>
        <ellipse cx="0" cy="10" rx="3" ry="5" fill="#ff9a3c" opacity="0.9"/>
        <ellipse cx="0" cy="12" rx="2" ry="3" fill="#ffe066" opacity="0.8"/>
      </g>
      {/* Floating letters A B C */}
      <text x={wide?160:110} y={wide?50:60} fontSize={wide?26:22} fontWeight="bold"
        fill="#ffe066" opacity="0.85" textAnchor="middle"
        style={{ filter: 'drop-shadow(0 0 6px #ffe06688)', fontFamily: 'sans-serif' }}>A</text>
      <text x={wide?200:140} y={wide?90:100} fontSize={wide?20:16} fontWeight="bold"
        fill="#7bf1a8" opacity="0.75" textAnchor="middle"
        style={{ filter: 'drop-shadow(0 0 4px #7bf1a888)', fontFamily: 'sans-serif' }}>B</text>
      <text x={wide?240:165} y={wide?45:45} fontSize={wide?16:13} fontWeight="bold"
        fill="#b8e0ff" opacity="0.65" textAnchor="middle"
        style={{ fontFamily: 'sans-serif' }}>C</text>
      {wide && <>
        <text x="285" y="80" fontSize="20" fontWeight="bold"
          fill="#7bf1a8" opacity="0.7" textAnchor="middle"
          style={{ fontFamily: 'sans-serif' }}>D</text>
        <text x="320" y="50" fontSize="14" fontWeight="bold"
          fill="#ffe066" opacity="0.55" textAnchor="middle"
          style={{ fontFamily: 'sans-serif' }}>E</text>
      </>}
      {/* Decorative planet corner */}
      <circle cx={wide?w-18:w-16} cy={wide?h-18:h-18} r={wide?16:14}
        fill="#071830" stroke="rgba(0,194,255,0.3)" strokeWidth="1.5"/>
      <circle cx={wide?w-22:w-20} cy={wide?h-22:h-22} r={wide?6:5}
        fill="rgba(0,194,255,0.18)"/>
    </svg>
  );
}

/** Echo Galaxy — concentric sound waves around a glowing planet/bubble */
function SceneEcho({ wide }: { wide?: boolean }) {
  const w = wide ? 340 : 200;
  const h = wide ? 130 : 160;
  const cx = wide ? w * 0.38 : w * 0.5;
  const cy = wide ? h * 0.5 : h * 0.48;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {/* Star particles */}
      <circle cx="15"  cy="12"  r="1"   fill="#c8b8ff" opacity="0.6" />
      <circle cx={w-20} cy="20" r="0.8" fill="#ffe066" opacity="0.5" />
      <circle cx="30"  cy={h-20} r="1"  fill="#a58fff" opacity="0.4" />
      <circle cx={w-30} cy={h-15} r="0.9" fill="#c8b8ff" opacity="0.4" />
      {/* Outer glow */}
      <circle cx={cx} cy={cy} r={wide?62:58} fill="rgba(123,97,255,0.05)"/>
      {/* Concentric rings */}
      {[wide?50:46, wide?38:35, wide?26:24, wide?16:15].map((r, i) => (
        <circle key={i} cx={cx} cy={cy} r={r}
          fill="none" stroke={`rgba(123,97,255,${0.15 + i*0.1})`} strokeWidth="1.2"/>
      ))}
      {/* Planet/bubble core */}
      <circle cx={cx} cy={cy} r={wide?11:10}
        fill="#1a1060" stroke="rgba(123,97,255,0.9)" strokeWidth="1.5"
        style={{ filter: 'drop-shadow(0 0 8px #7b61ff)' }}/>
      <circle cx={cx} cy={cy} r={wide?5:4.5} fill="#7b61ff" opacity="0.95"/>
      <circle cx={cx-3} cy={cy-3} r={wide?2:1.8} fill="rgba(255,255,255,0.35)"/>
      {/* Sound wave arcs — right */}
      {[[wide?14:13, 0.7],[wide?22:20, 0.5],[wide?32:30, 0.35]].map(([r, op], i) => (
        <path key={i}
          d={`M ${cx+r} ${cy - r*0.7} A ${r} ${r} 0 0 1 ${cx+r} ${cy + r*0.7}`}
          fill="none" stroke={`rgba(123,97,255,${op})`}
          strokeWidth={wide ? 2-i*0.4 : 1.8-i*0.35} strokeLinecap="round"/>
      ))}
      {/* Sound wave arcs — left */}
      {[[wide?14:13, 0.7],[wide?22:20, 0.5],[wide?32:30, 0.35]].map(([r, op], i) => (
        <path key={i}
          d={`M ${cx-r} ${cy - r*0.7} A ${r} ${r} 0 0 0 ${cx-r} ${cy + r*0.7}`}
          fill="none" stroke={`rgba(160,140,255,${op})`}
          strokeWidth={wide ? 2-i*0.4 : 1.8-i*0.35} strokeLinecap="round"/>
      ))}
      {/* Decorative dots on ring */}
      <circle cx={cx}          cy={cy-(wide?50:46)} r="2.5" fill="#ffe066" opacity="0.8"/>
      <circle cx={cx+(wide?50:46)} cy={cy}          r="2.5" fill="#b8e0ff" opacity="0.7"/>
      <circle cx={cx}          cy={cy+(wide?50:46)} r="2.5" fill="#7bf1a8" opacity="0.7"/>
      <circle cx={cx-(wide?50:46)} cy={cy}          r="2.5" fill="#a58fff" opacity="0.7"/>
      {wide && <>
        {/* Extra right-side content for wide layout */}
        <text x={w*0.72} y={h*0.38} fontSize="18" fontWeight="bold"
          fill="#c8b8ff" opacity="0.55" textAnchor="middle"
          style={{ fontFamily: 'sans-serif' }}>♪</text>
        <text x={w*0.82} y={h*0.68} fontSize="14" fontWeight="bold"
          fill="#a58fff" opacity="0.45" textAnchor="middle"
          style={{ fontFamily: 'sans-serif' }}>♩</text>
        <circle cx={w*0.88} cy={h*0.3} r="8"
          fill="#1a1060" stroke="rgba(123,97,255,0.4)" strokeWidth="1"/>
        <circle cx={w*0.88} cy={h*0.3} r="3.5" fill="#7b61ff" opacity="0.6"/>
      </>}
    </svg>
  );
}

/** Astrotales — open glowing book with stars rising from pages */
function SceneAstro({ wide }: { wide?: boolean }) {
  const w = wide ? 340 : 200;
  const h = wide ? 130 : 160;
  const bx = wide ? w*0.28 : w*0.5;
  const by = wide ? h*0.56 : h*0.58;
  const bw = wide ? 110 : 100;
  const bh = wide ? 60  : 70;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {/* Star particles */}
      <circle cx="14"  cy="14"  r="1.2" fill="#ffe066" opacity="0.7" />
      <circle cx="50"  cy="8"   r="0.9" fill="#7bf1a8" opacity="0.5" />
      <circle cx={w-20} cy="20" r="1"   fill="#a58fff" opacity="0.5" />
      <circle cx={w-15} cy={h-20} r="0.8" fill="#ffe066" opacity="0.4" />
      {/* Glow under book */}
      <ellipse cx={bx} cy={by+4} rx={bw*0.55} ry={bh*0.22}
        fill="rgba(255,196,0,0.09)"/>
      {/* Book spine */}
      <rect x={bx-2} y={by-bh/2} width="4" height={bh} rx="2" fill="#8a5800"/>
      {/* Left page */}
      <path d={`M ${bx-2} ${by-bh/2+4}
                Q ${bx-bw*0.48} ${by-bh/2+2} ${bx-bw*0.52} ${by-bh/2+bh*0.24}
                L ${bx-bw*0.52} ${by+bh/2-2}
                Q ${bx-bw*0.48} ${by+bh/2} ${bx-2} ${by+bh/2-4} Z`}
        fill="#1a0f00" stroke="rgba(255,196,0,0.5)" strokeWidth="1.2"/>
      {/* Right page */}
      <path d={`M ${bx+2} ${by-bh/2+4}
                Q ${bx+bw*0.48} ${by-bh/2+2} ${bx+bw*0.52} ${by-bh/2+bh*0.24}
                L ${bx+bw*0.52} ${by+bh/2-2}
                Q ${bx+bw*0.48} ${by+bh/2} ${bx+2} ${by+bh/2-4} Z`}
        fill="#1a0f00" stroke="rgba(255,196,0,0.5)" strokeWidth="1.2"/>
      {/* Lines on left page */}
      {[0.28,0.44,0.60,0.75].map((frac,i) => (
        <line key={i}
          x1={bx-bw*0.45} y1={by-bh/2+bh*frac}
          x2={bx-8}        y2={by-bh/2+bh*frac}
          stroke="rgba(255,196,0,0.28)" strokeWidth="1"/>
      ))}
      {/* Star on right page */}
      <polygon points={`
        ${bx+bw*0.22},${by-bh*0.22}
        ${bx+bw*0.28},${by}
        ${bx+bw*0.44},${by}
        ${bx+bw*0.32},${by+bh*0.13}
        ${bx+bw*0.37},${by+bh*0.29}
        ${bx+bw*0.22},${by+bh*0.18}
        ${bx+bw*0.07},${by+bh*0.29}
        ${bx+bw*0.12},${by+bh*0.13}
        ${bx},${by}
        ${bx+bw*0.16},${by}`}
        fill="#ffc400" opacity="0.9"
        style={{ filter: 'drop-shadow(0 0 6px #ffc400)' }}/>
      {/* Stars rising from pages */}
      {[
        { x: bx-bw*0.28, y: by-bh*0.55, r: 2.2, c: '#ffe066', op: 0.9 },
        { x: bx-bw*0.12, y: by-bh*0.7,  r: 1.5, c: '#ffd700', op: 0.75 },
        { x: bx+bw*0.1,  y: by-bh*0.62, r: 1.8, c: '#ffb000', op: 0.8 },
        { x: bx+bw*0.28, y: by-bh*0.78, r: 1.2, c: '#ffe066', op: 0.65 },
        { x: bx-bw*0.38, y: by-bh*0.35, r: 1,   c: '#ffa500', op: 0.55 },
      ].map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.c} opacity={s.op}
          style={{ filter: `drop-shadow(0 0 3px ${s.c})` }}/>
      ))}
      {/* Sparkle trails */}
      <line x1={bx-bw*0.28} y1={by-bh*0.42} x2={bx-bw*0.28} y2={by-bh*0.22}
        stroke="rgba(255,196,0,0.4)" strokeWidth="1" strokeDasharray="2 2"/>
      <line x1={bx+bw*0.1}  y1={by-bh*0.50} x2={bx+bw*0.1}  y2={by-bh*0.22}
        stroke="rgba(255,196,0,0.3)" strokeWidth="1" strokeDasharray="2 2"/>
      {wide && <>
        {/* Extra right panel for wide layout */}
        <circle cx={w*0.76} cy={h*0.42} r="20"
          fill="#1a0f00" stroke="rgba(255,196,0,0.3)" strokeWidth="1.2"/>
        <text x={w*0.76} y={h*0.42+7} fontSize="18" textAnchor="middle"
          fill="#ffc400" opacity="0.85"
          style={{ filter: 'drop-shadow(0 0 5px #ffc400)', fontFamily: 'sans-serif' }}>★</text>
        <circle cx={w*0.88} cy={h*0.72} r="10"
          fill="#120b00" stroke="rgba(255,196,0,0.25)" strokeWidth="1"/>
        {[0,1,2].map(i => (
          <circle key={i} cx={w*0.88 + (i-1)*8} cy={h*0.72-14+(i%2)*4}
            r="1.5" fill="#ffe066" opacity={0.6-i*0.12}/>
        ))}
      </>}
    </svg>
  );
}

/** Word Orbit — letter tiles orbiting a small planet on a ring */
function SceneOrbit({ wide }: { wide?: boolean }) {
  const w = wide ? 340 : 200;
  const h = wide ? 130 : 160;
  const cx = wide ? w*0.38 : w*0.5;
  const cy = wide ? h*0.5  : h*0.5;
  const orx = wide ? 72 : 66;
  const ory = wide ? 26 : 26;
  const tiles: { angle: number; letter: string; color: string }[] = [
    { angle: 0,   letter: 'W', color: '#f050c8' },
    { angle: 80,  letter: 'O', color: '#e890f8' },
    { angle: 160, letter: 'R', color: '#c030a8' },
    { angle: 240, letter: 'D', color: '#f878e8' },
  ];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {/* Star particles */}
      <circle cx="12"  cy="15"  r="1"   fill="#f0a0e8" opacity="0.6" />
      <circle cx={w-22} cy="18" r="0.9" fill="#e890f8" opacity="0.5" />
      <circle cx="30"  cy={h-18} r="0.8" fill="#f050c8" opacity="0.45" />
      <circle cx={w-18} cy={h-22} r="1" fill="#f0a0e8" opacity="0.4" />
      {/* Glow under planet */}
      <ellipse cx={cx} cy={cy} rx={orx*0.9} ry={ory*1.4}
        fill="rgba(240,80,200,0.07)"/>
      {/* Orbit ring (back half dashed) */}
      <ellipse cx={cx} cy={cy} rx={orx} ry={ory}
        fill="none" stroke="rgba(240,80,200,0.3)" strokeWidth="1.2"
        strokeDasharray="5 3"/>
      {/* Planet */}
      <circle cx={cx} cy={cy} r={wide?18:16}
        fill="#1a0030" stroke="rgba(240,80,200,0.6)" strokeWidth="1.5"
        style={{ filter: 'drop-shadow(0 0 8px rgba(240,80,200,0.4))' }}/>
      {/* Planet surface detail */}
      <ellipse cx={cx-5} cy={cy-4} rx="6" ry="4"
        fill="rgba(240,80,200,0.2)"/>
      <circle cx={cx+4} cy={cy+5} r="3" fill="rgba(192,48,168,0.25)"/>
      <circle cx={cx-4} cy={cy-4} r="2" fill="rgba(255,255,255,0.12)"/>
      {/* Letter tiles around orbit */}
      {tiles.map(({ angle, letter, color }) => {
        const rad = (angle * Math.PI) / 180;
        const tx = cx + orx * Math.cos(rad);
        const ty = cy + ory * Math.sin(rad);
        return (
          <g key={letter} transform={`translate(${tx},${ty})`}>
            <rect x="-9" y="-9" width="18" height="18" rx="4"
              fill="rgba(26,0,48,0.9)" stroke={color} strokeWidth="1.5"/>
            <text x="0" y="6" fontSize="11" fontWeight="bold"
              fill={color} textAnchor="middle"
              style={{ fontFamily: 'sans-serif', filter: `drop-shadow(0 0 3px ${color})` }}>
              {letter}
            </text>
          </g>
        );
      })}
      {wide && <>
        {/* Extra tile S in wide layout */}
        <g transform={`translate(${cx+orx*0.65},${cy-ory*1.6})`}>
          <rect x="-9" y="-9" width="18" height="18" rx="4"
            fill="rgba(26,0,48,0.9)" stroke="#d060e8" strokeWidth="1.5"/>
          <text x="0" y="6" fontSize="11" fontWeight="bold"
            fill="#d060e8" textAnchor="middle"
            style={{ fontFamily: 'sans-serif' }}>S</text>
        </g>
        {/* Right side decorative crystal */}
        <polygon points={`${w*0.80},${h*0.18} ${w*0.86},${h*0.36} ${w*0.80},${h*0.52} ${w*0.74},${h*0.36}`}
          fill="rgba(240,80,200,0.12)" stroke="rgba(240,80,200,0.45)" strokeWidth="1.2"/>
        <circle cx={w*0.80} cy={h*0.35} r="3" fill="rgba(240,80,200,0.6)"/>
        <polygon points={`${w*0.90},${h*0.60} ${w*0.94},${h*0.72} ${w*0.90},${h*0.84} ${w*0.86},${h*0.72}`}
          fill="rgba(200,50,180,0.10)" stroke="rgba(200,50,180,0.40)" strokeWidth="1"/>
      </>}
    </svg>
  );
}

/** Math Mission — ship flying past asteroids with +−×÷ symbols and glowing number orbs */
function SceneMath() {
  // Always rendered in wide (full-width) mode
  const w = 340;
  const h = 130;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {/* Star particles */}
      {[[20,12],[60,8],[100,20],[150,6],[200,16],[260,10],[300,18],[330,8]].map(([x,y],i) => (
        <circle key={i} cx={x} cy={y} r={0.8+i*0.05} fill="#7bf1a8" opacity={0.3+i*0.04}/>
      ))}
      {[[30,110],[80,118],[140,108],[190,120],[240,112],[290,116]].map(([x,y],i) => (
        <circle key={i} cx={x} cy={y} r={0.7} fill="#b8e0ff" opacity={0.3+i*0.03}/>
      ))}
      {/* Background glow trail */}
      <path d="M 20 65 Q 80 50 140 65 Q 200 80 280 58 L 320 55"
        fill="none" stroke="rgba(0,230,130,0.15)" strokeWidth="12" strokeLinecap="round"/>
      {/* Ship */}
      <g transform="translate(38,62)" style={{ filter: 'drop-shadow(0 0 6px #00e682)' }}>
        <ellipse cx="0" cy="0" rx="5" ry="12" fill="#00e682" opacity="0.9"/>
        <polygon points="0,-15 -6,0 6,0" fill="#00ff99"/>
        <circle cx="0" cy="-2" r="3.5" fill="#00140a" stroke="#7bf1a8" strokeWidth="1"/>
        <polygon points="-5,6 -10,14 -5,12" fill="#00a860"/>
        <polygon points="5,6 10,14 5,12" fill="#00a860"/>
        <ellipse cx="0" cy="13" rx="3" ry="5" fill="#ffb84d" opacity="0.85"/>
        <ellipse cx="0" cy="15" rx="2" ry="3" fill="#ffe066" opacity="0.8"/>
      </g>
      {/* Asteroids */}
      {[
        { cx:95,  cy:45, rx:10, ry:8,  a:-15 },
        { cx:145, cy:80, rx:8,  ry:6,  a:20  },
        { cx:200, cy:40, rx:12, ry:9,  a:-8  },
        { cx:255, cy:72, rx:9,  ry:7,  a:12  },
        { cx:305, cy:48, rx:11, ry:8,  a:-20 },
      ].map((ast, i) => (
        <g key={i} transform={`rotate(${ast.a},${ast.cx},${ast.cy})`}>
          <ellipse cx={ast.cx} cy={ast.cy} rx={ast.rx} ry={ast.ry}
            fill="rgba(0,30,18,0.9)" stroke="rgba(0,230,130,0.35)" strokeWidth="1.2"/>
          <ellipse cx={ast.cx-3} cy={ast.cy-2} rx={ast.rx*0.35} ry={ast.ry*0.3}
            fill="rgba(0,230,130,0.15)"/>
        </g>
      ))}
      {/* Operator symbols on asteroids */}
      {[
        { x:95,  y:50, sym:'+', color:'#7bf1a8' },
        { x:145, y:85, sym:'−', color:'#00e682' },
        { x:200, y:46, sym:'×', color:'#7bf1a8' },
        { x:255, y:78, sym:'÷', color:'#00e682' },
        { x:305, y:54, sym:'=', color:'#7bf1a8' },
      ].map(({ x,y,sym,color }) => (
        <text key={sym} x={x} y={y} fontSize="12" fontWeight="bold"
          fill={color} textAnchor="middle"
          style={{ fontFamily: 'sans-serif', filter: `drop-shadow(0 0 4px ${color})` }}>
          {sym}
        </text>
      ))}
      {/* Glowing number orbs */}
      {[
        { cx:118, cy:95, n:'7',  color:'#ffe066' },
        { cx:170, cy:28, n:'3',  color:'#b8e0ff' },
        { cx:225, cy:98, n:'12', color:'#7bf1a8' },
        { cx:275, cy:28, n:'5',  color:'#ffe066' },
        { cx:320, cy:95, n:'9',  color:'#b8e0ff' },
      ].map(({ cx,cy,n,color }) => (
        <g key={n+cx} style={{ filter: `drop-shadow(0 0 5px ${color})` }}>
          <circle cx={cx} cy={cy} r="13"
            fill="rgba(0,20,12,0.88)" stroke={color} strokeWidth="1.4"
            opacity="0.92"/>
          <text x={cx} y={cy+5} fontSize={n.length>1?10:12} fontWeight="bold"
            fill={color} textAnchor="middle"
            style={{ fontFamily: 'sans-serif' }}>{n}</text>
        </g>
      ))}
    </svg>
  );
}

// ─── Scene selector ───────────────────────────────────────────────────────────

function CardScene({ variant, wide }: { variant: GameCardVariant; wide?: boolean }) {
  switch (variant) {
    case 'trip':  return <SceneTrip  wide={wide} />;
    case 'echo':  return <SceneEcho  wide={wide} />;
    case 'astro': return <SceneAstro wide={wide} />;
    case 'orbit': return <SceneOrbit wide={wide} />;
    case 'math':  return <SceneMath  />;
  }
}

// ─── Small SVG icon per game (shown beside the name) ─────────────────────────

function CardIcon({ variant }: { variant: GameCardVariant }) {
  const color: Record<GameCardVariant, string> = {
    trip: '#00c2ff', echo: '#7b61ff', astro: '#ffc400', orbit: '#f050c8', math: '#00e682',
  };
  const c = color[variant];
  switch (variant) {
    case 'trip': return (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <ellipse cx="9" cy="9" rx="3.5" ry="7" fill={c} opacity="0.9"/>
        <polygon points="9,1 5.5,7 12.5,7" fill={c} opacity="0.7"/>
        <ellipse cx="9" cy="14" rx="2" ry="3" fill="#ff9a3c" opacity="0.85"/>
      </svg>
    );
    case 'echo': return (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="3" fill={c} opacity="0.9"/>
        <path d="M13 6 Q15 9 13 12" stroke={c} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7"/>
        <path d="M5 6 Q3 9 5 12"  stroke={c} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7"/>
      </svg>
    );
    case 'astro': return (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <path d="M9 3 Q4 3 3 6 L3 14 Q4 13 9 13 L9 3Z"  fill={c} opacity="0.6"/>
        <path d="M9 3 Q14 3 15 6 L15 14 Q14 13 9 13 L9 3Z" fill={c} opacity="0.45"/>
        <polygon points="9,0 10,3 12,3 10.5,4.5 11,7 9,5.5 7,7 7.5,4.5 6,3 8,3" fill={c}/>
      </svg>
    );
    case 'orbit': return (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="3.5" fill={c} opacity="0.85"/>
        <ellipse cx="9" cy="9" rx="7.5" ry="3" fill="none" stroke={c} strokeWidth="1.2" opacity="0.6"/>
        <circle cx="16" cy="9" r="1.8" fill="#ffe066" opacity="0.85"/>
      </svg>
    );
    case 'math': return (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke={c} strokeWidth="1.2" opacity="0.5"/>
        <circle cx="9" cy="9" r="4" fill="none" stroke={c} strokeWidth="1.5" opacity="0.75"/>
        <circle cx="9" cy="9" r="1.8" fill={c}/>
        <line x1="9" y1="1.5" x2="9" y2="4" stroke={c} strokeWidth="1.5" strokeLinecap="round"/>
        <line x1="9" y1="14" x2="9" y2="16.5" stroke={c} strokeWidth="1.5" strokeLinecap="round"/>
        <line x1="1.5" y1="9" x2="4" y2="9" stroke={c} strokeWidth="1.5" strokeLinecap="round"/>
        <line x1="14" y1="9" x2="16.5" y2="9" stroke={c} strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    );
  }
}

// ─── Progress indicator — glowing star dots for current level ─────────────────

function ProgressDots({ level, accentColor }: { level: number; accentColor: string }) {
  const MAX = 5;
  const filled = Math.min(level, MAX);
  return (
    <div aria-hidden="true" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
      {Array.from({ length: MAX }, (_, i) => (
        <svg key={i} width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
          <circle cx="4" cy="4" r="3.5"
            fill={i < filled ? accentColor : 'transparent'}
            stroke={i < filled ? accentColor : 'rgba(255,255,255,0.2)'}
            strokeWidth="1"
            style={i < filled ? { filter: `drop-shadow(0 0 3px ${accentColor})` } : undefined}/>
        </svg>
      ))}
    </div>
  );
}

// ─── Main GameCard component ───────────────────────────────────────────────────

// Inline keyframes injected once
const ANIM_CSS = `
@keyframes gc-float {
  0%,100% { transform: translateY(0px); }
  50%      { transform: translateY(-5px); }
}
@keyframes gc-float-slow {
  0%,100% { transform: translateY(0px); }
  50%      { transform: translateY(-3px); }
}
@media (prefers-reduced-motion: reduce) {
  .gc-float, .gc-float-slow { animation: none !important; }
}
`;

let _animInjected = false;
function injectAnim() {
  if (_animInjected || typeof document === 'undefined') return;
  _animInjected = true;
  const s = document.createElement('style');
  s.textContent = ANIM_CSS;
  document.head.appendChild(s);
}

export default function GameCard({
  variant,
  nameKey,
  descKey,
  wide = false,
  level = 1,
  onActivate,
  onClick,
}: GameCardProps) {
  const { t, i18n } = useTranslation('child');
  const name = t(nameKey);
  const desc = t(descKey);
  const lang = i18n.language === 'hi' ? 'hi' : undefined;
  const v = VARIANTS[variant];

  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  // Inject animation CSS once
  useEffect(() => { injectAnim(); }, []);

  // Pause animations when tab is hidden
  useEffect(() => {
    function onVisChange() {
      if (!ref.current) return;
      ref.current.style.animationPlayState =
        document.hidden ? 'paused' : 'running';
    }
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  const gameNameToType: Record<GameCardVariant, string> = {
    trip: 'trip_to_space', echo: 'echo_galaxy', astro: 'astrotales',
    orbit: 'word_orbit', math: 'math_mission',
  };

  const height = wide ? 'clamp(160px, 14vw, 200px)' : 'clamp(240px, 22vw, 340px)';

  const boxShadow = hovered
    ? v.glowHover
    : v.glow;

  const transform = pressed
    ? 'scale(0.96)'
    : hovered
      ? 'scale(1.025) translateY(-3px)'
      : 'scale(1)';

  return (
    <div
      ref={ref}
      data-game-type={gameNameToType[variant]}
      role="button"
      tabIndex={0}
      aria-label={`${name}: ${desc}`}
      lang={lang}
      onClick={onClick}
      onFocus={() => { setHovered(true); onActivate(name, desc); }}
      onBlur={() => setHovered(false)}
      onMouseEnter={() => { setHovered(true); onActivate(name, desc); }}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onTouchStart={() => setPressed(true)}
      onTouchEnd={() => { setPressed(false); onActivate(name, desc); }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); }
      }}
      style={{
        position: 'relative',
        width: '100%',
        height,
        borderRadius: '1.25rem',
        background: v.bg,
        border: `1.5px solid ${hovered ? v.border : v.border.replace(/[\d.]+\)$/, '0.3)')}`,
        boxShadow,
        cursor: 'pointer',
        overflow: 'hidden',
        outline: 'none',
        userSelect: 'none',
        transition: 'transform 0.2s cubic-bezier(.34,1.56,.64,1), box-shadow 0.2s ease, border-color 0.2s ease',
        transform,
        display: 'flex',
        flexDirection: wide ? 'row' : 'column',
        alignItems: 'flex-end',
        justifyContent: wide ? 'flex-start' : 'flex-end',
        // Focus ring via outline — only show for keyboard nav
        WebkitTapHighlightColor: 'transparent',
      }}
      onFocusCapture={(e) => {
        // Show a visible focus ring for keyboard navigation
        if (e.target === ref.current) {
          (ref.current as HTMLDivElement).style.outline = `3px solid ${v.border}`;
          (ref.current as HTMLDivElement).style.outlineOffset = '2px';
        }
      }}
      onBlurCapture={() => {
        if (ref.current) {
          (ref.current as HTMLDivElement).style.outline = 'none';
        }
      }}
    >
      {/* ── Illustration scene (fills the card) ───────────────────────── */}
      <div aria-hidden="true" style={{
        position: 'absolute', inset: 0,
        animationName: 'gc-float-slow',
        animationDuration: '6s',
        animationTimingFunction: 'ease-in-out',
        animationIterationCount: 'infinite',
        animationDirection: 'alternate',
      }} className="gc-float-slow">
        <CardScene variant={variant} wide={wide} />
      </div>

      {/* ── Rim highlight ──────────────────────────────────────────────── */}
      <div aria-hidden="true" style={{
        position: 'absolute', inset: 0, borderRadius: '1.25rem', pointerEvents: 'none',
        background: 'linear-gradient(170deg, rgba(255,255,255,0.07) 0%, transparent 40%)',
      }}/>

      {/* ── Name strip (glass, bottom of card or left side for wide) ──── */}
      <div style={{
        position: 'relative',
        zIndex: 2,
        width: wide ? 'auto' : '100%',
        padding: wide ? '0.85rem 1.1rem 0.85rem 1.25rem' : '0.7rem 1rem',
        background: v.nameBg,
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        borderTop: wide ? 'none' : `1px solid ${v.border.replace(/[\d.]+\)$/, '0.2)')}`,
        borderRight: wide ? `1px solid ${v.border.replace(/[\d.]+\)$/, '0.2)')}` : 'none',
        borderRadius: wide ? '0 0 1.2rem 1.2rem' : '0 0 1.2rem 1.2rem',
        display: 'flex',
        flexDirection: wide ? 'column' : 'row',
        alignItems: wide ? 'flex-start' : 'center',
        gap: wide ? '0.4rem' : '0.45rem',
        justifyContent: wide ? 'center' : 'center',
        flexShrink: 0,
        minWidth: wide ? 'min(200px, 42%)' : undefined,
        maxWidth: wide ? 'min(280px, 48%)' : undefined,
        height: wide ? '100%' : undefined,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <span aria-hidden="true"><CardIcon variant={variant} /></span>
          <span style={{
            fontWeight: 800,
            fontSize: wide ? 'clamp(1.3rem,2.8vw,1.7rem)' : 'clamp(1.1rem,2.5vw,1.4rem)',
            color: v.nameColor,
            lineHeight: 1.2,
            letterSpacing: '0.02em',
            wordBreak: 'break-word',
            hyphens: 'auto',
            fontFamily: i18n.language === 'hi'
              ? '"Noto Sans Devanagari","Noto Sans",sans-serif'
              : 'inherit',
            textShadow: `0 0 12px ${v.nameColor}66`,
          }}
            lang={lang}
          >
            {name}
          </span>
        </div>
        {/* Progress dots */}
        <ProgressDots level={level} accentColor={v.accentColor} />
      </div>
    </div>
  );
}
