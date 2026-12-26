/**
 * ChildDashboard.tsx
 *
 * Grid layout:
 *   Row 1: Trip to Space | Echo Galaxy         (2 equal square cards)
 *   Row 2: Astrotales    | Word Orbit          (2 equal square cards)
 *   Row 3: Math Mission  (full-width bar)
 *
 * Top bar: [Planet badge + child name] | [point counters + Star Vault]
 *          | [Shop] [Sounds] [Change Guide] [Log Out]
 *
 * Changes vs previous version:
 *  - Gear/settings icon REMOVED; replaced by LogoutIcon
 *  - Logout: cancel TTS, stop audio, clear child session, best-effort server
 *    call, navigate /child/login with replace (back button cannot re-enter)
 *  - Sounds on/off toggle moved here as a speaker icon (persisted via soundService)
 *  - ThemePicker removed from bar (now inside Shop via UnlockShopPage)
 *  - Planet badge (mini-SVG of active theme) next to child name; tap opens shop
 *  - applyThemeClass handles all 10 theme classes
 */

import { useEffect, useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { StarBackground } from '../../components/common';
import CharacterGuide from '../../components/common/CharacterGuide';
import { useChildStore } from '../../store/childStore';
import { useAuthStore } from '../../store/authStore';
import { useGameStore } from '../../store/gameStore';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { api } from '../../services/api';
import { LogoutIcon, SpeakerIcon } from '../../components/common/icons';
import GameCard, { type GameCardVariant } from '../../components/child/GameCard';
import StarVault from '../../components/child/StarVault';
import { isSoundEnabled, setSoundEnabled } from '../../services/soundService';

// Games in display order — variant drives illustration + colour identity
const GAMES: { variant: GameCardVariant; nameKey: string; descKey: string; route: string; gameType: string; wide?: boolean }[] = [
  { variant: 'trip',  nameKey: 'game_card_trip',   descKey: 'game_card_trip_desc',   route: '/child/games/trip-to-space', gameType: 'trip_to_space' },
  { variant: 'echo',  nameKey: 'game_card_echo',   descKey: 'game_card_echo_desc',   route: '/child/games/echo-galaxy',   gameType: 'echo_galaxy'  },
  { variant: 'astro', nameKey: 'game_card_astro',  descKey: 'game_card_astro_desc',  route: '/child/games/astrotales',    gameType: 'astrotales'   },
  { variant: 'orbit', nameKey: 'game_card_orbit',  descKey: 'game_card_orbit_desc',  route: '/child/games/word-orbit',    gameType: 'word_orbit'   },
  { variant: 'math',  nameKey: 'game_card_math',   descKey: 'game_card_math_desc',   route: '/child/games/math-mission',  gameType: 'math_mission', wide: true },
];

/** All theme CSS class names — used to remove old class before applying new. */
const ALL_THEME_CLASSES = [
  'theme-mercury', 'theme-venus', 'theme-earth', 'theme-mars',
  'theme-jupiter', 'theme-saturn', 'theme-uranus', 'theme-neptune',
  'theme-aurora', 'theme-void',
];

/** Apply the active_theme CSS class to <body>. */
export function applyThemeClass(theme: string) {
  document.body.classList.remove(...ALL_THEME_CLASSES);
  if (theme && theme !== 'default') {
    document.body.classList.add(`theme-${theme}`);
  }
}

/**
 * Tiny planet silhouette SVG for the top-bar badge.
 * Renders a simple circle (or circle+ring for saturn) in the theme accent colour.
 */
function PlanetBadgeSvg({ theme }: { theme: string }) {
  if (theme === 'default') {
    // Galaxy default: small star polygon
    return (
      <svg width={18} height={18} viewBox="0 0 24 24" fill="var(--color-highlight)" aria-hidden="true">
        <polygon points="12,2 14.9,8.3 22,9.3 17,14.1 18.2,21 12,17.8 5.8,21 7,14.1 2,9.3 9.1,8.3" />
      </svg>
    );
  }
  if (theme === 'saturn') {
    return (
      <svg width={20} height={14} viewBox="0 0 20 14" fill="none" aria-hidden="true">
        <circle cx="10" cy="7" r="5" fill="var(--theme-accent)" opacity="0.9" />
        <ellipse cx="10" cy="7" rx="9.5" ry="3.2" stroke="var(--theme-accent-2)" strokeWidth="1.5" fill="none" opacity="0.8" />
      </svg>
    );
  }
  if (theme === 'jupiter') {
    return (
      <svg width={18} height={18} viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="8" fill="var(--theme-accent)" opacity="0.9" />
        <line x1="1.5" y1="8" x2="16.5" y2="8" stroke="var(--theme-accent-2)" strokeWidth="1.2" opacity="0.6" />
        <line x1="2" y1="11" x2="16" y2="11" stroke="var(--theme-accent-2)" strokeWidth="0.8" opacity="0.4" />
      </svg>
    );
  }
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="var(--theme-accent)" opacity="0.9" />
      <circle cx="5.5" cy="5.5" r="2" fill="rgba(255,255,255,0.25)" />
    </svg>
  );
}

export default function ChildDashboard() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const setProfile = useChildStore((s) => s.setProfile);
  const clearProfile = useChildStore((s) => s.clearProfile);
  const { childToken, logoutChild } = useAuthStore();
  const { setLastSpokenLine } = useGameStore();
  const { speak, cancel: cancelSpeech } = useSpeechSynthesis();

  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';
  const hasSpokenIntro = useRef(false);
  const [soundsOn, setSoundsOn] = useState(isSoundEnabled);

  // Load profile on mount if not yet loaded
  useEffect(() => {
    if (!childToken) { navigate('/', { replace: true }); return; }
    if (profile) {
      applyThemeClass(profile.active_theme ?? 'default');
      return;
    }
    api.get('/api/child/me')
      .then((r) => {
        const d = r.data;
        setProfile({
          id: d.id,
          name: d.name,
          character_id: d.character_id ?? null,
          character_model_key: d.character?.model_key ?? null,
          preferred_language: d.preferred_language ?? 'en',
          preferred_font: d.preferred_font ?? 'opendyslexic',
          total_points: d.total_points ?? 0,
          points_balance: d.points_balance ?? 0,
          total_stars: d.total_stars ?? 0,
          active_theme: d.active_theme ?? 'default',
          unlocks: d.unlocks ?? [],
          child_game_progress: d.game_progress ?? [],
        });
        applyThemeClass(d.active_theme ?? 'default');
        if (d.preferred_language && d.preferred_language !== i18n.language) {
          i18n.changeLanguage(d.preferred_language);
        }
      })
      .catch(() => navigate('/', { replace: true }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childToken]);

  // If no character selected, redirect to character select
  useEffect(() => {
    if (profile && !profile.character_id) {
      navigate('/child/character');
    }
  }, [profile, navigate]);

  // Speak intro once after profile loads
  useEffect(() => {
    if (!profile || hasSpokenIntro.current) return;
    hasSpokenIntro.current = true;
    const introLine = t('dashboard_guide_intro', { name: profile.name });
    setLastSpokenLine(introLine);
  }, [profile, t, setLastSpokenLine]);

  const handleGameActivate = useCallback((name: string, desc: string) => {
    const line = `${name}. ${desc}`;
    setLastSpokenLine(line);
    speak(line, lang);
  }, [lang, speak, setLastSpokenLine]);

  /** Full logout: cancel TTS, clear child state, reset theme, best-effort server call, navigate to landing page. */
  function handleLogout() {
    cancelSpeech();
    clearProfile();
    logoutChild();
    applyThemeClass('default');
    // Best-effort — never block navigation on this
    api.post('/api/auth/child/logout').catch(() => {/* ignore */});
    // Navigate to the root landing page ("/" — Child Portal + Parent Portal buttons),
    // not to the child login. replace: true so Back cannot re-enter the child portal.
    navigate('/', { replace: true });
  }

  function handleSoundsToggle() {
    const next = !soundsOn;
    setSoundsOn(next);
    setSoundEnabled(next);
  }

  const activeTheme = profile?.active_theme ?? 'default';
  const guideFullMessage = profile ? t('dashboard_guide_intro', { name: profile.name }) : '';
  const guideBubble = profile ? t('dashboard_bubble', { name: profile.name }) : '';

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: '5rem 1.5rem 4rem',
        position: 'relative',
      }}
    >
      <StarBackground intensity="calm" />

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: '56px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 1rem',
          zIndex: 20,
          background: 'rgba(13,16,53,0.85)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid var(--card-border, rgba(123,97,255,0.2))',
        }}
      >
        {/* Left: planet badge + child name — tap opens shop */}
        <button
          type="button"
          onClick={() => navigate('/child/shop')}
          aria-label={t('shop_button_label')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            padding: '0.3rem 0.5rem',
            borderRadius: '0.5rem',
            maxWidth: '32%',
          }}
        >
          <PlanetBadgeSvg theme={activeTheme} />
          <span
            style={{
              fontWeight: 700,
              fontSize: '1rem',
              color: 'var(--color-text)',
              letterSpacing: '0.04em',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {profile?.name ?? ''}
          </span>
        </button>

        {/* Centre: point counters + Star Vault */}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <PointBadge
            value={profile?.total_points ?? 0}
            label={t('total_points_label')}
            color="#ffe066"
          />
          <PointBadge
            value={profile?.points_balance ?? 0}
            label={t('balance_label')}
            color="#7bf1a8"
          />
          <StarVault />
        </div>

        {/* Right: Shop + Sounds toggle + Change Guide + Log Out */}
        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          {/* Shop button */}
          <button
            type="button"
            onClick={() => navigate('/child/shop')}
            aria-label={t('shop_button_label')}
            title={t('shop_button_label')}
            style={topBarBtnStyle}
          >
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
          </button>

          {/* Sounds toggle */}
          <button
            type="button"
            onClick={handleSoundsToggle}
            aria-label={soundsOn ? t('sounds_on_label') : t('sounds_off_label')}
            aria-pressed={soundsOn}
            title={soundsOn ? t('sounds_on_label') : t('sounds_off_label')}
            style={{
              ...topBarBtnStyle,
              opacity: soundsOn ? 1 : 0.5,
            }}
          >
            {soundsOn ? (
              <SpeakerIcon width={18} height={18} />
            ) : (
              /* Speaker-off: speaker outline + diagonal line */
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            )}
          </button>

          {/* Change Guide */}
          <button
            type="button"
            onClick={() => navigate('/child/character')}
            aria-label={t('top_bar_change_guide')}
            title={t('top_bar_change_guide')}
            style={topBarBtnStyle}
          >
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="9" cy="8" r="3" />
              <path d="M3 20c0-4 2.7-6 6-6" />
              <circle cx="17" cy="12" r="3" />
              <path d="M11 24c0-4 2.7-6 6-6" />
            </svg>
          </button>

          {/* Log out */}
          <button
            type="button"
            onClick={handleLogout}
            aria-label={t('logout')}
            title={t('logout')}
            onFocus={() => speak(t('logout'), lang)}
            onMouseEnter={() => speak(t('logout'), lang)}
            style={topBarBtnStyle}
          >
            <LogoutIcon width={18} height={18} />
          </button>
        </div>
      </div>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '2.5rem',
          maxWidth: '900px',
          width: '100%',
          position: 'relative',
          zIndex: 2,
        }}
      >
        {/* Guide */}
        {profile?.character_model_key && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <CharacterGuide
              characterKey={profile.character_model_key}
              fallbackSvg={null}
              message={guideFullMessage}
              bubbleText={guideBubble}
              lang={lang}
              autoSpeak
              size={160}
            />
          </motion.div>
        )}

        {/* ── Game grid ────────────────────────────────────────────────
            Desktop/tablet: 2-col grid, Math Mission spans both columns.
            Mobile: single column via CSS media query injected inline.
        ──────────────────────────────────────────────────────────────── */}
        <motion.section
          aria-label={t('games_section_label')}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15 }}
          style={{ width: '100%' }}
        >
          <style>{`
            .nl-game-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 1.5rem;
              width: 100%;
            }
            .nl-game-grid__wide {
              grid-column: 1 / -1;
            }
            @media (max-width: 540px) {
              .nl-game-grid {
                grid-template-columns: 1fr;
                gap: 1.25rem;
              }
              .nl-game-grid__wide {
                grid-column: 1;
              }
            }
          `}</style>
          <div className="nl-game-grid">
            {GAMES.map((game) => {
              const prog = profile?.child_game_progress?.find(
                (p) => p.game_type === game.gameType,
              );
              const level = prog?.current_level ?? 1;
              return (
                <div
                  key={game.route}
                  className={game.wide ? 'nl-game-grid__wide' : undefined}
                >
                  <GameCard
                    variant={game.variant}
                    nameKey={game.nameKey}
                    descKey={game.descKey}
                    route={game.route}
                    wide={game.wide}
                    level={level}
                    onActivate={handleGameActivate}
                    onClick={() => navigate(game.route)}
                  />
                </div>
              );
            })}
          </div>
        </motion.section>
      </div>
    </div>
  );
}

// ── Small helpers ──────────────────────────────────────────────────────────────

const topBarBtnStyle: React.CSSProperties = {
  minHeight: '48px',
  minWidth: '48px',
  padding: '0.3rem 0.6rem',
  background: 'rgba(123,97,255,0.12)',
  border: '1px solid var(--card-border, rgba(123,97,255,0.3))',
  borderRadius: '0.6rem',
  color: 'var(--color-text)',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.3rem',
};

function PointBadge({
  value,
  label,
  color,
}: {
  value: number;
  label: string;
  color: string;
}) {
  return (
    <div
      aria-label={`${label}: ${value}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.3rem',
        padding: '0.25rem 0.6rem',
        background: 'rgba(13,16,53,0.7)',
        border: `1px solid ${color}44`,
        borderRadius: '2rem',
      }}
    >
      <svg width={14} height={14} viewBox="0 0 24 24" fill={color} aria-hidden="true">
        <polygon points="12,2 14.9,8.3 22,9.3 17,14.1 18.2,21 12,17.8 5.8,21 7,14.1 2,9.3 9.1,8.3" />
      </svg>
      <span
        style={{
          fontSize: '0.85rem',
          fontWeight: 700,
          color,
          letterSpacing: '0.03em',
        }}
      >
        {value}
      </span>
    </div>
  );
}
