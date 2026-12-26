/**
 * StoryProblemScene.tsx — Math Mission Story Mode
 *
 * Renders two glowing clusters of space objects as hand-built SVG icons,
 * a large count number beneath each cluster, and a question-mark visual.
 *
 * "Show me" scaffold: objects slide together (add/combine/groups) or fly apart
 * (takeaway/compare/share) with CSS transitions. ≥600ms, no flashing.
 *
 * No emojis — all visuals are hand-built SVG shapes.
 * prefers-reduced-motion: animations paused (objects still shown).
 */

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import type { StoryProblemType } from '../../lib/storyGenerator';

// ─── SVG Space Object Icons ───────────────────────────────────────────────────

function StarIcon({ x, y, r = 10, color = '#ffe066' }: { x: number; y: number; r?: number; color?: string }) {
  // 5-pointed star
  const pts = Array.from({ length: 5 }, (_, i) => {
    const outerA = (i * 72 - 90) * (Math.PI / 180);
    const innerA = outerA + 36 * (Math.PI / 180);
    return [
      x + r * Math.cos(outerA), y + r * Math.sin(outerA),
      x + r * 0.42 * Math.cos(innerA), y + r * 0.42 * Math.sin(innerA),
    ];
  });
  const d = pts.map(([ox, oy, ix, iy], i) =>
    `${i === 0 ? 'M' : 'L'}${ox.toFixed(1)},${oy.toFixed(1)}L${ix.toFixed(1)},${iy.toFixed(1)}`
  ).join('') + 'Z';
  return <path d={d} fill={color} aria-hidden="true" />;
}

function MoonIcon({ x, y, r = 10, color = '#a8d4f5' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <g aria-hidden="true">
      <circle cx={x} cy={y} r={r} fill={color} />
      <circle cx={x + r * 0.35} cy={y - r * 0.1} r={r * 0.72} fill="rgba(10,10,40,0.85)" />
    </g>
  );
}

function AsteroidIcon({ x, y, r = 10, color = '#b8a090' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <ellipse cx={x} cy={y} rx={r * 1.3} ry={r * 0.85} fill={color}
      transform={`rotate(25, ${x}, ${y})`} aria-hidden="true" />
  );
}

function RocketIcon({ x, y, r = 10, color = '#7b61ff' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <g aria-hidden="true" transform={`translate(${x - r}, ${y - r * 1.4})`}>
      <ellipse cx={r} cy={r * 1.4} rx={r * 0.55} ry={r} fill={color} />
      <polygon points={`${r},0 ${r * 1.5},${r * 0.9} ${r * 0.5},${r * 0.9}`} fill={color} />
      <ellipse cx={r} cy={r * 1.3} rx={r * 0.3} ry={r * 0.25} fill="#60a5fa" opacity={0.9} />
      <polygon points={`${r * 0.45},${r * 2.2} ${r * 0.1},${r * 2.7} ${r * 0.45},${r * 2.5}`} fill="#f59e0b" opacity={0.8} />
      <polygon points={`${r * 1.55},${r * 2.2} ${r * 1.9},${r * 2.7} ${r * 1.55},${r * 2.5}`} fill="#f59e0b" opacity={0.8} />
    </g>
  );
}

function PlanetIcon({ x, y, r = 10, color = '#3b82d4' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <g aria-hidden="true">
      <circle cx={x} cy={y} r={r} fill={color} />
      <ellipse cx={x} cy={y} rx={r * 1.5} ry={r * 0.4} fill="none" stroke={color} strokeWidth={r * 0.25}
        opacity={0.65} transform={`rotate(-20, ${x}, ${y})`} />
    </g>
  );
}

function AlienIcon({ x, y, r = 10, color = '#69db7c' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <g aria-hidden="true">
      <ellipse cx={x} cy={y} rx={r} ry={r * 1.2} fill={color} />
      <circle cx={x - r * 0.38} cy={y - r * 0.22} r={r * 0.22} fill="#0a0a1a" />
      <circle cx={x + r * 0.38} cy={y - r * 0.22} r={r * 0.22} fill="#0a0a1a" />
      <line x1={x - r * 0.65} y1={y - r * 1.05} x2={x - r * 0.35} y2={y - r * 0.65}
        stroke={color} strokeWidth={r * 0.18} strokeLinecap="round" />
      <line x1={x + r * 0.65} y1={y - r * 1.05} x2={x + r * 0.35} y2={y - r * 0.65}
        stroke={color} strokeWidth={r * 0.18} strokeLinecap="round" />
    </g>
  );
}

function SatelliteIcon({ x, y, r = 10, color = '#94a3b8' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <g aria-hidden="true" transform={`rotate(-30, ${x}, ${y})`}>
      <rect x={x - r * 0.35} y={y - r * 0.35} width={r * 0.7} height={r * 0.7} rx={r * 0.1} fill={color} />
      <rect x={x - r * 1.1} y={y - r * 0.15} width={r * 2.2} height={r * 0.3} fill={color} opacity={0.7} />
      <rect x={x - r * 1.0} y={y - r * 0.35} width={r * 0.55} height={r * 0.7} fill="#60a5fa" opacity={0.75} />
      <rect x={x + r * 0.45} y={y - r * 0.35} width={r * 0.55} height={r * 0.7} fill="#60a5fa" opacity={0.75} />
    </g>
  );
}

function CrystalIcon({ x, y, r = 10, color = '#c084fc' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <polygon
      points={`${x},${y - r} ${x + r * 0.6},${y - r * 0.2} ${x + r * 0.4},${y + r} ${x - r * 0.4},${y + r} ${x - r * 0.6},${y - r * 0.2}`}
      fill={color} opacity={0.85} aria-hidden="true"
    />
  );
}

function FuelCellIcon({ x, y, r = 10, color = '#f59e0b' }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <g aria-hidden="true">
      <rect x={x - r * 0.55} y={y - r * 0.85} width={r * 1.1} height={r * 1.7} rx={r * 0.2} fill={color} />
      <rect x={x - r * 0.3} y={y - r * 1.15} width={r * 0.6} height={r * 0.35} rx={r * 0.1} fill={color} opacity={0.7} />
      <line x1={x} y1={y - r * 0.5} x2={x} y2={y + r * 0.5} stroke="#0a0a1a" strokeWidth={r * 0.15} />
    </g>
  );
}

const OBJECT_RENDERERS: Record<string, (props: { x: number; y: number; r?: number }) => React.ReactElement> = {
  star:       (p) => <StarIcon      {...p} />,
  moon:       (p) => <MoonIcon      {...p} />,
  asteroid:   (p) => <AsteroidIcon  {...p} />,
  rocket:     (p) => <RocketIcon    {...p} />,
  planet:     (p) => <PlanetIcon    {...p} />,
  alien:      (p) => <AlienIcon     {...p} />,
  satellite:  (p) => <SatelliteIcon {...p} />,
  crystal:    (p) => <CrystalIcon   {...p} />,
  'fuel cell':(p) => <FuelCellIcon  {...p} />,
};

// ─── Cluster layout ───────────────────────────────────────────────────────────

function clusterPositions(count: number, cx: number, cy: number, r: number): Array<[number, number]> {
  if (count === 1) return [[cx, cy]];
  const positions: Array<[number, number]> = [];
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const cellW = r * 2.2;
  const cellH = r * 2.2;
  const startX = cx - ((cols - 1) * cellW) / 2;
  const startY = cy - ((rows - 1) * cellH) / 2;
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    positions.push([startX + col * cellW, startY + row * cellH]);
  }
  return positions;
}

// ─── Cluster component ────────────────────────────────────────────────────────

function ObjectCluster({
  count,
  objKey,
  cx,
  cy,
  glow,
  pulse,
  reduced,
}: {
  count: number;
  objKey: string;
  cx: number;
  cy: number;
  glow: boolean;
  pulse: boolean;
  reduced: boolean;
}) {
  const r = count <= 5 ? 14 : 11;
  const positions = clusterPositions(count, cx, cy, r);
  const renderer = OBJECT_RENDERERS[objKey] ?? OBJECT_RENDERERS['star'];
  const padding = r * 1.6;
  const xs = positions.map(([x]) => x);
  const ys = positions.map(([, y]) => y);
  const glowW = Math.max(...xs) - Math.min(...xs) + r * 3 + padding * 2;
  const glowH = Math.max(...ys) - Math.min(...ys) + r * 3 + padding * 2;
  const glowX = Math.min(...xs) - r * 1.5 - padding;
  const glowY = Math.min(...ys) - r * 1.5 - padding;

  return (
    <g>
      {/* Glow background */}
      {glow && (
        <motion.rect
          x={glowX} y={glowY} width={glowW} height={glowH}
          rx={glowW / 4} ry={glowH / 4}
          fill="rgba(123,97,255,0.12)"
          stroke="rgba(123,97,255,0.35)"
          strokeWidth={2}
          animate={pulse && !reduced ? { opacity: [0.5, 1, 0.5] } : { opacity: 1 }}
          transition={{ duration: 0.7, repeat: pulse ? Infinity : 0, ease: 'easeInOut' }}
        />
      )}
      {/* Objects */}
      {positions.map(([x, y], i) => (
        <g key={i}>{renderer({ x, y, r })}</g>
      ))}
    </g>
  );
}

// ─── Equals badge (replaces question-mark circle) ────────────────────────────

function EqualsBadge({ cx, cy, r = 28 }: { cx: number; cy: number; r?: number }) {
  // Two horizontal bars forming "=" inside a glowing round glass badge
  const barW = r * 1.0;
  const barH = r * 0.18;
  const gap  = r * 0.22;
  return (
    <g>
      {/* Outer glow ring */}
      <circle cx={cx} cy={cy} r={r + 3} fill="none" stroke="var(--theme-accent,#00c2ff)" strokeWidth={1.5} opacity={0.3} />
      {/* Glass badge */}
      <circle cx={cx} cy={cy} r={r} fill="rgba(0,194,255,0.13)" stroke="var(--theme-accent,#00c2ff)" strokeWidth={2.2} />
      {/* Top bar of = */}
      <rect
        x={cx - barW / 2} y={cy - gap / 2 - barH}
        width={barW} height={barH}
        rx={barH / 2}
        fill="var(--theme-accent,#00c2ff)"
      />
      {/* Bottom bar of = */}
      <rect
        x={cx - barW / 2} y={cy + gap / 2}
        width={barW} height={barH}
        rx={barH / 2}
        fill="var(--theme-accent,#00c2ff)"
      />
    </g>
  );
}

// ─── Operator badge ("+", "−", "×", "÷") ─────────────────────────────────────

/** Returns the SVG symbol text and stroke colour for each problem type. */
function operatorFor(type: import('../../lib/storyGenerator').StoryProblemType): { sym: string; color: string } {
  switch (type) {
    case 'combine':
    case 'groups':    return { sym: '+', color: '#7c5cd8' };
    case 'takeaway':
    case 'compare':   return { sym: '−', color: '#ef4444' };
    case 'share':     return { sym: '÷', color: '#f59e0b' };
    default:          return { sym: '+', color: '#7c5cd8' };
  }
}

// ─── Show-me animation helper ─────────────────────────────────────────────────

type ShowMeState = 'idle' | 'merging' | 'splitting' | 'done';

// ─── Main component ───────────────────────────────────────────────────────────

interface StoryProblemSceneProps {
  /** First quantity (group A) */
  a: number;
  /** Second quantity (group B) */
  b: number;
  /** Problem type determines the scene layout and show-me animation */
  problemType: StoryProblemType;
  /** Object key for group A */
  objKey: string;
  /** Highlight group A (pulse) — set while guide speaks about it */
  pulseA: boolean;
  /** Highlight group B (pulse) */
  pulseB: boolean;
  /** Show the "show me" visual scaffold */
  showMe: boolean;
  /** Prefers-reduced-motion */
  reduced: boolean;
  /** Short question label (1-5 words) */
  questionLabel: string;
}

export default function StoryProblemScene({
  a, b, problemType, objKey, pulseA, pulseB, showMe, reduced, questionLabel,
}: StoryProblemSceneProps) {
  //
  // Layout (wider canvas for generous spacing):
  //
  //   [ Group A ]  [op]  [ Group B ]  [=]
  //      {a}                {b}
  //
  // W=400, columns: A at 15%, op at 33%, B at 55%, = at 76%
  // This fits on a 320px phone via viewBox scaling (maxWidth:100%).
  //
  const W = 400;
  const H = 190;

  const cxA  = W * 0.14;   // group A centre
  const cxOp = W * 0.34;   // operator badge centre
  const cxB  = W * 0.56;   // group B centre
  const cxEq = W * 0.77;   // equals badge centre
  const cy   = H * 0.42;

  // Show-me merging offset: group B slides toward A (merge) or splits right
  const [showMeState, setShowMeState] = useState<ShowMeState>('idle');
  useEffect(() => {
    if (!showMe) { setShowMeState('idle'); return; }
    const isMerge = problemType === 'combine' || problemType === 'groups';
    setShowMeState(isMerge ? 'merging' : 'splitting');
    const t = window.setTimeout(() => setShowMeState('done'), 800);
    return () => window.clearTimeout(t);
  }, [showMe, problemType]);

  const bShiftX = showMeState === 'merging'
    ? (reduced ? -38 : -48)
    : showMeState === 'splitting'
      ? (reduced ? 28 : 38)
      : 0;

  const { sym: opSym, color: opColor } = operatorFor(problemType);

  return (
    <svg
      width={W} height={H}
      viewBox={`0 0 ${W} ${H}`}
      style={{ display: 'block', maxWidth: '100%', overflow: 'visible' }}
      role="img"
      aria-label={questionLabel}
    >
      {/* Group A */}
      <ObjectCluster
        count={a}
        objKey={objKey}
        cx={cxA}
        cy={cy}
        glow
        pulse={pulseA}
        reduced={reduced}
      />
      {/* Count A — sits below cluster with 14px gap */}
      <text x={cxA} y={cy + H * 0.35 + 14} textAnchor="middle"
        fill="#fff" fontSize={26} fontWeight="900"
        fontFamily={'"OpenDyslexic", "Atkinson Hyperlegible", sans-serif'}
        aria-hidden="true">
        {a}
      </text>

      {/* Operator badge */}
      <g aria-hidden="true">
        <circle cx={cxOp} cy={cy} r={22}
          fill="rgba(30,20,60,0.55)" stroke={opColor} strokeWidth={2} />
        <text x={cxOp} y={cy + 8} textAnchor="middle"
          fill={opColor} fontSize={24} fontWeight="900" fontFamily="sans-serif">
          {opSym}
        </text>
      </g>

      {/* Group B — animated on showMe */}
      <g style={{
        transform: `translateX(${bShiftX}px)`,
        transition: reduced ? 'none' : 'transform 0.65s ease-in-out',
      }}>
        <ObjectCluster
          count={b}
          objKey={objKey}
          cx={cxB}
          cy={cy}
          glow
          pulse={pulseB}
          reduced={reduced}
        />
        {/* Count B */}
        <text x={cxB} y={cy + H * 0.35 + 14} textAnchor="middle"
          fill="#fff" fontSize={26} fontWeight="900"
          fontFamily={'"OpenDyslexic", "Atkinson Hyperlegible", sans-serif'}
          aria-hidden="true">
          {b}
        </text>
      </g>

      {/* Equals badge */}
      <EqualsBadge cx={cxEq} cy={cy} r={22} />

      {/* Question label — below scene, muted */}
      <text x={W / 2} y={H - 6} textAnchor="middle"
        fill="#94a3b8" fontSize={11} fontWeight="600" letterSpacing={0.4}
        aria-hidden="true">
        {questionLabel}
      </text>
    </svg>
  );
}
