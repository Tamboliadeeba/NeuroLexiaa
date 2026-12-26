/**
 * Reports.tsx  (Phase 6 — AI Report page)
 *
 * Route: /parent/reports/:childId
 *
 * - Loads latest cached report on mount (GET /api/reports/:childId?lang=en|hi)
 * - "Generate Report" button → POST /api/reports/generate
 * - Language toggle regenerates in the other language if not yet cached
 * - Insufficient data friendly state
 * - Mock badge when is_mock=true
 * - Visible disclaimer on every report
 * - Period toggle: week | month
 */

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { api } from '../../services/api';
import { ParentPageContainer } from '../../components/common/ParentPageContainer';
import { useAuthStore } from '../../store/authStore';
import { StarBackground, GlassCard, GlowButton } from '../../components/common';
import { ArrowIcon, GlobeIcon } from '../../components/common/icons';

// ── Types ─────────────────────────────────────────────────────────────────────

interface ReportRecord {
  id: string;
  generated_at: string;
  language: 'en' | 'hi';
  report_text: string;
  summary: string | null;
  weak_areas: string | null;
  activities: string | null;
  is_mock: boolean;
  model_id: string | null;
}

type Period = 'week' | 'month';

// ── Component ─────────────────────────────────────────────────────────────────

export default function Reports() {
  const { childId } = useParams<{ childId: string }>();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation('parent');
  const parentToken = useAuthStore((s) => s.parentToken);

  const [lang, setLang]       = useState<'en' | 'hi'>(i18n.language.startsWith('hi') ? 'hi' : 'en');
  const [period, setPeriod]   = useState<Period>('month');
  const [report, setReport]   = useState<ReportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [insufficientData, setInsufficientData] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  // Load latest cached report on mount / lang change
  useEffect(() => {
    if (!childId || !parentToken) return;
    setLoading(true);
    setError(null);
    api.get(`/api/reports/${childId}?lang=${lang}`)
      .then((res) => {
        setReport(res.data.report ?? null);
        setInsufficientData(false);
      })
      .catch(() => setError(t('error_server')))
      .finally(() => setLoading(false));
  }, [childId, lang, parentToken, t]);

  async function handleGenerate() {
    if (!childId) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await api.post('/api/reports/generate', {
        child_id: childId,
        period,
        language: lang,
      });
      if (res.data.insufficient_data) {
        setInsufficientData(true);
        setReport(null);
      } else {
        setInsufficientData(false);
        setReport(res.data.report);
      }
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { error?: { message?: string } } } };
      if (e.response?.status === 429) {
        setError(t('reports_rate_limit'));
      } else {
        setError(t('error_server'));
      }
    } finally {
      setGenerating(false);
    }
  }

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

      <ParentPageContainer>
      {/* ── Top bar ──────────────────────────────────────────────────────── */}
      <div
        style={{
          position: 'relative', zIndex: 2,
          display: 'flex', alignItems: 'center', gap: '0.75rem',
          flexWrap: 'wrap', marginBottom: '2rem',
        }}
      >
        <GlowButton variant="ghost" size="md" onClick={() => navigate('/parent/dashboard')}>
          <ArrowIcon width={14} height={14} style={{ transform: 'rotate(180deg)' }} />
          {t('dashboard_title')}
        </GlowButton>

        <h1
          className="nl-title-gold"
          style={{ margin: 0, fontSize: 'clamp(1.2rem,3vw,1.7rem)', fontWeight: 700, flex: 1 }}
        >
          {t('reports_title')}
        </h1>

        {/* Lang toggle */}
        <div style={{ display: 'flex', gap: '0.35rem' }}>
          {(['en', 'hi'] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => { setLang(l); i18n.changeLanguage(l); }}
              aria-pressed={lang === l}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                padding: '0.35rem 0.7rem',
                background: lang === l ? 'var(--color-highlight)' : 'rgba(13,16,53,0.85)',
                color: lang === l ? '#0d0e1a' : 'var(--color-text)',
                border: '1.5px solid var(--color-highlight)', borderRadius: '9999px',
                fontWeight: 700, cursor: 'pointer', minHeight: '36px', fontSize: '0.82rem',
              }}
            >
              <GlobeIcon width={11} height={11} />
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div style={{ position: 'relative', zIndex: 2, maxWidth: '760px', marginInline: 'auto', paddingBottom: '2rem' }}>
        {/* Period + generate controls */}
        <GlassCard style={{ padding: '1.25rem 1.5rem', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Period toggle */}
            <div style={{ display: 'flex', gap: '0.25rem' }}>
              {(['week', 'month'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  aria-pressed={period === p}
                  style={{
                    padding: '0.3rem 0.8rem', minHeight: '34px',
                    background: period === p ? 'rgba(123,97,255,0.25)' : 'rgba(13,16,53,0.6)',
                    border: `1.5px solid ${period === p ? 'rgba(123,97,255,0.6)' : 'rgba(123,97,255,0.2)'}`,
                    borderRadius: '0.6rem', cursor: 'pointer',
                    color: 'var(--color-text)', fontWeight: 600, fontSize: '0.82rem',
                  }}
                >
                  {p === 'week' ? t('progress_period_week') : t('progress_period_month')}
                </button>
              ))}
            </div>

            <GlowButton
              variant="accent"
              size="md"
              onClick={handleGenerate}
              disabled={generating}
              style={{ marginLeft: 'auto' }}
            >
              {generating ? '…' : t('reports_generate')}
            </GlowButton>
          </div>
        </GlassCard>

        {/* Loading */}
        {loading && (
          <p style={{ color: 'var(--color-muted)', fontSize: '0.95rem' }}>{t('loading')}</p>
        )}

        {/* Error */}
        {error && !loading && (
          <p role="alert" style={{ color: 'var(--color-error)', fontSize: '0.9rem', marginBottom: '1rem' }}>{error}</p>
        )}

        {/* Insufficient data */}
        {insufficientData && !loading && (
          <GlassCard style={{ textAlign: 'center', padding: '2.5rem 2rem' }}>
            <p style={{ color: 'var(--color-muted)', fontSize: '1.05rem', lineHeight: 1.7, margin: 0 }}>
              {t('reports_insufficient_data')}
            </p>
          </GlassCard>
        )}

        {/* No report yet */}
        {!loading && !insufficientData && !report && !error && (
          <GlassCard style={{ textAlign: 'center', padding: '2.5rem 2rem' }}>
            <p style={{ color: 'var(--color-muted)', fontSize: '1rem', lineHeight: 1.7, margin: '0 0 1.5rem' }}>
              {t('reports_insufficient_data')}
            </p>
            <GlowButton variant="accent" size="lg" onClick={handleGenerate} disabled={generating}>
              {generating ? '…' : t('reports_generate')}
            </GlowButton>
          </GlassCard>
        )}

        {/* Report card */}
        {report && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <GlassCard style={{ padding: '1.75rem 2rem' }}>
              {/* Header row: date + mock badge */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ color: 'var(--color-muted)', fontSize: '0.82rem' }}>
                  {new Date(report.generated_at).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                    day: 'numeric', month: 'long', year: 'numeric',
                  })}
                </span>
                {report.is_mock && (
                  <span
                    style={{
                      padding: '0.2rem 0.65rem',
                      background: 'rgba(255,215,0,0.12)',
                      border: '1px solid rgba(255,215,0,0.4)',
                      borderRadius: '9999px',
                      color: 'var(--color-highlight)',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      letterSpacing: '0.07em',
                      textTransform: 'uppercase',
                    }}
                  >
                    {t('reports_mock_badge')}
                  </span>
                )}
              </div>

              {/* Disclaimer */}
              <div
                role="note"
                style={{
                  padding: '0.75rem 1rem',
                  background: 'rgba(255,215,0,0.06)',
                  border: '1px solid rgba(255,215,0,0.25)',
                  borderRadius: '0.75rem',
                  marginBottom: '1.5rem',
                  fontSize: '0.82rem',
                  color: 'var(--color-muted)',
                  lineHeight: 1.55,
                }}
                lang={isHindi ? 'hi' : undefined}
              >
                {t('reports_disclaimer')}
              </div>

              {/* Parsed sections */}
              {report.summary && (
                <ReportSection title={t('report_summary')} body={report.summary} accent="#7b61ff" isHindi={isHindi} />
              )}
              {report.weak_areas && (
                <ReportSection title={t('report_weak_areas')} body={report.weak_areas} accent="#ff6b8a" isHindi={isHindi} />
              )}
              {report.activities && (
                <ReportSection title={t('report_activities')} body={report.activities} accent="#4dffb4" isHindi={isHindi} />
              )}

              {/* Fallback: raw text when sections not parsed */}
              {!report.summary && !report.weak_areas && !report.activities && (
                <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: '0.95rem', color: 'var(--color-text)' }}
                  lang={isHindi ? 'hi' : undefined}>
                  {report.report_text}
                </div>
              )}
            </GlassCard>
          </motion.div>
        )}
      </div>
      </ParentPageContainer>
    </div>
  );
}

// ── Section card ──────────────────────────────────────────────────────────────

function ReportSection({
  title,
  body,
  accent,
  isHindi,
}: {
  title: string;
  body: string;
  accent: string;
  isHindi: boolean;
}) {
  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: accent, flexShrink: 0, display: 'inline-block' }} aria-hidden="true" />
        <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: accent, letterSpacing: '0.04em' }}>
          {title}
        </h2>
      </div>
      <div
        style={{ whiteSpace: 'pre-wrap', lineHeight: 1.75, fontSize: '0.92rem', color: 'var(--color-text)', paddingLeft: '1.2rem' }}
        lang={isHindi ? 'hi' : undefined}
      >
        {body}
      </div>
    </div>
  );
}
