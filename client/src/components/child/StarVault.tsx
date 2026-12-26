/**
 * StarVault.tsx — Top-bar star counter / vault icon.
 *
 * Shows the child's total_stars with a SVG jar/vault icon.
 * Clicking navigates to /child/stars.
 * Has data-star-vault attribute so LevelRewardStars can locate it for the
 * fly-to animation anchor.
 * Pulses gently when totalStars changes.
 * No emojis.
 */

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import type { MotionStyle } from 'framer-motion';
import { useChildStore } from '../../store/childStore';

interface StarVaultProps {
  /** Override the value shown (default: read from store) */
  totalStars?: number;
  /** Additional style overrides */
  style?: React.CSSProperties;
}

export default function StarVault({ totalStars: propStars, style }: StarVaultProps) {
  const { t } = useTranslation('child');
  const navigate = useNavigate();
  const profileStars = useChildStore((s) => s.profile?.total_stars ?? 0);
  const count = propStars ?? profileStars;

  const [pulse, setPulse] = useState(false);
  const prevCount = useRef(count);

  useEffect(() => {
    if (count !== prevCount.current) {
      setPulse(true);
      const id = setTimeout(() => setPulse(false), 350);
      prevCount.current = count;
      return () => clearTimeout(id);
    }
  }, [count]);

  const reduced = typeof window !== 'undefined'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  return (
    <motion.button
      type="button"
      data-star-vault
      onClick={() => navigate('/child/stars')}
      aria-label={t('star_vault_label', { n: count, defaultValue: `Star Vault: {{n}} stars` })}
      data-click-sound
      animate={pulse && !reduced ? { scale: [1, 1.25, 1] } : { scale: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      style={{
        minHeight: 48,
        minWidth: 48,
        padding: '0.25rem 0.65rem',
        background: 'rgba(255,215,0,0.1)',
        border: '1.5px solid rgba(255,215,0,0.35)',
        borderRadius: '2rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.35rem',
        cursor: 'pointer',
        color: '#ffd700',
        fontWeight: 800,
        fontSize: 'clamp(0.85rem, 1.8vw, 1rem)',
        letterSpacing: '0.04em',
        ...(style ?? {}),
      } as MotionStyle}
    >
      <VaultJarIcon />
      <motion.span
        key={count}
        initial={reduced ? false : { scale: 1.35, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.22 }}
        aria-live="polite"
      >
        {count}
      </motion.span>
    </motion.button>
  );
}

// ─── Vault jar SVG ─────────────────────────────────────────────────────────────

function VaultJarIcon() {
  return (
    <svg width={24} height={24} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* Jar body */}
      <rect x="7" y="10" width="18" height="16" rx="3"
        fill="rgba(255,215,0,0.18)" stroke="rgba(255,215,0,0.75)" strokeWidth="1.5" />
      {/* Jar neck */}
      <rect x="10" y="7" width="12" height="4" rx="2"
        fill="rgba(255,215,0,0.12)" stroke="rgba(255,215,0,0.65)" strokeWidth="1.5" />
      {/* Star */}
      <polygon
        points="16,13 17.4,17 21.5,17.2 18.3,19.4 19.4,23.5 16,21.2 12.6,23.5 13.7,19.4 10.5,17.2 14.6,17"
        fill="#ffd700"
      />
    </svg>
  );
}
