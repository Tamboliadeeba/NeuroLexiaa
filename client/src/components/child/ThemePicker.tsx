/**
 * ThemePicker.tsx — Phase 13
 *
 * SVG palette icon opens a row of theme swatches: Default, Aurora (if owned), Void (if owned).
 * Unowned swatches show a lock icon.
 * Selecting applies the CSS class to <body>, saves via PATCH /api/child/me, and updates the store.
 * No emojis — SVG icons only.
 */

import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useChildStore } from '../../store/childStore';
import { api } from '../../services/api';
import { PaletteIcon, LockIcon } from '../common/icons';

const THEMES: Array<{ key: string; labelKey: string; from: string; to: string; border: string }> = [
  { key: 'default', labelKey: 'unlock_shop_theme_default', from: '#05071a',  to: '#0d1035', border: 'rgba(123,97,255,0.4)' },
  { key: 'mercury', labelKey: 'unlock_shop_planet_mercury', from: '#0e0c0a', to: '#2e2a26', border: 'rgba(184,160,144,0.4)' },
  { key: 'venus',   labelKey: 'unlock_shop_planet_venus',   from: '#130d02', to: '#3a2e08', border: 'rgba(232,168,32,0.4)' },
  { key: 'earth',   labelKey: 'unlock_shop_planet_earth',   from: '#040f08', to: '#143022', border: 'rgba(45,158,90,0.4)' },
  { key: 'mars',    labelKey: 'unlock_shop_planet_mars',    from: '#130500', to: '#3a1a08', border: 'rgba(192,64,32,0.4)' },
  { key: 'jupiter', labelKey: 'unlock_shop_planet_jupiter', from: '#120e04', to: '#342808', border: 'rgba(200,132,42,0.4)' },
  { key: 'saturn',  labelKey: 'unlock_shop_planet_saturn',  from: '#110e02', to: '#322c06', border: 'rgba(200,168,56,0.4)' },
  { key: 'uranus',  labelKey: 'unlock_shop_planet_uranus',  from: '#020d10', to: '#0e2e36', border: 'rgba(72,200,216,0.4)' },
  { key: 'neptune', labelKey: 'unlock_shop_planet_neptune', from: '#02040f', to: '#101840', border: 'rgba(56,88,216,0.4)' },
  { key: 'aurora',  labelKey: 'unlock_shop_theme_aurora',   from: '#030d18', to: '#00c87a', border: 'rgba(0,229,176,0.5)' },
  { key: 'void',    labelKey: 'unlock_shop_theme_void',     from: '#000000', to: '#2d0040', border: 'rgba(204,68,255,0.5)' },
];

/** Apply the theme CSS class to <body> and remove others. */
function applyTheme(theme: string) {
  const ALL = ['theme-mercury','theme-venus','theme-earth','theme-mars','theme-jupiter','theme-saturn','theme-uranus','theme-neptune','theme-aurora','theme-void'];
  document.body.classList.remove(...ALL);
  if (theme && theme !== 'default') document.body.classList.add(`theme-${theme}`);
}

export default function ThemePicker() {
  const { t } = useTranslation('child');
  const profile       = useChildStore((s) => s.profile);
  const setActiveTheme = useChildStore((s) => s.setActiveTheme);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeTheme = profile?.active_theme ?? 'default';
  // All unlocked keys (planets + themes) — any of them can be used as active_theme
  const ownedThemeKeys = new Set(
    (profile?.unlocks ?? []).map((u) => u.unlock_key),
  );

  const handleSelect = useCallback(async (themeKey: string) => {
    if (saving) return;
    if (themeKey !== 'default' && !ownedThemeKeys.has(themeKey)) return;
    if (themeKey === activeTheme) { setOpen(false); return; }

    // Apply immediately for snappy feel
    applyTheme(themeKey);
    setActiveTheme(themeKey);
    setOpen(false);

    setSaving(true);
    try {
      await api.patch('/api/child/me', { active_theme: themeKey });
    } catch {
      // Revert on failure
      applyTheme(activeTheme);
      setActiveTheme(activeTheme);
    } finally {
      setSaving(false);
    }
  }, [saving, ownedThemeKeys, activeTheme, setActiveTheme]);

  return (
    <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      {/* Palette button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t('theme_picker_title')}
        aria-expanded={open}
        style={{
          minWidth: '48px',
          minHeight: '48px',
          padding: '0.3rem 0.6rem',
          background: 'rgba(123,97,255,0.12)',
          border: '1px solid rgba(123,97,255,0.3)',
          borderRadius: '0.6rem',
          color: 'var(--color-text)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <PaletteIcon width={18} height={18} />
      </button>

      {/* Swatch row — floats below the button */}
      {open && (
        <div
          role="dialog"
          aria-label={t('theme_picker_title')}
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            display: 'flex',
            gap: '0.5rem',
            padding: '0.7rem',
            background: 'rgba(13,16,53,0.97)',
            border: '1.5px solid rgba(123,97,255,0.35)',
            borderRadius: '1rem',
            backdropFilter: 'blur(8px)',
            zIndex: 50,
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          }}
        >
          {THEMES.map((th) => {
            const owned = th.key === 'default' || ownedThemeKeys.has(th.key);
            const active = th.key === activeTheme;
            const label = t(th.labelKey);
            return (
              <button
                key={th.key}
                type="button"
                onClick={() => handleSelect(th.key)}
                disabled={!owned || saving}
                aria-label={owned ? label : `${label} — ${t('theme_picker_lock')}`}
                aria-pressed={active}
                title={label}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.3rem',
                  background: 'none',
                  border: `2px solid ${active ? th.border : 'transparent'}`,
                  borderRadius: '0.75rem',
                  padding: '0.35rem',
                  cursor: owned && !saving ? 'pointer' : 'default',
                  opacity: owned ? 1 : 0.45,
                  transition: 'border-color 0.2s, opacity 0.2s',
                  minWidth: '56px',
                  minHeight: '56px',
                }}
              >
                {/* Swatch preview */}
                <div
                  aria-hidden="true"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '0.55rem',
                    background: `linear-gradient(135deg, ${th.from} 0%, ${th.to} 100%)`,
                    position: 'relative',
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  {!owned && (
                    <div
                      style={{
                        position: 'absolute', inset: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: 'rgba(0,0,0,0.4)',
                      }}
                    >
                      <LockIcon width={14} height={14} style={{ color: 'rgba(255,255,255,0.7)' }} />
                    </div>
                  )}
                </div>
                {/* Label */}
                <span style={{ fontSize: '0.6rem', color: active ? 'var(--color-text)' : 'var(--color-muted)', fontWeight: active ? 700 : 500, whiteSpace: 'nowrap' }}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
