import { useMemo, useEffect, useState } from 'react';
import { useChildStore } from '../../store/childStore';

export type StarBackgroundIntensity = 'full' | 'calm';

interface Props {
  intensity?: StarBackgroundIntensity;
}

interface Star {
  x: number;
  y: number;
  size: number;
  opacity: number;
  twinkleDuration: number;
  driftDuration: number;
  driftX: number;
  driftY: number;
  layer: 'small' | 'medium' | 'large';
}

function seededRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

function generateStars(count: number, layer: Star['layer'], rng: () => number): Star[] {
  const sizeMap:    Record<Star['layer'], [number, number]> = { small: [0.8, 1.5], medium: [1.5, 2.5], large: [2.5, 4.0] };
  const twinkleMap: Record<Star['layer'], [number, number]> = { small: [3, 6], medium: [5, 9], large: [7, 13] };
  const driftMap:   Record<Star['layer'], [number, number]> = { small: [90, 130], medium: [110, 160], large: [130, 180] };

  return Array.from({ length: count }, () => {
    const [sMin, sMax] = sizeMap[layer];
    const [tMin, tMax] = twinkleMap[layer];
    const [dMin, dMax] = driftMap[layer];
    return {
      x: rng() * 100,
      y: rng() * 100,
      size: sMin + rng() * (sMax - sMin),
      opacity: 0.4 + rng() * 0.6,
      twinkleDuration: tMin + rng() * (tMax - tMin),
      driftDuration: dMin + rng() * (dMax - dMin),
      driftX: (rng() - 0.5) * 2,
      driftY: (rng() - 0.5) * 2,
      layer,
    };
  });
}

function ShootingStar() {
  const [visible, setVisible] = useState(false);
  const [style, setStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    const rng = seededRng(Date.now() & 0xffff);
    function schedule() {
      const delay = 12000 + rng() * 8000;
      const timer = window.setTimeout(() => {
        setStyle({
          top: `${2 + rng() * 30}%`,
          left: `${5 + rng() * 55}%`,
        });
        setVisible(true);
        window.setTimeout(() => { setVisible(false); schedule(); }, 1200);
      }, delay);
      return timer;
    }
    const t = schedule();
    return () => clearTimeout(t);
  }, []);

  if (!visible) return null;
  return <div className="nl-shooting-star" style={style} aria-hidden="true" />;
}

/** Planet with clipped scrolling surface + terminator shadow */
function Planet({
  className,
  clipClass,
  surfaceClass,
  opacity,
  children,
}: {
  className: string;
  clipClass: string;
  surfaceClass: string;
  opacity: number;
  children?: React.ReactNode;
}) {
  return (
    <div className={`nl-planet ${className}`} style={{ opacity }} aria-hidden="true">
      <div className={`nl-planet__clip ${clipClass}`}>
        <div className={`nl-planet__surface ${surfaceClass}`} />
        <div className="nl-planet__terminator" />
      </div>
      {children}
    </div>
  );
}

export default function StarBackground({ intensity = 'full' }: Props) {
  const smallCount  = intensity === 'full' ? 160 : 80;
  const mediumCount = intensity === 'full' ? 60  : 30;
  const largeCount  = intensity === 'full' ? 20  : 10;
  const pOp = intensity === 'full' ? 1 : 0.6;

  const stars = useMemo<Star[]>(() => {
    const rng = seededRng(0xdead_beef);
    return [
      ...generateStars(smallCount, 'small', rng),
      ...generateStars(mediumCount, 'medium', rng),
      ...generateStars(largeCount, 'large', rng),
    ];
  }, [smallCount, mediumCount, largeCount]);

  return (
    <div className="nl-star-bg" aria-hidden="true">

      {/* ── Nebula glow layer ── */}
      <div className="nl-nebula">
        <div className="nl-nebula__blob nl-nebula__blob--purple" />
        <div className="nl-nebula__blob nl-nebula__blob--blue" />
        <div className="nl-nebula__blob nl-nebula__blob--teal" />
      </div>

      {/* ── Stars ── */}
      <svg
        className="nl-star-layer"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        {stars.map((s, i) => (
          <circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={s.size / 20}
            fill="white"
            opacity={s.opacity}
            className={`nl-star nl-star--${s.layer}`}
            style={{
              animationDuration: `${s.twinkleDuration}s, ${s.driftDuration}s`,
              animationDelay: `${(i * 0.13) % s.twinkleDuration}s, ${(i * 0.27) % s.driftDuration}s`,
              '--drift-x': `${s.driftX}vw`,
              '--drift-y': `${s.driftY}vh`,
            } as React.CSSProperties}
          />
        ))}
      </svg>

      {/* ── Planet 1 — Saturn, bottom-left, partly off-screen ── */}
      <div className="nl-planet nl-planet--saturn" style={{ opacity: pOp * 0.65 }} aria-hidden="true">
        {/* Ring — back arc (behind planet) */}
        <svg
          style={{ position: 'absolute', top: 82, left: 12, width: 206, height: 68, zIndex: 0 }}
          viewBox="0 0 206 68"
        >
          {/* Back half of ring */}
          <path
            d="M 10 34 A 93 20 0 0 1 196 34"
            fill="none"
            stroke="rgba(210,185,130,0.4)"
            strokeWidth="11"
          />
        </svg>
        {/* Planet sphere */}
        <div style={{ position: 'absolute', top: 50, left: 50, zIndex: 1 }}>
          <div className="nl-planet__clip nl-planet__clip--saturn">
            <div className="nl-planet__surface nl-planet__surface--saturn" />
            <div className="nl-planet__terminator" />
          </div>
        </div>
        {/* Ring — front arc (in front of planet) */}
        <svg
          className="nl-planet__ring-wrap"
          style={{ position: 'absolute', top: 82, left: 12, width: 206, height: 68, zIndex: 2 }}
          viewBox="0 0 206 68"
        >
          <path
            d="M 10 34 A 93 20 0 0 0 196 34"
            fill="none"
            stroke="rgba(228,213,160,0.65)"
            strokeWidth="11"
          />
        </svg>
      </div>

      {/* ── Planet 2 — Jupiter (banded), top-right ── */}
      <Planet
        className="nl-planet--jupiter"
        clipClass="nl-planet__clip--jupiter"
        surfaceClass="nl-planet__surface--jupiter"
        opacity={pOp * 0.85}
      />

      {/* ── Planet 3 — Neptune (small), mid-right, with orbiting moon ── */}
      <div className="nl-planet nl-planet--neptune" style={{ opacity: pOp }} aria-hidden="true">
        <div className="nl-planet__clip nl-planet__clip--neptune">
          <div className="nl-planet__surface nl-planet__surface--neptune" />
          <div className="nl-planet__terminator" />
        </div>
        {/* Moon orbit anchor (centred on planet) */}
        <div className="nl-moon-orbit" style={{ '--orbit-duration': '11s' } as React.CSSProperties}>
          <div className="nl-moon" />
        </div>
      </div>

      {/* ── Planet 4 — Mars (dim), top-left corner ── */}
      <Planet
        className="nl-planet--mars"
        clipClass="nl-planet__clip--mars"
        surfaceClass="nl-planet__surface--mars"
        opacity={pOp * 0.5}
      />

      {/* ── Theme-based decorative planet silhouette ── */}
      {/* Low-opacity large circle behind everything, colour = --nebula tint */}
      <DecorativePlanet />

      {/* ── Vignette ── */}
      <div className="nl-vignette" />

      {/* ── Shooting star ── */}
      <ShootingStar />
    </div>
  );
}

/**
 * Large, very faint decorative planet silhouette that uses the active theme's
 * `--nebula` and `--theme-accent` CSS variables. It only renders when a
 * planet/theme is active (not default). Uses CSS vars so it always tracks
 * the current theme without any JS polling.
 */
function DecorativePlanet() {
  const activeTheme = useChildStore((s) => s.profile?.active_theme ?? 'default');

  // Only render in non-default themes — galaxy default already has decorative planets
  if (activeTheme === 'default') return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        bottom: '-15vw',
        right: '-10vw',
        width: 'clamp(200px, 50vw, 480px)',
        height: 'clamp(200px, 50vw, 480px)',
        borderRadius: '50%',
        background: 'radial-gradient(circle at 35% 35%, var(--theme-accent, rgba(123,97,255,0.5)), transparent 70%)',
        opacity: 0.07,
        pointerEvents: 'none',
        zIndex: 0,
        filter: 'blur(40px)',
        transition: 'background 0.6s ease, opacity 0.6s ease',
      }}
    />
  );
}
