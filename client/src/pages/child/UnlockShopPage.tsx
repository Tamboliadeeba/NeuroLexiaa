/**
 * UnlockShopPage.tsx — /child/shop
 *
 * Standalone page: StarBackground + top bar (points + back button) +
 * CharacterGuide + UnlockShop component.
 * Guide speaks welcome on mount. Theme applied from store.
 * Speech is cancelled automatically on route change via useSpeechSynthesis.
 */

import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { StarBackground } from '../../components/common';
import CharacterGuide from '../../components/common/CharacterGuide';
import UnlockShop from '../../components/child/UnlockShop';
import { useChildStore } from '../../store/childStore';
import { useAuthStore } from '../../store/authStore';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { useGameStore } from '../../store/gameStore';
import { StarIcon } from '../../components/common/icons';

/** SVG back arrow — no emoji */
function BackArrow() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <path d="M14 5L8 11L14 17" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Compact point badge used in the top bar */
function PointBadge({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div
      aria-label={`${label}: ${value}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.25rem',
        padding: '0.22rem 0.6rem',
        background: 'rgba(13,16,53,0.55)',
        border: `1px solid ${color}44`,
        borderRadius: '2rem',
        fontSize: '0.78rem',
        fontWeight: 700,
        color,
        whiteSpace: 'nowrap',
      }}
    >
      <StarIcon width={13} height={13} style={{ color, flexShrink: 0 }} />
      <span>{value}</span>
      <span style={{ fontSize: '0.65rem', color: `${color}aa`, fontWeight: 600 }}>{label}</span>
    </div>
  );
}

export default function UnlockShopPage() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const { childToken } = useAuthStore();
  const { setLastSpokenLine } = useGameStore();
  const { speak } = useSpeechSynthesis();

  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';
  const hasSpokenIntro = useRef(false);

  // Redirect if not logged in
  useEffect(() => {
    if (!childToken) navigate('/', { replace: true });
  }, [childToken, navigate]);

  // Speak welcome on mount
  useEffect(() => {
    if (!profile || hasSpokenIntro.current) return;
    hasSpokenIntro.current = true;
    const line = t('shop_guide_welcome');
    setLastSpokenLine(line);
    speak(line, lang);
  }, [profile, t, lang, speak, setLastSpokenLine]);

  const guideMessage = t('shop_guide_welcome');

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '5rem 1.5rem 4rem',
        position: 'relative',
      }}
    >
      <StarBackground intensity="calm" />

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <div
        style={{
          position: 'fixed',
          top: 0, left: 0, right: 0,
          height: '56px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 1rem',
          zIndex: 20,
          background: 'rgba(13,16,53,0.85)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid rgba(123,97,255,0.2)',
        }}
      >
        {/* Back button */}
        <button
          type="button"
          onClick={() => navigate('/child/dashboard')}
          aria-label={t('coming_soon_back')}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 48, height: 48,
            background: 'transparent',
            border: '1.5px solid rgba(123,97,255,0.35)',
            borderRadius: '0.7rem',
            color: 'var(--color-text)',
            cursor: 'pointer',
            outline: 'none',
          }}
        >
          <BackArrow />
        </button>

        {/* Page title */}
        <span
          style={{
            fontWeight: 700,
            fontSize: '1rem',
            color: 'var(--color-highlight)',
            letterSpacing: '0.05em',
          }}
        >
          {t('shop_page_title')}
        </span>

        {/* Point counters */}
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
        </div>
      </div>

      {/* ── Guide ─────────────────────────────────────────────────────────── */}
      <CharacterGuide
        characterKey={profile?.character_model_key ?? 'astro'}
        message={guideMessage}
        lang={lang}
      />

      {/* ── Shop ─────────────────────────────────────────────────────────── */}
      <div style={{ width: '100%', maxWidth: '680px', marginTop: '1rem' }}>
        <UnlockShop />
      </div>
    </div>
  );
}
