import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { api, parseApiError } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { StarBackground, GlassCard, GlowButton } from '../../components/common';
import { GlobeIcon } from '../../components/common/icons';

// ── Shared form helpers ───────────────────────────────────────────────────────

function FormField({
  label,
  id,
  error,
  children,
}: {
  label: string;
  id: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <label
        htmlFor={id}
        style={{
          color: 'var(--color-text)',
          fontSize: '1rem',
          fontWeight: 600,
          letterSpacing: '0.04em',
        }}
      >
        {label}
      </label>
      {children}
      {error && (
        <span
          role="alert"
          style={{ color: 'var(--color-error)', fontSize: '0.9rem', lineHeight: 1.4 }}
        >
          {error}
        </span>
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  padding: '0.85rem 1rem',
  background: 'rgba(13,16,53,0.7)',
  border: '1.5px solid rgba(123,97,255,0.35)',
  borderRadius: '0.75rem',
  color: 'var(--color-text)',
  fontSize: '1.05rem',
  lineHeight: 1.5,
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
  letterSpacing: '0.04em',
  minHeight: '48px',
};

// ── Register ──────────────────────────────────────────────────────────────────

export default function ParentRegister() {
  const { t, i18n } = useTranslation('parent');
  const navigate = useNavigate();
  const loginParent = useAuthStore((s) => s.loginParent);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [lang, setLang] = useState<'en' | 'hi'>(i18n.language.startsWith('hi') ? 'hi' : 'en');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = t('error_required');
    if (!email.trim()) e.email = t('error_required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = t('error_email_invalid');
    if (!password) e.password = t('error_required');
    else if (password.length < 8) e.password = t('error_password_short');
    if (!consent) e.consent = t('consent_required');
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setApiError('');
    if (!validate()) return;
    setLoading(true);
    try {
      const res = await api.post('/api/auth/register', {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        consent: true,
        preferred_language: lang,
      });
      loginParent(res.data.token, res.data.parentId);
      navigate('/parent/dashboard', { replace: true });
    } catch (err: unknown) {
      const { body, isNetwork, networkMessage } = parseApiError(err);
      if (isNetwork || !body) {
        setApiError(networkMessage ?? t('error_network'));
      } else if (body.code === 'EMAIL_TAKEN') {
        setErrors((prev) => ({ ...prev, email: t('error_email_taken') }));
      } else if (body.fieldErrors) {
        const fe: Record<string, string> = {};
        Object.entries(body.fieldErrors).forEach(([k, v]) => { fe[k] = v; });
        setErrors((prev) => ({ ...prev, ...fe }));
      } else {
        setApiError(t('error_server'));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem',
        position: 'relative',
        zIndex: 0,
      }}
    >
      <StarBackground intensity="calm" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: '100%', maxWidth: 500, position: 'relative', zIndex: 2 }}
      >
        {/* Lang toggle — sits above the card, aligned to the right */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '0.75rem' }}>
          {(['en', 'hi'] as const).map((l) => (
            <button
              key={l}
              onClick={() => { setLang(l); i18n.changeLanguage(l); }}
              aria-pressed={lang === l}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                padding: '0.4rem 0.9rem',
                background: lang === l ? 'var(--color-highlight)' : 'rgba(13,16,53,0.85)',
                color: lang === l ? '#0d0e1a' : 'var(--color-text)',
                border: '1.5px solid var(--color-highlight)', borderRadius: '9999px',
                fontWeight: 700, cursor: 'pointer', minHeight: '44px', fontSize: '0.9rem',
                backdropFilter: 'blur(4px)',
              }}
            >
              <GlobeIcon width={13} height={13} />
              {l.toUpperCase()}
            </button>
          ))}
        </div>

        <GlassCard>
          <h1
            className="nl-title-gold"
            style={{ fontSize: 'clamp(1.6rem,4vw,2rem)', margin: '0 0 1.75rem', lineHeight: 1.2, fontWeight: 700 }}
          >
            {t('register_title')}
          </h1>

          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <FormField label={t('register_name')} id="name" error={errors.name}>
              <input
                id="name" type="text" value={name} autoComplete="name"
                onChange={(e) => setName(e.target.value)}
                style={inputStyle} aria-required="true"
              />
            </FormField>

            <FormField label={t('register_email')} id="email" error={errors.email}>
              <input
                id="email" type="email" value={email} autoComplete="email"
                onChange={(e) => setEmail(e.target.value)}
                style={inputStyle} aria-required="true"
              />
            </FormField>

            <FormField label={t('register_password')} id="password" error={errors.password}>
              <input
                id="password" type="password" value={password} autoComplete="new-password"
                onChange={(e) => setPassword(e.target.value)}
                style={inputStyle} aria-required="true"
              />
            </FormField>

            {/* Consent */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <details style={{ color: 'var(--color-muted)', fontSize: '0.88rem', lineHeight: 1.6 }}>
                <summary
                  style={{ cursor: 'pointer', color: 'var(--color-accent)', fontWeight: 600, fontSize: '0.95rem' }}
                >
                  {t('consent_label')}
                </summary>
                <p style={{ marginTop: '0.6rem' }}>{t('consent_text')}</p>
              </details>
              <label
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                  cursor: 'pointer', color: 'var(--color-text)', fontSize: '0.95rem', lineHeight: 1.5,
                  minHeight: '48px',
                }}
              >
                <input
                  type="checkbox" checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0, accentColor: 'var(--color-accent)' }}
                  aria-required="true"
                />
                {t('consent_label')}
              </label>
              {errors.consent && (
                <span role="alert" style={{ color: 'var(--color-error)', fontSize: '0.9rem' }}>
                  {errors.consent}
                </span>
              )}
            </div>

            {apiError && (
              <p role="alert" style={{ color: 'var(--color-error)', fontSize: '0.95rem', margin: 0 }}>
                {apiError}
              </p>
            )}

            <GlowButton
              as="button" type="submit" variant="accent" size="lg"
              disabled={loading || !consent}
              style={{ width: '100%', marginTop: '0.25rem' }}
            >
              {loading ? t('loading') : t('register_submit')}
            </GlowButton>
          </form>

          <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem', textAlign: 'center', marginTop: '1.25rem' }}>
            {t('register_have_account')}{' '}
            <Link to="/parent/login" style={{ color: 'var(--color-accent)', fontWeight: 700 }}>
              {t('register_login_link')}
            </Link>
          </p>
        </GlassCard>
      </motion.div>
    </div>
  );
}
