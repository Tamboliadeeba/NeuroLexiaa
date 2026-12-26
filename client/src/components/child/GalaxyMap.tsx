/**
 * GalaxyMap.tsx — Phase 13
 *
 * Owned planets = glowing CSS-gradient orbs with slow orbit drift around a small sun.
 * Unowned planets = dim silhouettes with cost shown.
 * Tapping an owned planet makes the guide say its name and a fun fact.
 * No emojis — hand-built SVG only.
 */

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StarIcon } from '../common/icons';

// ── Planet definitions ────────────────────────────────────────────────────────

interface PlanetDef {
  key: string;
  nameKeyEn: string;
  nameKeyHi: string;
  funFactKey: string;
  color: string;
  glow: string;
  cost: number;
  size: number;
  rings?: boolean;
  /** Orbit angle offset 0–360 so planets don't all start at same point */
  orbitOffset: number;
  /** Orbit period in seconds — varied so they drift differently */
  orbitPeriod: number;
  /** How far from the sun centre (%) */
  orbitRadius: number;
}

const PLANETS: PlanetDef[] = [
  {
    key: 'mercury', nameKeyEn: 'unlock_shop_planet_mercury', nameKeyHi: 'unlock_shop_planet_mercury',
    funFactKey: 'galaxy_map_fun_mercury',
    color: '#b5a99a', glow: '#d4c4b0',
    cost: 10, size: 38,
    orbitOffset: 0, orbitPeriod: 22, orbitRadius: 18,
  },
  {
    key: 'venus', nameKeyEn: 'unlock_shop_planet_venus', nameKeyHi: 'unlock_shop_planet_venus',
    funFactKey: 'galaxy_map_fun_venus',
    color: '#e8c87a', glow: '#ffe066',
    cost: 30, size: 46,
    orbitOffset: 90, orbitPeriod: 30, orbitRadius: 28,
  },
  {
    key: 'mars', nameKeyEn: 'unlock_shop_planet_mars', nameKeyHi: 'unlock_shop_planet_mars',
    funFactKey: 'galaxy_map_fun_mars',
    color: '#c1440e', glow: '#ff6b3a',
    cost: 60, size: 42,
    orbitOffset: 190, orbitPeriod: 38, orbitRadius: 38,
  },
  {
    key: 'saturn', nameKeyEn: 'unlock_shop_planet_saturn', nameKeyHi: 'unlock_shop_planet_saturn',
    funFactKey: 'galaxy_map_fun_saturn',
    color: '#c8a96e', glow: '#ffe0a0',
    cost: 100, size: 52, rings: true,
    orbitOffset: 270, orbitPeriod: 50, orbitRadius: 48,
  },
];

// ── Sun SVG ───────────────────────────────────────────────────────────────────

function SunOrb() {
  return (
    <div
      aria-hidden="true"
      style={{
        width: 36,
        height: 36,
        borderRadius: '50%',
        background: 'radial-gradient(circle at 40% 35%, #fff9c4, #ffe066 40%, #ff8c00 80%)',
        boxShadow: '0 0 18px #ffe06688, 0 0 36px #ff8c0044',
        flexShrink: 0,
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      }}
    />
  );
}

// ── Planet orb ────────────────────────────────────────────────────────────────

function PlanetOrb({ p, owned }: { p: PlanetDef; owned: boolean }) {
  return (
    <div style={{ position: 'relative', width: p.size, height: p.size, flexShrink: 0 }}>
      <div
        style={{
          width: p.size,
          height: p.size,
          borderRadius: '50%',
          background: owned
            ? `radial-gradient(circle at 35% 35%, ${p.glow}, ${p.color})`
            : `radial-gradient(circle at 35% 35%, ${p.color}55, ${p.color}22)`,
          boxShadow: owned ? `0 0 ${p.size * 0.5}px ${p.glow}66, 0 0 ${p.size}px ${p.glow}22` : 'none',
          transition: 'box-shadow 0.5s ease',
          filter: owned ? 'none' : 'grayscale(70%) brightness(0.5)',
        }}
      >
        {/* Highlight glint */}
        {owned && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute', top: '16%', left: '20%',
              width: '28%', height: '18%',
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.32)',
              transform: 'rotate(-30deg)',
            }}
          />
        )}
      </div>
      {/* Saturn ring */}
      {p.rings && (
        <svg
          aria-hidden="true"
          style={{ position: 'absolute', top: '52%', left: '-30%', width: '160%', height: '42%', pointerEvents: 'none' }}
          viewBox="0 0 160 42"
        >
          <ellipse cx="80" cy="21" rx="77" ry="12"
            fill="none"
            stroke={owned ? `${p.glow}bb` : `${p.color}44`}
            strokeWidth="7"
          />
        </svg>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface GalaxyMapProps {
  ownedKeys: string[];
  onSpeak?: (text: string) => void;
}

export default function GalaxyMap({ ownedKeys, onSpeak }: GalaxyMapProps) {
  const { t, i18n } = useTranslation('child');
  const isHi = i18n.language === 'hi';

  const handlePlanetTap = useCallback((p: PlanetDef, owned: boolean) => {
    if (!owned || !onSpeak) return;
    const name = t(p.nameKeyEn);
    const fact = t(p.funFactKey);
    onSpeak(`${name}. ${fact}`);
  }, [t, onSpeak]);

  return (
    <section aria-label={t('galaxy_map_title')} style={{ width: '100%' }}>
      {/* Heading */}
      <h2
        style={{
          fontSize: 'clamp(0.95rem, 2.5vw, 1.1rem)',
          fontWeight: 700,
          color: 'var(--color-highlight)',
          margin: '0 0 1rem',
          letterSpacing: '0.06em',
          textAlign: 'center',
        }}
      >
        {t('galaxy_map_title')}
      </h2>

      {/* Orbit field */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          minHeight: '200px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Sun at centre */}
        <SunOrb />

        {/* Orbit rings (decorative) */}
        {PLANETS.map((p) => (
          <div
            key={`ring-${p.key}`}
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width:  `${p.orbitRadius * 2 + p.size}px`,
              height: `${(p.orbitRadius * 2 + p.size) * 0.4}px`,
              borderRadius: '50%',
              border: `1px solid rgba(123,97,255,${ownedKeys.includes(p.key) ? '0.2' : '0.08'})`,
              pointerEvents: 'none',
            }}
          />
        ))}

        {/* Planets orbiting */}
        {PLANETS.map((p) => {
          const owned = ownedKeys.includes(p.key);
          const label = t(p.nameKeyEn);
          return (
            <div
              key={p.key}
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: 0,
                height: 0,
                animationName: 'nl-map-orbit',
                animationDuration: `${p.orbitPeriod}s`,
                animationTimingFunction: 'linear',
                animationIterationCount: 'infinite',
                animationDelay: `${-(p.orbitOffset / 360) * p.orbitPeriod}s`,
              }}
            >
              <button
                type="button"
                onClick={() => handlePlanetTap(p, owned)}
                aria-label={`${label}: ${owned ? t('galaxy_map_owned') : t('galaxy_map_cost', { cost: p.cost })}`}
                disabled={!owned}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: owned ? 'pointer' : 'default',
                  padding: '5px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.2rem',
                  transform: `translateX(${p.orbitRadius}px) translateX(-${Math.max(p.size, 48) / 2}px) translateY(-${Math.max(p.size, 48) / 2}px)`,
                  minWidth: `${Math.max(p.size + 10, 48)}px`,
                  minHeight: `${Math.max(p.size + 10, 48)}px`,
                  justifyContent: 'center',
                }}
              >
                <PlanetOrb p={p} owned={owned} />
                {/* Label */}
                <span
                  style={{
                    fontSize: '0.65rem',
                    color: owned ? 'var(--color-text)' : 'var(--color-muted)',
                    fontWeight: 700,
                    letterSpacing: '0.02em',
                    whiteSpace: 'nowrap',
                  }}
                  lang={isHi ? 'hi' : undefined}
                >
                  {label}
                </span>
                {/* Cost / owned indicator */}
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.15rem',
                    fontSize: '0.62rem',
                    color: owned ? 'var(--color-highlight)' : 'var(--color-muted)',
                    fontWeight: 600,
                  }}
                >
                  <StarIcon width={8} height={8} style={{ color: owned ? 'var(--color-highlight)' : 'var(--color-muted)', flexShrink: 0 }} />
                  {owned ? (
                    <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : p.cost}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Fallback row for reduced-motion / mobile where orbit animation may be off */}
      <noscript>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'center' }}>
          {PLANETS.map((p) => {
            const owned = ownedKeys.includes(p.key);
            return (
              <div key={p.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', opacity: owned ? 1 : 0.4 }}>
                <PlanetOrb p={p} owned={owned} />
                <span style={{ fontSize: '0.72rem', color: 'var(--color-text)', fontWeight: 700 }}>{t(p.nameKeyEn)}</span>
              </div>
            );
          })}
        </div>
      </noscript>
    </section>
  );
}
