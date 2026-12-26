/**
 * ParentDashboard.tsx  (Phase 5 + Amendment: demo child + live sync)
 *
 * Layout:
 *  - Top bar: welcome, lang toggle, logout
 *  - Child selector (>1 child) with Demo badge
 *  - "Add demo child" button (non-production only)
 *  - Period toggle: Week | Month
 *  - Summary cards: sessions, avg accuracy, points, current level per game
 *  - Weekly bar chart: verified accuracy per game (Recharts BarChart)
 *  - Monthly line chart: accuracy trend over time (Recharts LineChart)
 *  - Per-game detail accordion: error breakdown, hints, replays
 *  - Self-reported sessions panel
 *  - "View AI report" link stub (Phase 6)
 *  - "Updated just now" indicator when data refreshes
 *
 * Sync: useProgressSync polls every 10s, pauses on hidden tab,
 * refetches on focus and on child/period change. ETag prevents re-renders
 * when nothing changed.
 */

import { useState, useEffect } from 'react';
import { ParentPageContainer } from '../../components/common/ParentPageContainer';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BarChart, Bar, Cell, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { StarBackground, GlassCard, GlowButton } from '../../components/common';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { GlobeIcon, ArrowIcon } from '../../components/common/icons';
import { jwtDecode } from 'jwt-decode';
import {
  useProgressSync,
  type ProgressPeriod,
  type GameProgressData,
  type BubblesData,
  type AstroData,
} from '../../hooks/useProgressSync';

// ── Types ─────────────────────────────────────────────────────────────────────

interface UnlockItem {
  id: string;
  unlock_type: 'planet' | 'theme';
  unlock_key: string;
  unlocked_at: string;
}

interface Child {
  id: string;
  name: string;
  age: number;
  preferred_language: 'en' | 'hi';
  preferred_font: string;
  username: string | null;
  total_points: number;
  points_balance: number;
  active_theme: string;
  is_demo: boolean;
  created_at: string;
  unlocks: UnlockItem[];
}

// ── Palette — space theme ─────────────────────────────────────────────────────

const GAME_COLORS: Record<string, string> = {
  trip_to_space: '#7b61ff',
  echo_galaxy:   '#00c2ff',
  astrotales:    '#ff6b8a',
  word_orbit:    '#ffd700',
  math_mission:  '#4dffb4',
};

const GAME_KEYS = ['trip_to_space', 'echo_galaxy', 'astrotales', 'word_orbit', 'math_mission'] as const;

const IS_DEV = import.meta.env.VITE_APP_ENV !== 'production' && !import.meta.env.PROD;

// ── Helpers ───────────────────────────────────────────────────────────────────

function pct(v: number | null | undefined): string {
  if (v == null) return '—';
  return `${Math.round(v * 100)}%`;
}

// ── Sub-components ────────────────────────────────────────────────────────────

/** SVG "Demo" badge — no emoji */
function DemoBadge({ label }: { label: string }) {
  return (
    <span
      aria-label={label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.15rem 0.5rem',
        background: 'rgba(255,215,0,0.15)',
        border: '1px solid rgba(255,215,0,0.5)',
        borderRadius: '9999px',
        color: 'var(--color-highlight)',
        fontSize: '0.72rem',
        fontWeight: 700,
        letterSpacing: '0.07em',
        textTransform: 'uppercase',
        lineHeight: 1,
      }}
    >
      <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" style={{ marginRight: '0.3rem', flexShrink: 0 }}>
        <circle cx="4" cy="4" r="3.5" fill="currentColor" />
      </svg>
      {label}
    </span>
  );
}

/** Summary card */
function SummaryCard({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div
      style={{
        padding: '1rem 1.25rem',
        background: 'rgba(13,16,53,0.7)',
        border: '1px solid rgba(123,97,255,0.25)',
        borderRadius: '1rem',
        minWidth: '120px',
        flex: '1 1 120px',
      }}
    >
      <div style={{ fontSize: '0.78rem', color: 'var(--color-muted)', marginBottom: '0.35rem', letterSpacing: '0.04em' }}>
        {label}
      </div>
      <div
        style={{
          fontSize: '1.5rem',
          fontWeight: 700,
          color: muted ? 'var(--color-muted)' : 'var(--color-text)',
          letterSpacing: '0.02em',
          lineHeight: 1.2,
        }}
      >
        {value}
      </div>
    </div>
  );
}

/** Language badge + quick-change */
function LanguageBadge({
  lang,
  childId,
  onChanged,
  labelEn,
  labelHi,
}: {
  lang: 'en' | 'hi';
  childId: string;
  onChanged: (updated: { id: string; preferred_language: 'en' | 'hi' }) => void;
  labelEn: string;
  labelHi: string;
}) {
  const [saving, setSaving] = useState(false);
  async function toggle() {
    const next = lang === 'en' ? 'hi' : 'en';
    setSaving(true);
    try {
      await api.put(`/api/children/${childId}`, { preferred_language: next });
      onChanged({ id: childId, preferred_language: next });
    } finally { setSaving(false); }
  }
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={saving}
      title={`Switch to ${lang === 'en' ? labelHi : labelEn}`}
      aria-label={`Child language: ${lang === 'en' ? labelEn : labelHi}. Click to switch.`}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
        padding: '0.3rem 0.7rem',
        background: lang === 'hi' ? 'rgba(255,215,0,0.15)' : 'rgba(123,97,255,0.15)',
        border: `1.5px solid ${lang === 'hi' ? 'rgba(255,215,0,0.5)' : 'rgba(123,97,255,0.5)'}`,
        borderRadius: '9999px',
        color: lang === 'hi' ? 'var(--color-highlight)' : 'var(--color-accent)',
        fontWeight: 700, fontSize: '0.8rem',
        cursor: saving ? 'wait' : 'pointer', opacity: saving ? 0.6 : 1,
        letterSpacing: '0.06em', flexShrink: 0, minHeight: '32px',
        transition: 'background 0.2s, border-color 0.2s',
      }}
    >
      {lang === 'en' ? labelEn : labelHi}
    </button>
  );
}

/** Accordion row for per-game error breakdown */
function GameDetailRow({
  gameKey,
  label,
  data,
  tError,
  tHints,
  tReplays,
  tStorySessions,
  tStoryAccuracy,
  tStoryHardest,
  tStoryTitle,
  bubblesData,
  astroData,
}: {
  gameKey: string;
  label: string;
  data: GameProgressData | undefined;
  tError: (cat: string) => string;
  tHints: string;
  tReplays: string;
  tStorySessions: string;
  tStoryAccuracy: string;
  tStoryHardest: string;
  tStoryTitle: string;
  bubblesData?: BubblesData;
  astroData?: AstroData;
}) {
  const [open, setOpen] = useState(false);
  const color = GAME_COLORS[gameKey] ?? '#7b61ff';

  if (!data) return null;

  const topErrors = Object.entries(data.error_totals)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  const hasStoryData = gameKey === 'math_mission' && (data.story_session_count ?? 0) > 0;

  return (
    <div style={{ borderBottom: '1px solid rgba(123,97,255,0.15)' }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0.85rem 0.25rem', background: 'none', border: 'none',
          cursor: 'pointer', color: 'var(--color-text)', gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, flexShrink: 0, display: 'inline-block' }} aria-hidden="true" />
          <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{label}</span>
          <span style={{ color: 'var(--color-muted)', fontSize: '0.82rem' }}>
            {pct(data.avg_accuracy)}
          </span>
        </div>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"
          style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', flexShrink: 0 }}>
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div style={{ paddingBottom: '1rem', paddingLeft: '1.25rem' }}>
          {/* Stat pills */}
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            <StatPill label={tHints} value={String(data.hints_used)} />
            <StatPill label={tReplays} value={String(data.replay_count)} />
          </div>
          {/* Error breakdown */}
          {topErrors.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {topErrors.map(([cat, count]) => {
                const max = topErrors[0][1];
                return (
                  <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-muted)', minWidth: '110px' }}>
                      {tError(cat)}
                    </span>
                    <div style={{ flex: 1, height: '6px', background: 'rgba(255,255,255,0.07)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${(count / max) * 100}%`, height: '100%', background: color, borderRadius: '3px', transition: 'width 0.6s ease' }} />
                    </div>
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-muted)', minWidth: '24px', textAlign: 'right' }}>{count}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <span style={{ fontSize: '0.82rem', color: 'var(--color-muted)' }}>—</span>
          )}

          {/* Story problems section — Math Mission only */}
          {hasStoryData && (
            <div style={{ marginTop: '0.75rem', paddingTop: '0.6rem', borderTop: '1px solid rgba(124,92,216,0.18)' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#7c5cd8', marginBottom: '0.4rem', letterSpacing: '0.04em' }}>
                {/* Book SVG icon */}
                <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="#7c5cd8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 4 }}>
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                </svg>
                {tStoryTitle}
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <StatPill label={tStorySessions} value={String(data.story_session_count ?? 0)} />
                <StatPill
                  label={tStoryAccuracy}
                  value={data.story_accuracy != null ? `${data.story_accuracy}%` : '—'}
                />
                {data.hardest_story_type && (
                  <StatPill
                    label={tStoryHardest}
                    value={tError(data.hardest_story_type)}
                  />
                )}
              </div>
            </div>
          )}

          {/* Bubbles section — Echo Galaxy only */}
          {gameKey === 'echo_galaxy' && (
            <div style={{ marginTop: '0.75rem', paddingTop: '0.6rem', borderTop: '1px solid rgba(124,92,216,0.18)' }}>
              <BubblesPanel data={bubblesData} tError={tError} />
            </div>
          )}

          {/* Astrotales reading section — Astrotales only */}
          {gameKey === 'astrotales' && (
            <div style={{ marginTop: '0.75rem', paddingTop: '0.6rem', borderTop: '1px solid rgba(255,107,138,0.18)' }}>
              <AstroPanel data={astroData} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Bubbles section panel for the Echo Galaxy accordion */
function BubblesPanel({
  data,
  tError,
}: {
  data: BubblesData | undefined;
  tError: (cat: string) => string;
}) {
  const { t } = useTranslation('parent');

  if (!data || data.session_count === 0) {
    return (
      <div style={{ padding: '0.6rem 0 0.6rem 1.25rem', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
        {t('bubbles_no_sessions')}
      </div>
    );
  }

  const topPairs = (data.confused_pairs ?? []).slice(0, 5);

  return (
    <div style={{
      margin: '0.75rem 0 0.25rem 0',
      padding: '0.75rem 1rem',
      background: 'rgba(124,58,237,0.07)',
      borderRadius: '0.65rem',
      border: '1px solid rgba(124,58,237,0.18)',
    }}>
      {/* Bubble icon header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.6rem' }}>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="#a78bfa" strokeWidth="1.5" />
          <ellipse cx="5.5" cy="5.5" rx="2" ry="1" fill="rgba(255,255,255,0.4)" transform="rotate(-20 5.5 5.5)" />
        </svg>
        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#a78bfa', letterSpacing: '0.04em' }}>
          {t('bubbles_section_title')}
        </span>
      </div>
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: topPairs.length > 0 ? '0.65rem' : 0 }}>
        <StatPill label={t('bubbles_sessions_label')} value={String(data.session_count)} />
        {data.avg_crystals_lit != null && (
          <StatPill label={t('bubbles_crystals_lit')} value={String(data.avg_crystals_lit)} />
        )}
        {data.accuracy != null && (
          <StatPill label={t('bubbles_accuracy_label')} value={`${Math.round(data.accuracy * 100)}%`} />
        )}
      </div>
      {topPairs.length > 0 && (
        <div>
          <div style={{ fontSize: '0.73rem', color: 'var(--color-muted)', marginBottom: '0.35rem' }}>
            {t('bubbles_confused_pairs')}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
            {topPairs.map(({ cat, count }) => {
              const max = topPairs[0].count;
              return (
                <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.73rem', color: 'var(--color-muted)', minWidth: '110px' }}>
                    {tError(cat)}
                  </span>
                  <div style={{ flex: 1, height: '5px', background: 'rgba(255,255,255,0.06)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${(count / max) * 100}%`, height: '100%', background: '#a78bfa', borderRadius: '3px', transition: 'width 0.6s ease' }} />
                  </div>
                  <span style={{ fontSize: '0.73rem', color: 'var(--color-muted)', minWidth: '20px', textAlign: 'right' }}>{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Astrotales reading-detail panel for the per-game accordion */
function AstroPanel({
  data,
}: {
  data: AstroData | undefined;
}) {
  const { t } = useTranslation('parent');

  if (!data || (data.sentences_perfect === 0 && data.missed_words.length === 0)) {
    return (
      <div style={{ padding: '0.6rem 0 0.6rem 1.25rem', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
        {t('tale_no_perfect')}
      </div>
    );
  }

  const topWords = (data.missed_words ?? []).slice(0, 8);

  return (
    <div style={{
      margin: '0.75rem 0 0.25rem 0',
      padding: '0.75rem 1rem',
      background: 'rgba(255,107,138,0.06)',
      borderRadius: '0.65rem',
      border: '1px solid rgba(255,107,138,0.18)',
    }}>
      {/* Book SVG header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.6rem' }}>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
          <path d="M2 12.5A1.5 1.5 0 0 1 3.5 11H12" stroke="#ff6b8a" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M3.5 2H12v12H3.5A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2z" stroke="#ff6b8a" strokeWidth="1.5" />
        </svg>
        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#ff6b8a', letterSpacing: '0.04em' }}>
          {t('tale_astro_section_title')}
        </span>
      </div>
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: topWords.length > 0 ? '0.65rem' : 0 }}>
        <StatPill label={t('tale_perfect_sentences_label')} value={String(data.sentences_perfect)} />
      </div>
      {topWords.length > 0 && (
        <div>
          <div style={{ fontSize: '0.73rem', color: 'var(--color-muted)', marginBottom: '0.35rem' }}>
            {t('tale_missed_words_label')}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
            {topWords.map(({ word, count }) => {
              const max = topWords[0].count;
              return (
                <div key={word} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.73rem', color: 'var(--color-muted)', minWidth: '80px', fontFamily: 'var(--font-family)' }}>
                    {word}
                  </span>
                  <div style={{ flex: 1, height: '5px', background: 'rgba(255,255,255,0.06)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${(count / max) * 100}%`, height: '100%', background: '#ff6b8a', borderRadius: '3px', transition: 'width 0.6s ease' }} />
                  </div>
                  <span style={{ fontSize: '0.73rem', color: 'var(--color-muted)', minWidth: '20px', textAlign: 'right' }}>{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.3rem',
      padding: '0.2rem 0.6rem', background: 'rgba(123,97,255,0.1)',
      border: '1px solid rgba(123,97,255,0.25)', borderRadius: '9999px',
      fontSize: '0.78rem', color: 'var(--color-muted)',
    }}>
      <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>{value}</span>
      <span>{label}</span>
    </div>
  );
}

/** Small pill showing an unlock key with planet/theme type indicator */
const UNLOCK_COLORS: Record<string, string> = {
  mercury: '#d4c4b0', venus:   '#ffe066', earth: '#7ae8a0', mars: '#ff7050',
  jupiter: '#f4cc80', saturn:  '#f8e090', uranus: '#a0f0f8', neptune: '#88a0ff',
  aurora:  '#00e5b0', void:    '#cc44ff',
};

function UnlockPill({ unlock, active }: { unlock: UnlockItem; active?: boolean }) {
  const isPlanet = unlock.unlock_type === 'planet';
  const color = UNLOCK_COLORS[unlock.unlock_key] ?? '#7b61ff';
  return (
    <span
      title={`${unlock.unlock_key}${active ? ' (active)' : ''}`}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
        padding: '0.15rem 0.45rem',
        background: `${color}18`,
        border: `1.5px solid ${active ? color : `${color}55`}`,
        borderRadius: '9999px',
        fontSize: '0.7rem', fontWeight: 600, color,
        boxShadow: active ? `0 0 6px ${color}66` : 'none',
      }}
    >
      {isPlanet ? (
        <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
        </svg>
      ) : (
        <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" aria-hidden="true">
          <path d="M12 2C6.5 2 2 6.5 2 12a10 10 0 0 0 10 10c.926 0 1.648-.746 1.648-1.667 0-.46-.17-.876-.454-1.194a1.615 1.615 0 0 1-.421-1.072c0-.921.749-1.667 1.671-1.667H16c2.757 0 5-2.244 5-5C21 6.756 16.971 2 12 2z" />
        </svg>
      )}
      {unlock.unlock_key}
      {active && <span style={{ fontSize: '0.6rem', opacity: 0.8 }}> ✓</span>}
    </span>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

/** Refresh the names of children already set up for biometric login on this device. */
function _persistChildrenToStorage(list: { id: string; name: string }[]): void {
  try {
    const stored: { childId: string; name: string }[] = JSON.parse(
      localStorage.getItem('registered_children') ?? '[]',
    );
    const updated = stored.map((entry) => ({
      ...entry,
      name: list.find((c) => c.id === entry.childId)?.name ?? entry.name,
    }));
    localStorage.setItem('registered_children', JSON.stringify(updated));
  } catch { /* storage unavailable or corrupt: the dashboard must still load */ }
}

export default function ParentDashboard() {
  const { t, i18n } = useTranslation('parent');
  const navigate = useNavigate();
  const location = useLocation();
  const { parentToken, logoutParent } = useAuthStore();

  const [children, setChildren]         = useState<Child[]>([]);
  const [childrenLoading, setChildrenLoading] = useState(true);
  const [childrenError, setChildrenError] = useState<string | null>(null);
  const [parentName, setParentName]     = useState('');
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [period, setPeriod]             = useState<ProgressPeriod>('week');
  const [addingDemo, setAddingDemo]     = useState(false);
  const [demoError, setDemoError]       = useState<string | null>(null);
  const [lang, setLang]                 = useState<'en' | 'hi'>(i18n.language.startsWith('hi') ? 'hi' : 'en');

  const [confirmDelete, setConfirmDelete] = useState<Child | null>(null);
  const [confirmReset,  setConfirmReset]  = useState<Child | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // "Updated just now" flash
  const [justUpdated, setJustUpdated] = useState(false);

  // Decode parent name from token
  useEffect(() => {
    if (parentToken) {
      try {
        const p = jwtDecode<{ name?: string }>(parentToken);
        if (p.name) setParentName(p.name);
      } catch { /* ignore */ }
    }
  }, [parentToken]);

  // Load children list — returns the fetched list so callers can post-process it.
  // On success: stores list (may be empty → show empty state).
  // On error: keeps previous list visible, shows error + Retry (never shows empty state).
  async function fetchChildren(): Promise<Child[]> {
    setChildrenLoading(true);
    setChildrenError(null);
    try {
      const res = await api.get('/api/children');
      const list = res.data as Child[];
      setChildren(list);
      // Keep the names on the login screen's saved tiles up to date
      _persistChildrenToStorage(list);
      // Auto-select first child if none selected and no target from navigation state
      if (!selectedChildId && list.length > 0) {
        setSelectedChildId(list[0].id);
      }
      return list;
    } catch (err: unknown) {
      // Do NOT set children to [] here — keep previous data visible.
      // Only surface the error so the user can retry.
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status !== 304) {
        // 304 is success (not-modified); anything else is a real error
        setChildrenError(t('progress_error'));
      }
      return [];
    } finally {
      setChildrenLoading(false);
    }
  }
  // Re-fetch whenever we navigate back here (location.key changes on every navigate()).
  // This ensures a newly-added or edited child appears immediately.
  // If navigation state carries a selectedChildId (from ChildProfileForm), select that child.
  useEffect(() => {
    const targetId = (location.state as { selectedChildId?: string } | null)?.selectedChildId;
    fetchChildren().then((list) => {
      if (targetId && list.some((c) => c.id === targetId)) {
        setSelectedChildId(targetId);
      }
    });
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Progress sync for selected child
  const { data: progress, loading: progressLoading, error: progressError, lastRefreshed } =
    useProgressSync(selectedChildId, period);

  // "Updated just now" flash when data refreshes
  useEffect(() => {
    if (lastRefreshed) {
      setJustUpdated(true);
      const t = setTimeout(() => setJustUpdated(false), 3000);
      return () => clearTimeout(t);
    }
  }, [lastRefreshed]);

  // Handlers
  async function handleDelete(child: Child) {
    setActionLoading(true);
    try {
      await api.delete(`/api/children/${child.id}`);
      const updated = children.filter((c) => c.id !== child.id);
      setChildren(updated);
      if (selectedChildId === child.id) {
        setSelectedChildId(updated[0]?.id ?? null);
      }
    } finally { setActionLoading(false); setConfirmDelete(null); }
  }

  async function handleReset(child: Child) {
    setActionLoading(true);
    try {
      await api.delete(`/api/children/${child.id}/data`);
      await fetchChildren();
    } finally { setActionLoading(false); setConfirmReset(null); }
  }

  async function handleAddDemoChild() {
    setAddingDemo(true);
    setDemoError(null);
    try {
      const res = await api.post('/api/children/demo');
      const newChild = res.data as Child;
      setChildren((prev) => {
        if (prev.find((c) => c.id === newChild.id)) return prev;
        return [...prev, newChild];
      });
      setSelectedChildId(newChild.id);
    } catch {
      setDemoError(t('error_server'));
    } finally { setAddingDemo(false); }
  }

  function handleLogout() {
    logoutParent();
    navigate('/parent/login', { replace: true });
  }

  // i18n helpers
  function gameLabel(key: string): string {
    const map: Record<string, string> = {
      trip_to_space: t('chart_game_trip'),
      echo_galaxy:   t('chart_game_echo'),
      astrotales:    t('chart_game_astro'),
      word_orbit:    t('chart_game_orbit'),
      math_mission:  t('chart_game_math'),
    };
    return map[key] ?? key;
  }

  function errorLabel(cat: string): string {
    const key = `error_category_${cat}` as const;
    return t(key as Parameters<typeof t>[0]) || t('error_category_other');
  }

  const selectedChild = children.find((c) => c.id === selectedChildId) ?? null;

  // ── Chart data ──────────────────────────────────────────────────────────────

  // Bar chart: verified accuracy per game (week view)
  const barData = progress
    ? GAME_KEYS.map((k) => ({
        name: gameLabel(k),
        accuracy: progress.by_game[k]?.avg_accuracy != null
          ? Math.round((progress.by_game[k].avg_accuracy ?? 0) * 100)
          : null,
      })).filter((d) => d.accuracy != null)
    : [];

  // Per-game line data for monthly view (one line per game)
  const perGameLineData: Record<string, { day: string; accuracy: number }[]> = {};
  if (progress) {
    for (const k of GAME_KEYS) {
      perGameLineData[k] = (progress.by_game[k]?.daily_accuracy ?? []).map((d) => ({
        day: d.day.slice(5),
        accuracy: Math.round(d.accuracy * 100),
      }));
    }
  }

  // Merge per-game line data into a single array keyed by day
  const mergedLineData: Record<string, Record<string, number | string>> = {};
  for (const k of GAME_KEYS) {
    for (const pt of perGameLineData[k] ?? []) {
      if (!mergedLineData[pt.day]) mergedLineData[pt.day] = { day: pt.day };
      mergedLineData[pt.day][k] = pt.accuracy;
    }
  }
  const combinedLineData = Object.values(mergedLineData).sort((a, b) =>
    String(a.day).localeCompare(String(b.day)),
  );

  // ── Render ──────────────────────────────────────────────────────────────────

  const isHindi = lang === 'hi';
  const fontStyle = isHindi ? { fontFamily: '"Noto Sans Devanagari", sans-serif' } : {};

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: '2rem',
        position: 'relative',
        zIndex: 0,
        color: 'var(--color-text)',
        ...fontStyle,
      }}
    >
      <StarBackground intensity="calm" />

      <ParentPageContainer wide>
      {/* ── Top bar ──────────────────────────────────────────────────────── */}
      <div
        style={{
          position: 'relative', zIndex: 2,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '0.75rem', marginBottom: '2rem',
        }}
      >
        <h1
          className="nl-title-gold"
          style={{ fontSize: 'clamp(1.4rem,4vw,1.9rem)', margin: 0, fontWeight: 700 }}
        >
          {parentName ? t('dashboard_welcome', { name: parentName }) : t('dashboard_title')}
        </h1>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {(['en', 'hi'] as const).map((l) => (
            <button
              key={l}
              onClick={() => { setLang(l); i18n.changeLanguage(l); }}
              aria-pressed={lang === l}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                padding: '0.4rem 0.75rem',
                background: lang === l ? 'var(--color-highlight)' : 'rgba(13,16,53,0.85)',
                color: lang === l ? '#0d0e1a' : 'var(--color-text)',
                border: '1.5px solid var(--color-highlight)', borderRadius: '9999px',
                fontWeight: 700, cursor: 'pointer', minHeight: '40px', fontSize: '0.85rem',
              }}
            >
              <GlobeIcon width={12} height={12} />
              {l.toUpperCase()}
            </button>
          ))}
          <GlowButton variant="ghost" size="md" onClick={handleLogout}>{t('logout')}</GlowButton>
        </div>
      </div>

      <div style={{ position: 'relative', zIndex: 2, paddingBottom: '2rem' }}>
        {childrenLoading ? (
          <p style={{ color: 'var(--color-muted)' }}>{t('loading')}</p>
        ) : children.length === 0 ? (
          // ── Empty state ────────────────────────────────────────────────
          <GlassCard style={{ maxWidth: 520, textAlign: 'center' }}>
            <p style={{ color: 'var(--color-muted)', margin: '0 0 1.5rem', fontSize: '1.05rem', lineHeight: 1.7 }}>
              {t('dashboard_no_children')}
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <GlowButton as="a" href="/parent/children/new" variant="accent" size="lg">
                {t('add_child')}
              </GlowButton>
              {IS_DEV && (
                <GlowButton
                  variant="ghost" size="lg"
                  onClick={handleAddDemoChild}
                  disabled={addingDemo}
                  title={t('add_demo_child_hint')}
                >
                  {addingDemo ? t('adding_demo_child') : t('add_demo_child')}
                </GlowButton>
              )}
            </div>
            {demoError && (
              <p style={{ color: 'var(--color-error)', marginTop: '0.75rem', fontSize: '0.9rem' }}>{demoError}</p>
            )}
          </GlassCard>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

            {/* ── Child selector + actions bar ──────────────────────────── */}
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>

              {/* Child tabs */}
              {children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setSelectedChildId(child.id)}
                  aria-pressed={selectedChildId === child.id}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                    padding: '0.5rem 1rem',
                    background: selectedChildId === child.id
                      ? 'rgba(123,97,255,0.22)' : 'rgba(13,16,53,0.55)',
                    border: `1.5px solid ${selectedChildId === child.id ? 'rgba(123,97,255,0.7)' : 'rgba(123,97,255,0.2)'}`,
                    borderRadius: '0.75rem', cursor: 'pointer',
                    color: 'var(--color-text)', fontWeight: 600, fontSize: '0.92rem',
                    transition: 'background 0.2s, border-color 0.2s',
                    minHeight: '40px',
                  }}
                >
                  {child.name}
                  {child.is_demo && <DemoBadge label={t('demo_badge')} />}
                </button>
              ))}

              {/* Add child button */}
              <GlowButton as="a" href="/parent/children/new" variant="accent" size="md">
                {t('add_child')}
              </GlowButton>

              {/* Add demo child — non-production only */}
              {IS_DEV && !children.some((c) => c.is_demo) && (
                <GlowButton
                  variant="ghost" size="md"
                  onClick={handleAddDemoChild}
                  disabled={addingDemo}
                  title={t('add_demo_child_hint')}
                >
                  {addingDemo ? t('adding_demo_child') : t('add_demo_child')}
                </GlowButton>
              )}
              {demoError && (
                <span style={{ color: 'var(--color-error)', fontSize: '0.85rem' }}>{demoError}</span>
              )}
            </div>

            {/* ── Per-child card grid ───────────────────────────────────── */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: '1rem',
            }}>
              {children.map((child) => (
                <motion.div
                  key={child.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                >
                  <GlassCard style={{ padding: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.9rem' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
                          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-highlight)' }}>
                            {child.name}
                          </h2>
                          {child.is_demo && <DemoBadge label={t('demo_badge')} />}
                        </div>
                        <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: '0.85rem' }}>
                          {t('child_profile_age')}: {child.age}
                        </p>
                        {/* Points row */}
                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.3rem', flexWrap: 'wrap' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.78rem', color: '#ffe066' }}>
                            <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                            </svg>
                            {child.total_points} {t('total_pts_label')}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.78rem', color: '#7bf1a8' }}>
                            <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                            </svg>
                            {child.points_balance} {t('spend_pts_label')}
                          </span>
                        </div>
                        {/* Unlocks row */}
                        {(child.unlocks?.length ?? 0) > 0 && (
                          <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
                            {child.unlocks.map((u) => (
                              <UnlockPill
                                key={u.id}
                                unlock={u}
                                active={child.active_theme === u.unlock_key}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <LanguageBadge
                        lang={child.preferred_language}
                        childId={child.id}
                        onChanged={(u) => setChildren((prev) =>
                          prev.map((c) => c.id === u.id ? { ...c, preferred_language: u.preferred_language } : c)
                        )}
                        labelEn={t('lang_en')}
                        labelHi={t('lang_hi')}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <GlowButton variant="accent" size="md" onClick={() => navigate(`/parent/children/${child.id}/edit`)}>
                        {t('edit_child')} <ArrowIcon width={13} height={13} />
                      </GlowButton>
                      <GlowButton variant="ghost" size="md" onClick={() => setConfirmReset(child)}>
                        {t('reset_data')}
                      </GlowButton>
                      <GlowButton
                        variant="ghost" size="md"
                        onClick={() => setConfirmDelete(child)}
                        style={{ color: 'var(--color-error)', borderColor: 'rgba(255,107,107,0.3)' }}
                      >
                        {t('delete_child')}
                      </GlowButton>
                    </div>
                  </GlassCard>
                </motion.div>
              ))}
            </div>

            {/* ── Progress section ─────────────────────────────────────── */}
            {selectedChild && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Section header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text)' }}>
                    {t('progress_title')} — {selectedChild.name}
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    {/* "Updated just now" */}
                    <AnimatePresence>
                      {justUpdated && (
                        <motion.span
                          key="upd"
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.35 }}
                          style={{ fontSize: '0.78rem', color: 'var(--color-muted)', fontStyle: 'italic' }}
                        >
                          {t('updated_just_now')}
                        </motion.span>
                      )}
                    </AnimatePresence>
                    {/* Period toggle */}
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                      {(['week', 'month'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPeriod(p)}
                          aria-pressed={period === p}
                          style={{
                            padding: '0.35rem 0.9rem', minHeight: '36px',
                            background: period === p ? 'rgba(123,97,255,0.25)' : 'rgba(13,16,53,0.6)',
                            border: `1.5px solid ${period === p ? 'rgba(123,97,255,0.6)' : 'rgba(123,97,255,0.2)'}`,
                            borderRadius: '0.65rem', cursor: 'pointer',
                            color: 'var(--color-text)', fontWeight: 600, fontSize: '0.85rem',
                            transition: 'background 0.2s',
                          }}
                        >
                          {p === 'week' ? t('progress_period_week') : t('progress_period_month')}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Loading / error states */}
                {progressLoading && !progress && (
                  <p style={{ color: 'var(--color-muted)', fontSize: '0.95rem' }}>{t('progress_loading')}</p>
                )}
                {progressError && (
                  <p style={{ color: 'var(--color-error)', fontSize: '0.9rem' }}>{t('progress_error')}</p>
                )}

                {/* Summary cards */}
                {progress && (
                  <>
                    <div
                      role="list"
                      aria-label={t('progress_title')}
                      style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}
                    >
                      <SummaryCard
                        label={t('progress_total_sessions')}
                        value={String(progress.summary.total_sessions)}
                        muted={progress.summary.total_sessions === 0}
                      />
                      <SummaryCard
                        label={t('progress_avg_accuracy')}
                        value={pct(progress.summary.avg_accuracy)}
                        muted={progress.summary.avg_accuracy == null}
                      />
                      <SummaryCard
                        label={t('progress_points_earned')}
                        value={String(progress.summary.total_points)}
                        muted={progress.summary.total_points === 0}
                      />
                    </div>

                    {/* Current level per game — small pill row */}
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {GAME_KEYS.filter((k) => progress.current_levels[k]).map((k) => (
                        <div
                          key={k}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '0.35rem',
                            padding: '0.25rem 0.65rem',
                            background: `${GAME_COLORS[k]}18`,
                            border: `1px solid ${GAME_COLORS[k]}44`,
                            borderRadius: '9999px', fontSize: '0.78rem',
                          }}
                        >
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: GAME_COLORS[k], display: 'inline-block' }} aria-hidden="true" />
                          <span style={{ color: 'var(--color-muted)' }}>{gameLabel(k)}</span>
                          <span style={{ fontWeight: 700, color: 'var(--color-text)' }}>
                            {t('progress_current_level', { level: progress.current_levels[k] })}
                          </span>
                        </div>
                      ))}
                    </div>

                    {progress.summary.total_sessions === 0 ? (
                      <GlassCard style={{ textAlign: 'center', padding: '2rem' }}>
                        <p style={{ color: 'var(--color-muted)', margin: 0 }}>{t('progress_no_sessions')}</p>
                      </GlassCard>
                    ) : (
                      <>
                        {/* ── Bar chart: accuracy per game (week) ──────── */}
                        {period === 'week' && (
                          <GlassCard style={{ padding: '1.5rem 1rem' }}>
                            <h3 style={{ margin: '0 0 1rem', fontSize: '0.92rem', fontWeight: 600, color: 'var(--color-muted)', letterSpacing: '0.04em', ...fontStyle }}>
                              {t('chart_accuracy_label')} — {t('progress_period_week')}
                            </h3>
                            {barData.length === 0 ? (
                              <p style={{ color: 'var(--color-muted)', fontSize: '0.88rem', margin: 0 }}>{t('progress_no_sessions')}</p>
                            ) : (
                              <>
                                <div aria-label={`${t('chart_accuracy_label')} bar chart`} style={{ width: '100%', height: 220 }}>
                                  <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={barData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                                      <XAxis dataKey="name" tick={{ fill: 'var(--color-muted)', fontSize: 11 }} />
                                      <YAxis tickFormatter={(v) => `${v}%`} tick={{ fill: 'var(--color-muted)', fontSize: 11 }} domain={[0, 100]} />
                                      <Tooltip
                                        formatter={(v) => [`${v}%`, t('chart_accuracy_label')]}
                                        contentStyle={{ background: '#0d1035', border: '1px solid rgba(123,97,255,0.3)', borderRadius: '0.5rem', color: 'var(--color-text)' }}
                                      />
                                      <Bar dataKey="accuracy" animationDuration={700} isAnimationActive radius={[4, 4, 0, 0]}>
                                        {barData.map((entry) => {
                                          const gameKey = GAME_KEYS.find((k) => gameLabel(k) === entry.name) ?? '';
                                          return <Cell key={entry.name} fill={GAME_COLORS[gameKey] ?? '#7b61ff'} />;
                                        })}
                                      </Bar>
                                    </BarChart>
                                  </ResponsiveContainer>
                                </div>
                                <p className="sr-only">
                                  {barData.map((d) => `${d.name}: ${d.accuracy}%`).join(', ')}
                                </p>
                              </>
                            )}
                          </GlassCard>
                        )}

                        {/* ── Line chart: trend over time (month) ─────── */}
                        {period === 'month' && (
                          <GlassCard style={{ padding: '1.5rem 1rem' }}>
                            <h3 style={{ margin: '0 0 1rem', fontSize: '0.92rem', fontWeight: 600, color: 'var(--color-muted)', letterSpacing: '0.04em', ...fontStyle }}>
                              {t('chart_accuracy_label')} — {t('progress_period_month')}
                            </h3>
                            {combinedLineData.length === 0 ? (
                              <p style={{ color: 'var(--color-muted)', fontSize: '0.88rem', margin: 0 }}>{t('progress_no_sessions')}</p>
                            ) : (
                            <div aria-label={`${t('chart_accuracy_label')} line chart`} style={{ width: '100%', height: 240 }}>
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={combinedLineData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                                  <XAxis dataKey="day" tick={{ fill: 'var(--color-muted)', fontSize: 11 }} />
                                  <YAxis tickFormatter={(v) => `${v}%`} tick={{ fill: 'var(--color-muted)', fontSize: 11 }} domain={[0, 100]} />
                                  <Tooltip
                                    formatter={(v, name) => [`${v}%`, gameLabel(String(name))]}
                                    contentStyle={{ background: '#0d1035', border: '1px solid rgba(123,97,255,0.3)', borderRadius: '0.5rem', color: 'var(--color-text)' }}
                                  />
                                  <Legend
                                    formatter={(value) => <span style={{ color: 'var(--color-muted)', fontSize: '0.78rem' }}>{gameLabel(value)}</span>}
                                  />
                                  {GAME_KEYS.filter((k) => combinedLineData.some((d) => k in d)).map((k) => (
                                    <Line
                                      key={k}
                                      type="monotone"
                                      dataKey={k}
                                      stroke={GAME_COLORS[k]}
                                      strokeWidth={2}
                                      dot={{ r: 3, fill: GAME_COLORS[k] }}
                                      activeDot={{ r: 5 }}
                                      animationDuration={700}
                                      connectNulls
                                    />
                                  ))}
                                </LineChart>
                              </ResponsiveContainer>
                            </div>
                            )}
                          </GlassCard>
                        )}

                        {/* ── Per-game detail accordion ──────────────── */}
                        <GlassCard style={{ padding: '1.25rem 1.5rem' }}>
                          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.92rem', fontWeight: 600, color: 'var(--color-muted)', letterSpacing: '0.04em', ...fontStyle }}>
                            {t('progress_title')}
                          </h3>
                          {GAME_KEYS.map((k) => (
                            <GameDetailRow
                              key={k}
                              gameKey={k}
                              label={gameLabel(k)}
                              data={progress.by_game[k]}
                              tError={errorLabel}
                              tHints={t('hints_used_label')}
                              tReplays={t('replays_label')}
                              tStorySessions={t('story_sessions_label')}
                              tStoryAccuracy={t('story_accuracy_label')}
                              tStoryHardest={t('story_hardest_label')}
                              tStoryTitle={t('story_section_title')}
                              bubblesData={k === 'echo_galaxy' ? progress.bubbles_data : undefined}
                              astroData={k === 'astrotales' ? progress.astro_data : undefined}
                            />
                          ))}
                        </GlassCard>

                        {/* ── Self-reported sessions panel ──────────── */}
                        <GlassCard style={{ padding: '1.25rem 1.5rem' }}>
                          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.92rem', fontWeight: 600, color: 'var(--color-muted)', letterSpacing: '0.04em', ...fontStyle }}>
                            {t('self_reported_panel_title')}
                          </h3>
                          {progress.self_reported_sessions.length === 0 ? (
                            <p style={{ color: 'var(--color-muted)', fontSize: '0.88rem', margin: 0 }}>
                              {t('self_reported_none')}
                            </p>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              {progress.self_reported_sessions.map((s) => (
                                <div
                                  key={s.id}
                                  style={{
                                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                                    padding: '0.4rem 0', borderBottom: '1px solid rgba(123,97,255,0.1)',
                                    fontSize: '0.85rem',
                                  }}
                                >
                                  <span style={{ color: GAME_COLORS[s.game_type] ?? 'var(--color-muted)', fontWeight: 600 }}>
                                    {gameLabel(s.game_type)}
                                  </span>
                                  <span style={{ color: 'var(--color-muted)' }}>
                                    {new Date(s.ended_at).toLocaleDateString()}
                                  </span>
                                  <span style={{ marginLeft: 'auto', color: 'var(--color-highlight)', fontWeight: 600 }}>
                                    {t('self_reported_label')}: {s.self_reported_count}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </GlassCard>

                        {/* ── AI report link (Phase 6) ──────────────── */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <GlowButton
                            variant="ghost" size="md"
                            onClick={() => navigate(`/parent/reports/${selectedChildId}`)}
                            aria-label={t('ai_report_link')}
                          >
                            {t('ai_report_link')}
                            <ArrowIcon width={13} height={13} />
                          </GlowButton>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      </ParentPageContainer>

      {/* ── Confirm dialogs ─────────────────────────────────────────────── */}
      {confirmDelete && (
        <ConfirmDialog
          message={t('child_profile_delete_confirm')}
          loading={actionLoading}
          onConfirm={() => handleDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
      {confirmReset && (
        <ConfirmDialog
          message={t('child_profile_delete_data_confirm')}
          loading={actionLoading}
          onConfirm={() => handleReset(confirmReset)}
          onCancel={() => setConfirmReset(null)}
        />
      )}
    </div>
  );
}
