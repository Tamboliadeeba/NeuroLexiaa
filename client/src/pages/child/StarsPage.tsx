/**
 * StarsPage.tsx — /child/stars
 *
 * Shows the child's total_stars and best_stars per game.
 * Guide speaks the total when the page opens.
 * Five rows of vault icons with star counts — no paragraphs.
 * No emojis; hand-built SVG only.
 */

import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { StarBackground } from '../../components/common';
import CharacterAvatar from '../../components/child/characters/CharacterAvatar';
import { useChildStore } from '../../store/childStore';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';

// ─── Mini star icon ───────────────────────────────────────────────────────────

function StarFilled({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#ffd700" aria-hidden="true">
      <polygon points="12,2 14.9,8.3 22,9.3 17,14.1 18.2,21 12,17.8 5.8,21 7,14.1 2,9.3 9.1,8.3" />
    </svg>
  );
}

function StarOutline({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <polygon points="12,2 14.9,8.3 22,9.3 17,14.1 18.2,21 12,17.8 5.8,21 7,14.1 2,9.3 9.1,8.3"
        stroke="rgba(255,215,0,0.35)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function StarRow({ count, max = 3 }: { count: number; max?: number }) {
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
      {Array.from({ length: max }, (_, i) =>
        i < count
          ? <StarFilled key={i} size={24} />
          : <StarOutline key={i} size={24} />
      )}
    </div>
  );
}

// ─── Game rows ────────────────────────────────────────────────────────────────

const GAME_ROWS: { gameType: string; nameKey: string; color: string }[] = [
  { gameType: 'trip_to_space', nameKey: 'game_card_trip',  color: '#7b61ff' },
  { gameType: 'echo_galaxy',   nameKey: 'game_card_echo',  color: '#00c2ff' },
  { gameType: 'astrotales',    nameKey: 'game_card_astro', color: '#22c55e' },
  { gameType: 'word_orbit',    nameKey: 'game_card_orbit', color: '#f59e0b' },
  { gameType: 'math_mission',  nameKey: 'game_card_math',  color: '#ef4444' },
];

// ─── Back arrow ───────────────────────────────────────────────────────────────

function BackArrow() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function StarsPage() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const { speak } = useSpeechSynthesis();
  const hasSpoken = useRef(false);
  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';

  const totalStars = profile?.total_stars ?? 0;
  const characterKey = profile?.character_model_key ?? 'astro';

  useEffect(() => {
    if (hasSpoken.current) return;
    hasSpoken.current = true;
    const line = t('stars_page_spoken', { n: totalStars, defaultValue: `You have {{n}} stars!` });
    const tid = setTimeout(() => speak(line, lang), 400);
    return () => clearTimeout(tid);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '5rem 1rem 3rem',
        position: 'relative',
      }}
    >
      <StarBackground intensity="calm" />

      {/* Top bar */}
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, height: 56,
        display: 'flex', alignItems: 'center', padding: '0 1rem',
        background: 'rgba(13,16,53,0.88)', backdropFilter: 'blur(8px)',
        borderBottom: '1px solid rgba(123,97,255,0.2)', zIndex: 20,
      }}>
        <button
          type="button"
          onClick={() => navigate('/child/dashboard')}
          aria-label={t('trip_back')}
          data-click-sound
          style={{
            minWidth: 48, minHeight: 48,
            background: 'rgba(123,97,255,0.15)',
            border: '1.5px solid rgba(123,97,255,0.35)',
            borderRadius: '50%',
            color: 'var(--color-text)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <BackArrow />
        </button>
        <span style={{
          marginLeft: '1rem',
          fontWeight: 700,
          fontSize: '1.1rem',
          color: '#ffd700',
          letterSpacing: '0.04em',
        }}>
          {t('star_vault_page_title', { defaultValue: 'Star Vault' })}
        </span>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        style={{
          position: 'relative', zIndex: 2,
          width: '100%', maxWidth: 520,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', gap: '1.5rem',
        }}
      >
        {/* Guide */}
        <CharacterAvatar characterKey={characterKey} mood="celebrate" size={140} />

        {/* Total stars banner */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '1rem',
          background: 'rgba(255,215,0,0.1)',
          border: '2px solid rgba(255,215,0,0.4)',
          borderRadius: '1.5rem',
          padding: '1rem 2rem',
          width: '100%',
          justifyContent: 'center',
        }}>
          <svg width={44} height={44} viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect x="7" y="10" width="18" height="16" rx="3"
              fill="rgba(255,215,0,0.2)" stroke="rgba(255,215,0,0.8)" strokeWidth="1.5" />
            <rect x="10" y="7" width="12" height="4" rx="2"
              fill="rgba(255,215,0,0.15)" stroke="rgba(255,215,0,0.7)" strokeWidth="1.5" />
            <polygon
              points="16,13 17.4,17 21.5,17.2 18.3,19.4 19.4,23.5 16,21.2 12.6,23.5 13.7,19.4 10.5,17.2 14.6,17"
              fill="#ffd700" />
          </svg>
          <span style={{
            fontSize: 'clamp(2rem, 5vw, 3rem)',
            fontWeight: 900,
            color: '#ffd700',
          }}
            aria-live="polite"
            aria-label={t('star_vault_total_aria', { n: totalStars, defaultValue: `{{n}} stars total` })}
          >
            {totalStars}
          </span>
          <span style={{
            fontSize: 'clamp(1rem, 2.5vw, 1.3rem)',
            fontWeight: 600,
            color: 'rgba(255,215,0,0.75)',
            letterSpacing: '0.06em',
          }}>
            {t('star_vault_total_label', { defaultValue: 'Total Stars' })}
          </span>
        </div>

        {/* Per-game breakdown */}
        <div style={{
          width: '100%',
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '1.2rem',
          overflow: 'hidden',
        }}>
          {GAME_ROWS.map((row, idx) => {
            const prog = profile?.child_game_progress?.find(
              (p) => p.game_type === row.gameType,
            );
            const best = prog?.best_stars ?? 0;

            return (
              <div
                key={row.gameType}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '1rem 1.25rem',
                  borderBottom: idx < GAME_ROWS.length - 1
                    ? '1px solid rgba(255,255,255,0.07)'
                    : 'none',
                }}
              >
                {/* Colour dot + game name */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{
                    width: 12, height: 12, borderRadius: '50%',
                    background: row.color, flexShrink: 0,
                  }} />
                  <span style={{
                    fontWeight: 600,
                    fontSize: 'clamp(0.9rem, 2vw, 1.1rem)',
                    color: 'var(--color-text)',
                    letterSpacing: '0.04em',
                  }}>
                    {t(row.nameKey)}
                  </span>
                </div>

                {/* Best stars */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <StarRow count={best} />
                  <span style={{
                    fontSize: '0.85rem',
                    color: 'rgba(255,215,0,0.65)',
                    fontWeight: 700,
                    minWidth: '1.5ch',
                  }}>
                    {best}/3
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Back button */}
        <button
          type="button"
          onClick={() => navigate('/child/dashboard')}
          data-click-sound
          style={{
            minHeight: 56,
            padding: '0.9rem 2.5rem',
            background: 'rgba(123,97,255,0.2)',
            border: '1.5px solid rgba(123,97,255,0.4)',
            borderRadius: '1rem',
            color: 'var(--color-text)',
            fontWeight: 700,
            fontSize: 'clamp(1rem, 2vw, 1.2rem)',
            cursor: 'pointer',
            letterSpacing: '0.04em',
          }}
          lang={lang}
        >
          {t('trip_back')}
        </button>
      </motion.div>
    </div>
  );
}
