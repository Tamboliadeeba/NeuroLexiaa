/**
 * UnlockShop.tsx — Full Planet Shop
 *
 * 8 planet cards + 2 bonus-theme cards.
 * States: owned (check), affordable (Buy), too-expensive (dim + progress ring),
 *         active/in-use (glowing "In use" badge), preview (eye icon, 5 s revert).
 * On success: planet-reveal animation + celebrate mood + guide praise +
 *             AUTO-APPLY theme + guide says planet name and fun fact.
 * "Use" button lets owned planets switch theme any time.
 * Preview: unowned cards have an eye icon — previews theme for 5 s then reverts.
 * No emojis — hand-built SVG icons only.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { useChildStore } from '../../store/childStore';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { api } from '../../services/api';
import { StarIcon, CheckIcon } from '../common/icons';
import type { CharacterMood } from './characters/AstroSvg';
import { applyThemeClass } from '../../pages/child/ChildDashboard';

// ── Data ──────────────────────────────────────────────────────────────────────

interface ShopItem {
  key: string;
  type: 'planet' | 'theme';
  cost: number;
  nameKey: string;
  descKey: string;
  factKey: string;       // fun fact key for guide speech
}

/** All purchasable items in display order. */
const SHOP_ITEMS: ShopItem[] = [
  { key: 'mercury', type: 'planet', cost: 10,  nameKey: 'unlock_shop_planet_mercury', descKey: 'unlock_shop_desc_mercury', factKey: 'galaxy_map_fun_mercury' },
  { key: 'venus',   type: 'planet', cost: 30,  nameKey: 'unlock_shop_planet_venus',   descKey: 'unlock_shop_desc_venus',   factKey: 'galaxy_map_fun_venus'   },
  { key: 'earth',   type: 'planet', cost: 40,  nameKey: 'unlock_shop_planet_earth',   descKey: 'unlock_shop_desc_earth',   factKey: 'galaxy_map_fun_earth'   },
  { key: 'mars',    type: 'planet', cost: 60,  nameKey: 'unlock_shop_planet_mars',    descKey: 'unlock_shop_desc_mars',    factKey: 'galaxy_map_fun_mars'    },
  { key: 'jupiter', type: 'planet', cost: 80,  nameKey: 'unlock_shop_planet_jupiter', descKey: 'unlock_shop_desc_jupiter', factKey: 'galaxy_map_fun_jupiter' },
  { key: 'saturn',  type: 'planet', cost: 100, nameKey: 'unlock_shop_planet_saturn',  descKey: 'unlock_shop_desc_saturn',  factKey: 'galaxy_map_fun_saturn'  },
  { key: 'uranus',  type: 'planet', cost: 120, nameKey: 'unlock_shop_planet_uranus',  descKey: 'unlock_shop_desc_uranus',  factKey: 'galaxy_map_fun_uranus'  },
  { key: 'neptune', type: 'planet', cost: 140, nameKey: 'unlock_shop_planet_neptune', descKey: 'unlock_shop_desc_neptune', factKey: 'galaxy_map_fun_neptune' },
  { key: 'aurora',  type: 'theme',  cost: 80,  nameKey: 'unlock_shop_theme_aurora',   descKey: 'unlock_shop_desc_aurora',  factKey: 'unlock_shop_desc_aurora' },
  { key: 'void',    type: 'theme',  cost: 150, nameKey: 'unlock_shop_theme_void',     descKey: 'unlock_shop_desc_void',    factKey: 'unlock_shop_desc_void'   },
];

// ── Planet visual data ────────────────────────────────────────────────────────

interface PlanetStyle {
  /** Primary surface colour */
  surface: string;
  /** Highlight / rim light colour */
  highlight: string;
  /** Glow colour */
  glow: string;
  rings?: boolean;
  bands?: boolean;
}

const PLANET_STYLES: Record<string, PlanetStyle> = {
  mercury: { surface: '#7a6347', highlight: '#c4a882', glow: '#d4c4b0' },
  venus:   { surface: '#b8860b', highlight: '#e8d5a3', glow: '#ffe066' },
  earth:   { surface: '#1a5c3a', highlight: '#3a9e6a', glow: '#7ae8a0' },
  mars:    { surface: '#8b2500', highlight: '#e05c3a', glow: '#ff7050' },
  jupiter: { surface: '#7b5e2a', highlight: '#c8a870', glow: '#f4cc80', bands: true },
  saturn:  { surface: '#a08030', highlight: '#e4d5a0', glow: '#f8e090', rings: true },
  uranus:  { surface: '#2a7a8a', highlight: '#6ecfe0', glow: '#a0f0f8' },
  neptune: { surface: '#1a2a6c', highlight: '#3f67c8', glow: '#88a0ff' },
};

const THEME_SWATCHES: Record<string, { from: string; to: string; glow: string }> = {
  aurora: { from: '#030d18', to: '#00c87a', glow: '#00e5b0' },
  void:   { from: '#000000', to: '#2d0040', glow: '#cc44ff' },
};

// ── SVG planet orb ───────────────────────────────────────────────────────────

function PlanetOrb({ planetKey, size, glowing }: { planetKey: string; size: number; glowing: boolean }) {
  const s = PLANET_STYLES[planetKey];
  if (!s) return null;
  const shadow = glowing ? `0 0 ${size * 0.4}px ${s.glow}aa, 0 0 ${size * 0.9}px ${s.glow}33` : 'none';

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }} className={glowing ? 'nl-planet-reveal' : undefined}>
      {/* Main sphere */}
      <div
        style={{
          width: size, height: size,
          borderRadius: '50%',
          background: `radial-gradient(circle at 35% 35%, ${s.highlight}, ${s.surface})`,
          boxShadow: shadow,
          transition: 'box-shadow 0.6s ease',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Specular highlight */}
        <div aria-hidden="true" style={{
          position: 'absolute', top: '15%', left: '18%',
          width: '32%', height: '22%',
          borderRadius: '50%',
          background: 'rgba(255,255,255,0.28)',
          transform: 'rotate(-30deg)',
        }} />
        {/* Jupiter bands */}
        {s.bands && (<>
          <div aria-hidden="true" style={{ position: 'absolute', top: '38%', left: 0, right: 0, height: '14%', background: `${s.surface}88`, borderRadius: '2px' }} />
          <div aria-hidden="true" style={{ position: 'absolute', top: '60%', left: 0, right: 0, height: '10%', background: `${s.surface}66`, borderRadius: '2px' }} />
        </>)}
      </div>
      {/* Saturn ring */}
      {s.rings && (
        <svg aria-hidden="true"
          style={{ position: 'absolute', top: '52%', left: '-28%', width: '156%', height: '40%', pointerEvents: 'none' }}
          viewBox="0 0 156 40"
        >
          <ellipse cx="78" cy="20" rx="75" ry="11"
            fill="none"
            stroke={glowing ? `${s.glow}cc` : `${s.highlight}88`}
            strokeWidth="7"
          />
        </svg>
      )}
    </div>
  );
}

// ── Theme swatch preview ─────────────────────────────────────────────────────

function ThemeSwatch({ themeKey, size }: { themeKey: string; size: number }) {
  const s = THEME_SWATCHES[themeKey];
  if (!s) return null;
  return (
    <div style={{
      width: size, height: size,
      borderRadius: '0.8rem',
      background: `linear-gradient(135deg, ${s.from} 0%, ${s.to} 100%)`,
      boxShadow: `0 0 12px ${s.glow}66`,
      flexShrink: 0, overflow: 'hidden', position: 'relative',
    }}>
      <div aria-hidden="true" style={{
        position: 'absolute', width: '60%', height: '60%',
        top: '20%', left: '20%', borderRadius: '50%',
        background: `radial-gradient(circle, ${s.glow}44 0%, transparent 70%)`,
        filter: 'blur(6px)',
      }} />
    </div>
  );
}

// ── Colour swatch strip ───────────────────────────────────────────────────────

function ColourSwatchStrip({ themeKey }: { themeKey: string }) {
  const p = PLANET_STYLES[themeKey];
  const th = THEME_SWATCHES[themeKey];
  if (p) {
    return (
      <div style={{ display: 'flex', gap: '2px', height: '6px', borderRadius: '3px', overflow: 'hidden', width: '100%', maxWidth: '52px' }}>
        <div style={{ flex: 1, background: p.surface }} />
        <div style={{ flex: 1, background: p.highlight }} />
        <div style={{ flex: 1, background: p.glow }} />
      </div>
    );
  }
  if (th) {
    return (
      <div style={{ height: '6px', borderRadius: '3px', width: '100%', maxWidth: '52px', background: `linear-gradient(90deg, ${th.from}, ${th.to})` }} />
    );
  }
  return null;
}

// ── Progress ring (balance vs cost) ──────────────────────────────────────────

function ProgressRing({ value, max, size }: { value: number; max: number; size: number }) {
  const r = (size - 4) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(value / max, 1);
  const dash = pct * circ;
  return (
    <svg width={size} height={size} aria-hidden="true" style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-accent)" strokeWidth="3"
        strokeLinecap="round" strokeDasharray={`${dash} ${circ}`}
        style={{ transition: 'stroke-dasharray 0.4s ease' }}
      />
    </svg>
  );
}

// ── Animated number ───────────────────────────────────────────────────────────

function AnimatedNum({ value }: { value: number }) {
  return (
    <motion.span key={value} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
      {value}
    </motion.span>
  );
}

// ── Eye icon (preview) ────────────────────────────────────────────────────────

function EyeIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export interface UnlockShopProps {
  onMoodChange?: (mood: CharacterMood) => void;
}

export default function UnlockShop({ onMoodChange }: UnlockShopProps) {
  const { t, i18n } = useTranslation('child');
  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';

  const profile       = useChildStore((s) => s.profile);
  const addUnlock     = useChildStore((s) => s.addUnlock);
  const updatePoints  = useChildStore((s) => s.updatePoints);
  const setActiveTheme = useChildStore((s) => s.setActiveTheme);

  const { speak, cancel } = useSpeechSynthesis();

  const [confirming, setConfirming] = useState<ShopItem | null>(null);
  const [buying, setBuying] = useState(false);
  const [justUnlocked, setJustUnlocked] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryRef = useRef<ShopItem | null>(null);

  const balance     = profile?.points_balance ?? 0;
  const total       = profile?.total_points   ?? 0;
  const ownedKeys   = new Set((profile?.unlocks ?? []).map((u) => u.unlock_key));
  const activeTheme = profile?.active_theme ?? 'default';

  // Clean up preview timer on unmount
  useEffect(() => {
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, []);

  // ── Preview handler ───────────────────────────────────────────────────────

  const handlePreview = useCallback((item: ShopItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (ownedKeys.has(item.key)) return; // already owned — no preview needed

    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);

    const prevTheme = profile?.active_theme ?? 'default';
    setPreviewKey(item.key);
    applyThemeClass(item.key);

    previewTimerRef.current = setTimeout(() => {
      setPreviewKey(null);
      applyThemeClass(prevTheme);
    }, 5000);
  }, [ownedKeys, profile?.active_theme]);

  // ── Use theme handler ─────────────────────────────────────────────────────

  const handleUseTheme = useCallback(async (item: ShopItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (item.key === activeTheme) return; // already active

    applyThemeClass(item.key);
    setActiveTheme(item.key);

    const name = t(item.nameKey);
    const fact = t(item.factKey);
    speak(`${name}. ${fact}`, lang);

    try {
      await api.patch('/api/child/me', { active_theme: item.key });
    } catch {
      // Revert on failure
      applyThemeClass(activeTheme);
      setActiveTheme(activeTheme);
    }
  }, [activeTheme, setActiveTheme, t, speak, lang]);

  // ── Card tap handler ──────────────────────────────────────────────────────

  const handleCardTap = useCallback((item: ShopItem) => {
    const name = t(item.nameKey);
    const desc = t(item.descKey);
    speak(`${name}. ${desc}`, lang);
  }, [t, speak, lang]);

  // ── Buy flow ──────────────────────────────────────────────────────────────

  const handleBuyClick = useCallback((item: ShopItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const name = t(item.nameKey);
    speak(t('unlock_shop_guide_confirm', { name, cost: item.cost }), lang);
    setConfirming(item);
  }, [t, speak, lang]);

  async function doBuy(item: ShopItem) {
    if (buying) return;
    setBuying(true);
    retryRef.current = item;
    try {
      const res = await api.post('/api/child/unlocks', { unlock_key: item.key });
      const data = res.data as {
        points_balance: number;
        total_points: number;
        unlock: { id: string; unlock_type: 'planet' | 'theme'; unlock_key: string; unlocked_at: string };
      };
      addUnlock(data.unlock);
      updatePoints(data.total_points, data.points_balance);
      setJustUnlocked(item.key);
      onMoodChange?.('celebrate');

      // Auto-apply the newly unlocked theme
      applyThemeClass(item.key);
      setActiveTheme(item.key);
      try {
        await api.patch('/api/child/me', { active_theme: item.key });
      } catch {/* ignore — theme is set optimistically */}

      // Guide speaks name + fun fact
      const name = t(item.nameKey);
      const fact = t(item.factKey);
      speak(`${t('unlock_shop_guide_buy_success', { name })} ${fact}`, lang, { queue: true });
      window.setTimeout(() => setJustUnlocked(null), 2200);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 402 || status === 409) {
        speak(t('unlock_shop_guide_buy_fail'), lang);
      } else {
        window.setTimeout(() => {
          if (retryRef.current === item) doBuy(item);
        }, 2000);
      }
    } finally {
      setBuying(false);
      retryRef.current = null;
    }
    setConfirming(null);
  }

  const planets = SHOP_ITEMS.filter((i) => i.type === 'planet');
  const themes  = SHOP_ITEMS.filter((i) => i.type === 'theme');

  return (
    <section
      aria-label={t('unlock_shop_title')}
      style={{
        width: '100%',
        padding: '1.25rem 1rem',
        background: 'var(--panel-bg, rgba(13,16,53,0.55))',
        border: '1px solid var(--card-border, rgba(123,97,255,0.25))',
        borderRadius: '1.25rem',
      }}
    >
      {/* ── Header row with point counters ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h2 style={{ margin: 0, fontSize: 'clamp(0.95rem, 2.5vw, 1.05rem)', fontWeight: 700, color: 'var(--color-highlight)', letterSpacing: '0.05em' }}>
          {t('unlock_shop_title')}
        </h2>
        <div style={{ display: 'flex', gap: '0.6rem' }}>
          <PointPill value={balance} label={t('unlock_shop_points_to_spend')} color="#7bf1a8" />
          <PointPill value={total}   label={t('unlock_shop_total_points')}   color="#ffe066" />
        </div>
      </div>

      {/* ── Default theme card ── */}
      <SectionLabel label={t('unlock_shop_section_default')} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
        <DefaultCard activeTheme={activeTheme} onSelect={() => {
          if (activeTheme !== 'default') {
            applyThemeClass('default');
            setActiveTheme('default');
            api.patch('/api/child/me', { active_theme: 'default' }).catch(() => {});
            speak(t('unlock_shop_theme_default'), lang);
          }
        }} t={t} />
      </div>

      {/* ── Planets ── */}
      <SectionLabel label={t('unlock_shop_section_planets')} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        {planets.map((item) => (
          <ShopCard
            key={item.key}
            item={item}
            balance={balance}
            owned={ownedKeys.has(item.key)}
            active={activeTheme === item.key}
            glowing={justUnlocked === item.key}
            previewing={previewKey === item.key}
            buying={buying && confirming?.key === item.key}
            onTap={handleCardTap}
            onBuy={handleBuyClick}
            onPreview={handlePreview}
            onUse={handleUseTheme}
            t={t}
          />
        ))}
      </div>

      {/* ── Bonus Themes ── */}
      <SectionLabel label={t('unlock_shop_section_themes')} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
        {themes.map((item) => (
          <ShopCard
            key={item.key}
            item={item}
            balance={balance}
            owned={ownedKeys.has(item.key)}
            active={activeTheme === item.key}
            glowing={justUnlocked === item.key}
            previewing={previewKey === item.key}
            buying={buying && confirming?.key === item.key}
            onTap={handleCardTap}
            onBuy={handleBuyClick}
            onPreview={handlePreview}
            onUse={handleUseTheme}
            t={t}
          />
        ))}
      </div>

      {/* ── Confirm dialog ── */}
      <AnimatePresence>
        {confirming && (
          <ConfirmOverlay
            item={confirming}
            buying={buying}
            onYes={() => doBuy(confirming)}
            onNo={() => { setConfirming(null); cancel(); }}
            t={t}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

// ── Default card ──────────────────────────────────────────────────────────────

function DefaultCard({
  activeTheme, onSelect, t,
}: {
  activeTheme: string;
  onSelect: () => void;
  t: ReturnType<typeof useTranslation<'child'>>['t'];
}) {
  const isActive = activeTheme === 'default';
  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      aria-label={t('unlock_shop_theme_default')}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelect(); }}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem',
        padding: '0.85rem 0.75rem',
        background: isActive ? 'rgba(123,97,255,0.18)' : 'rgba(13,16,53,0.65)',
        border: `1.5px solid ${isActive ? 'rgba(123,255,160,0.5)' : 'rgba(123,97,255,0.3)'}`,
        borderRadius: '1rem',
        cursor: 'pointer',
        minWidth: '100px',
        maxWidth: '140px',
        outline: 'none',
        transition: 'background 0.2s, border-color 0.2s',
        boxShadow: isActive ? '0 0 16px rgba(123,97,255,0.25)' : 'none',
      }}
    >
      {/* Galaxy swirl icon */}
      <svg width={48} height={48} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="20" fill="#0d1035" />
        <circle cx="24" cy="24" r="20" fill="url(#gal-grad)" />
        <defs>
          <radialGradient id="gal-grad" cx="40%" cy="40%">
            <stop offset="0%" stopColor="#7b61ff" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#3a2880" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#0d1035" stopOpacity="1" />
          </radialGradient>
        </defs>
        <circle cx="14" cy="20" r="2" fill="rgba(255,255,255,0.5)" />
        <circle cx="30" cy="14" r="1.5" fill="rgba(255,255,255,0.4)" />
        <circle cx="34" cy="30" r="1" fill="rgba(255,255,255,0.5)" />
      </svg>
      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text)', textAlign: 'center' }}>
        {t('unlock_shop_theme_default')}
      </span>
      {isActive ? (
        <InUseBadge label={t('unlock_shop_in_use')} />
      ) : (
        <UseButton label={t('unlock_shop_use')} onClick={onSelect} disabled={false} />
      )}
    </div>
  );
}

// ── ShopCard ──────────────────────────────────────────────────────────────────

function ShopCard({
  item, balance, owned, active, glowing, previewing, buying,
  onTap, onBuy, onPreview, onUse, t,
}: {
  item: ShopItem;
  balance: number;
  owned: boolean;
  active: boolean;
  glowing: boolean;
  previewing: boolean;
  buying: boolean;
  onTap: (item: ShopItem) => void;
  onBuy: (item: ShopItem, e: React.MouseEvent) => void;
  onPreview: (item: ShopItem, e: React.MouseEvent) => void;
  onUse: (item: ShopItem, e: React.MouseEvent) => void;
  t: ReturnType<typeof useTranslation<'child'>>['t'];
}) {
  const affordable = balance >= item.cost;
  const name = t(item.nameKey);

  const borderColor = active
    ? 'rgba(123,255,160,0.6)'
    : owned
      ? 'rgba(123,255,160,0.35)'
      : affordable
        ? 'rgba(123,97,255,0.4)'
        : 'rgba(123,97,255,0.15)';

  return (
    <motion.div
      animate={glowing ? { boxShadow: ['0 0 0px transparent', '0 0 28px rgba(123,255,160,0.8)', '0 0 14px rgba(123,255,160,0.4)'] } : {}}
      transition={{ duration: 0.8 }}
      onClick={() => onTap(item)}
      role="button"
      tabIndex={0}
      aria-label={name}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onTap(item); }}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem',
        padding: '0.85rem 0.75rem',
        background: active ? 'rgba(123,255,160,0.06)' : 'rgba(13,16,53,0.65)',
        border: `1.5px solid ${borderColor}`,
        borderRadius: '1rem',
        cursor: 'pointer',
        minWidth: '100px',
        flex: '1 1 100px',
        maxWidth: '140px',
        opacity: owned ? 1 : affordable ? 1 : 0.6,
        transition: 'opacity 0.3s, border-color 0.3s, background 0.3s',
        position: 'relative',
        outline: 'none',
        boxShadow: active ? '0 0 18px rgba(123,255,160,0.25)' : previewing ? '0 0 14px rgba(200,200,255,0.3)' : 'none',
      }}
    >
      {/* Planet / theme visual */}
      {item.type === 'planet' ? (
        <PlanetOrb planetKey={item.key} size={52} glowing={owned || glowing || active} />
      ) : (
        <ThemeSwatch themeKey={item.key} size={52} />
      )}

      {/* Colour swatch strip */}
      <ColourSwatchStrip themeKey={item.key} />

      {/* Name */}
      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text)', letterSpacing: '0.03em', textAlign: 'center' }}>
        {name}
      </span>

      {/* State indicator */}
      {active ? (
        <InUseBadge label={t('unlock_shop_in_use')} />
      ) : owned ? (
        <UseButton label={t('unlock_shop_use')} onClick={(e) => onUse(item, e)} disabled={false} />
      ) : affordable ? (
        <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
          {/* Preview eye */}
          <button
            type="button"
            aria-label={t('unlock_shop_preview', { name })}
            onClick={(e) => onPreview(item, e)}
            style={{
              padding: '0.25rem', background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.15)', borderRadius: '50%',
              color: 'var(--color-muted)', cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center', minWidth: '28px', minHeight: '28px',
            }}
          >
            <EyeIcon />
          </button>
          <BuyButton cost={item.cost} disabled={buying} onClick={(e) => onBuy(item, e)} label={t('unlock_shop_buy')} />
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
          {/* Preview eye (too expensive but can still preview) */}
          <button
            type="button"
            aria-label={t('unlock_shop_preview', { name })}
            onClick={(e) => onPreview(item, e)}
            style={{
              padding: '0.25rem', background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.15)', borderRadius: '50%',
              color: 'var(--color-muted)', cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center', minWidth: '28px', minHeight: '28px',
            }}
          >
            <EyeIcon />
          </button>
          <TooExpensiveBadge balance={balance} cost={item.cost} label={t('unlock_shop_too_expensive')} />
        </div>
      )}
    </motion.div>
  );
}

// ── Small sub-components ──────────────────────────────────────────────────────

function SectionLabel({ label }: { label: string }) {
  return (
    <div style={{
      fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-muted)',
      letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: '0.5rem',
    }}>
      {label}
    </div>
  );
}

function PointPill({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div aria-label={`${label}: ${value}`} style={{
      display: 'flex', alignItems: 'center', gap: '0.25rem',
      padding: '0.2rem 0.55rem',
      background: 'rgba(13,16,53,0.7)',
      border: `1px solid ${color}44`,
      borderRadius: '2rem',
    }}>
      <StarIcon width={12} height={12} style={{ color, flexShrink: 0 }} />
      <span style={{ fontSize: '0.8rem', fontWeight: 700, color }}><AnimatedNum value={value} /></span>
      <span style={{ fontSize: '0.65rem', color: 'var(--color-muted)' }}>{label}</span>
    </div>
  );
}

function InUseBadge({ label }: { label: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.2rem',
      padding: '0.25rem 0.55rem',
      background: 'rgba(107,255,160,0.16)',
      border: '1.5px solid rgba(107,255,160,0.6)',
      borderRadius: '2rem', minHeight: '32px',
      boxShadow: '0 0 8px rgba(107,255,160,0.25)',
    }}>
      <CheckIcon width={11} height={11} style={{ color: '#7bf1a8', flexShrink: 0 }} />
      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#7bf1a8' }}>{label}</span>
    </div>
  );
}

function UseButton({ label, onClick, disabled }: { label: string; onClick: (e: React.MouseEvent) => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      style={{
        padding: '0.25rem 0.6rem',
        background: 'rgba(123,97,255,0.3)',
        border: '1.5px solid rgba(123,97,255,0.5)',
        borderRadius: '2rem',
        color: 'var(--color-text)',
        fontSize: '0.72rem',
        fontWeight: 700,
        cursor: disabled ? 'default' : 'pointer',
        minHeight: '32px',
        minWidth: '48px',
        transition: 'background 0.2s',
      }}
    >
      {label}
    </button>
  );
}

function BuyButton({ cost, disabled, onClick, label }: {
  cost: number; disabled: boolean;
  onClick: (e: React.MouseEvent) => void; label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`${label} — ${cost}`}
      style={{
        display: 'flex', alignItems: 'center', gap: '0.25rem',
        padding: '0.3rem 0.6rem',
        background: disabled ? 'rgba(123,97,255,0.15)' : 'rgba(123,97,255,0.55)',
        border: '1.5px solid rgba(123,97,255,0.6)',
        borderRadius: '2rem',
        color: 'var(--color-text)',
        fontSize: '0.72rem', fontWeight: 700,
        cursor: disabled ? 'default' : 'pointer',
        minHeight: '32px', minWidth: '44px',
        transition: 'background 0.2s',
      }}
    >
      <StarIcon width={10} height={10} style={{ color: '#ffe066', flexShrink: 0 }} />
      {cost}
      <span style={{ marginLeft: '0.1rem' }}>{label}</span>
    </button>
  );
}

function TooExpensiveBadge({ balance, cost, label }: { balance: number; cost: number; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', minHeight: '32px' }}>
      <ProgressRing value={balance} max={cost} size={26} />
      <span style={{ fontSize: '0.65rem', color: 'var(--color-muted)', fontWeight: 600 }}>{label}</span>
    </div>
  );
}

// ── Confirm overlay ───────────────────────────────────────────────────────────

function ConfirmOverlay({
  item, buying, onYes, onNo, t,
}: {
  item: ShopItem; buying: boolean;
  onYes: () => void; onNo: () => void;
  t: ReturnType<typeof useTranslation<'child'>>['t'];
}) {
  const name = t(item.nameKey);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.18 }}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(5,7,26,0.82)', backdropFilter: 'blur(6px)',
      }}
      onClick={onNo}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'rgba(13,16,53,0.97)',
          border: '1.5px solid rgba(123,97,255,0.45)',
          borderRadius: '1.5rem',
          padding: '2rem 2.5rem',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.5rem',
          maxWidth: '340px', width: '90vw',
        }}
      >
        <div style={{ marginBottom: '0.25rem' }}>
          {item.type === 'planet' ? (
            <PlanetOrb planetKey={item.key} size={72} glowing />
          ) : (
            <ThemeSwatch themeKey={item.key} size={72} />
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <StarIcon width={18} height={18} style={{ color: '#ffe066' }} />
          <span style={{ fontSize: '1.5rem', fontWeight: 700, color: '#ffe066' }}>{item.cost}</span>
          <span style={{ fontSize: '0.85rem', color: 'var(--color-muted)', marginLeft: '0.2rem' }}>{name}</span>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <ConfirmBtn label={t('unlock_shop_confirm_yes')} color="#7bf1a8" border="rgba(107,255,160,0.5)" disabled={buying} onClick={onYes} icon={<CheckSvg />} />
          <ConfirmBtn label={t('unlock_shop_confirm_no')}  color="#ff6b6b" border="rgba(255,107,107,0.4)" disabled={buying} onClick={onNo}  icon={<CrossSvg />} />
        </div>
      </div>
    </motion.div>
  );
}

function ConfirmBtn({ label, color, border, disabled, onClick, icon }: {
  label: string; color: string; border: string; disabled: boolean;
  onClick: () => void; icon: React.ReactNode;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-label={label} style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem',
      padding: '0.9rem 1.5rem',
      background: `${color}18`, border: `2px solid ${border}`, borderRadius: '1rem',
      color, fontWeight: 700, fontSize: '1rem',
      cursor: disabled ? 'default' : 'pointer',
      minWidth: '80px', minHeight: '72px',
      transition: 'background 0.15s',
    }}>
      {icon}
      {label}
    </button>
  );
}

function CheckSvg() {
  return (
    <svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke="#7bf1a8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CrossSvg() {
  return (
    <svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke="#ff6b6b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
