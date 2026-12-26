import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { startRegistration } from '@simplewebauthn/browser';
import { api, parseApiError, getParentToken } from '../../services/api';
import { StarBackground, GlassCard, GlowButton } from '../../components/common';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { GlobeIcon } from '../../components/common/icons';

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

const selectStyle: React.CSSProperties = {
  ...inputStyle,
  appearance: 'none',
  backgroundImage: 'none',
  cursor: 'pointer',
};

function FormField({
  label, id, error, children,
}: {
  label: string; id: string; error?: string; children: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <label htmlFor={id} style={{ color: 'var(--color-text)', fontSize: '1rem', fontWeight: 600, letterSpacing: '0.04em' }}>
        {label}
      </label>
      {children}
      {error && <span role="alert" style={{ color: 'var(--color-error)', fontSize: '0.9rem' }}>{error}</span>}
    </div>
  );
}

// ── SVG fingerprint icon (no emoji) ──────────────────────────────────────────

function FingerprintIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size} height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 3.4" />
      <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
      <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
      <path d="M2 12a10 10 0 0 1 18-6" />
      <path d="M2 17c1 .5 2.31.86 3 1" />
      <path d="M20.56 9c.21.96.32 1.96.32 3" />
      <path d="M3.5 15.5c1.64.666 3.37 1 5.5 1" />
      <path d="M6.08 9A10 10 0 0 1 22 12" />
    </svg>
  );
}

// ── Biometric setup section ───────────────────────────────────────────────────

function BiometricSection({ childId, childName }: { childId: string; childName: string }) {
  const { t } = useTranslation('parent');
  const [available, setAvailable]       = useState<boolean | null>(null);
  const [credCount, setCredCount]       = useState<number | null>(null);
  const [registering, setRegistering]   = useState(false);
  const [removing, setRemoving]         = useState(false);
  const [statusMsg, setStatusMsg]       = useState<{ text: string; ok: boolean } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  // Check platform authenticator availability + fetch current credential count
  useEffect(() => {
    (async () => {
      if (typeof PublicKeyCredential !== 'undefined'
          && typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
        const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        setAvailable(ok);
      } else {
        setAvailable(false);
      }
    })();

    // Load credential count
    api.get(`/api/children/${childId}/credentials/count`)
      .then((r) => setCredCount((r.data as { count: number }).count))
      .catch(() => setCredCount(null));
  }, [childId]);

  const handleRegister = useCallback(async () => {
    if (registering) return;
    setRegistering(true);
    setStatusMsg(null);
    try {
      // 1. Get registration options from server
      const optRes = await api.get(`/api/auth/webauthn/register/options?childId=${childId}`);
      const options = optRes.data;

      // 2. Start browser WebAuthn registration (shows biometric prompt)
      const regResponse = await startRegistration({ optionsJSON: options });

      // 3. Verify with server
      const verifyRes = await api.post('/api/auth/webauthn/register/verify', {
        childId,
        response: regResponse,
      });
      const data = verifyRes.data as { credentialCount: number };
      setCredCount(data.credentialCount);

      // 4. Store in localStorage for login screen
      const stored: Array<{ childId: string; name: string }> = JSON.parse(
        localStorage.getItem('registered_children') ?? '[]',
      );
      if (!stored.find((c) => c.childId === childId)) {
        stored.push({ childId, name: childName });
        localStorage.setItem('registered_children', JSON.stringify(stored));
      }

      setStatusMsg({ text: t('biometric_success'), ok: true });
    } catch (err: unknown) {
      // User cancelled — DOMException name is "NotAllowedError"
      const domErr = err as { name?: string };
      if (domErr?.name === 'NotAllowedError') {
        setStatusMsg(null); // silent cancel
      } else {
        const parsed = parseApiError(err);
        setStatusMsg({ text: parsed.body?.message ?? t('biometric_failed'), ok: false });
      }
    } finally {
      setRegistering(false);
    }
  }, [childId, childName, registering, t]);

  const handleRemoveAll = useCallback(async () => {
    if (removing) return;
    setRemoving(true);
    setStatusMsg(null);
    try {
      await api.delete(`/api/children/${childId}/credentials`);
      setCredCount(0);
      // Also remove from localStorage
      const stored: Array<{ childId: string; name: string }> = JSON.parse(
        localStorage.getItem('registered_children') ?? '[]',
      );
      localStorage.setItem('registered_children', JSON.stringify(stored.filter((c) => c.childId !== childId)));
    } catch {
      // silently ignore
    } finally {
      setRemoving(false);
      setConfirmRemove(false);
    }
  }, [childId, removing]);

  return (
    <div
      style={{
        borderTop: '1px solid var(--color-border)',
        paddingTop: '1.25rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <FingerprintIcon size={20} />
        <span style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--color-text)' }}>
          {t('biometric_setup')}
        </span>
      </div>

      {/* Hint */}
      <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-muted)', lineHeight: 1.5 }}>
        {t('biometric_hint')}
      </p>

      {available === false ? (
        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-muted)' }}>
          {t('biometric_not_available')}
        </p>
      ) : (
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Register button */}
          <GlowButton
            variant="accent"
            size="md"
            onClick={handleRegister}
            disabled={registering}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <FingerprintIcon size={16} />
            {registering ? t('biometric_registering') : t('biometric_setup')}
          </GlowButton>

          {/* Credential count */}
          {credCount !== null && credCount > 0 && (
            <>
              <span style={{ fontSize: '0.88rem', color: 'var(--color-muted)' }}>
                {credCount === 1
                  ? t('biometric_registered', { count: credCount })
                  : t('biometric_registered_plural', { count: credCount })}
              </span>
              <GlowButton
                variant="ghost"
                size="md"
                onClick={() => setConfirmRemove(true)}
                disabled={removing}
                style={{ color: 'var(--color-error)', borderColor: 'rgba(255,107,107,0.3)', fontSize: '0.85rem' }}
              >
                {t('biometric_remove_all')}
              </GlowButton>
            </>
          )}
        </div>
      )}

      {/* Status message */}
      {statusMsg && (
        <p
          role="status"
          style={{
            margin: 0,
            fontSize: '0.92rem',
            color: statusMsg.ok ? 'var(--color-success)' : 'var(--color-error)',
          }}
        >
          {statusMsg.text}
        </p>
      )}

      {confirmRemove && (
        <ConfirmDialog
          message={`Remove all registered devices for ${childName}?`}
          loading={removing}
          onConfirm={handleRemoveAll}
          onCancel={() => setConfirmRemove(false)}
        />
      )}
    </div>
  );
}

// ── Main form ─────────────────────────────────────────────────────────────────

export default function ChildProfileForm() {
  const { t, i18n } = useTranslation('parent');
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);

  const [name, setName]             = useState('');
  const [age, setAge]               = useState('');
  const [preferredLang, setPreferredLang] = useState<'en' | 'hi'>('en');
  const [username, setUsername]     = useState('');
  const [password, setPassword]     = useState('');
  const [font, setFont]             = useState<'opendyslexic' | 'atkinson' | 'default'>('opendyslexic');
  const [errors, setErrors]         = useState<Record<string, string>>({});
  const [apiError, setApiError]     = useState('');
  const [saving, setSaving]         = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReset, setConfirmReset]   = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [uiLang, setUiLang]         = useState<'en' | 'hi'>(i18n.language.startsWith('hi') ? 'hi' : 'en');

  // Load existing child when editing
  useEffect(() => {
    if (!id) return;
    api.get('/api/children').then((res) => {
      const child = (res.data as { id: string; name: string; age: number; preferred_language: 'en' | 'hi'; username: string | null; preferred_font: string }[]).find((c) => c.id === id);
      if (!child) { navigate('/parent/dashboard', { replace: true }); return; }
      setName(child.name);
      setAge(String(child.age));
      setPreferredLang(child.preferred_language);
      setUsername(child.username ?? '');
      setFont(child.preferred_font as typeof font);
    }).catch(() => navigate('/parent/dashboard', { replace: true }));
  }, [id, navigate]);

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = t('error_required');
    const ageNum = parseInt(age, 10);
    if (!age || isNaN(ageNum) || ageNum < 1 || ageNum > 18) e.age = t('error_age_invalid');
    if (password && password.length < 4) e.password = t('error_password_short');
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setApiError('');
    if (!validate()) return;
    setSaving(true);
    const payload: Record<string, unknown> = {
      name: name.trim(),
      age: parseInt(age, 10),
      preferred_language: preferredLang,
      username: username.trim() || null,
      password: password || null,
      preferred_font: font,
    };
    try {
      if (isEdit) {
        await api.put(`/api/children/${id}`, payload);
        navigate('/parent/dashboard', { replace: true, state: { selectedChildId: id } });
      } else {
        const res = await api.post<{ id: string }>('/api/children', payload);
        navigate('/parent/dashboard', { replace: true, state: { selectedChildId: res.data.id } });
      }
    } catch (err: unknown) {
      const { body, isNetwork, networkMessage } = parseApiError(err);
      if (isNetwork || !body) {
        setApiError(networkMessage ?? t('error_network'));
      } else if (body.code === 'USERNAME_TAKEN') {
        setErrors((prev) => ({ ...prev, username: t('error_username_taken') }));
      } else if (body.fieldErrors) {
        const fe: Record<string, string> = {};
        Object.entries(body.fieldErrors).forEach(([k, v]) => { fe[k] = v; });
        setErrors((prev) => ({ ...prev, ...fe }));
      } else {
        setApiError(t('error_server'));
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setActionLoading(true);
    try {
      await api.delete(`/api/children/${id}`);
      navigate('/parent/dashboard', { replace: true });
    } finally {
      setActionLoading(false);
      setConfirmDelete(false);
    }
  }

  async function handleReset() {
    setActionLoading(true);
    try {
      await api.delete(`/api/children/${id}/data`);
      navigate('/parent/dashboard', { replace: true });
    } finally {
      setActionLoading(false);
      setConfirmReset(false);
    }
  }

  // Need parent token for the credential-count API call
  const parentToken = getParentToken();

  return (
    <div
      style={{
        minHeight: '100vh', display: 'flex', alignItems: 'flex-start',
        justifyContent: 'center', padding: '2rem', position: 'relative', zIndex: 0,
      }}
    >
      <StarBackground intensity="calm" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: '100%', maxWidth: 560, paddingTop: '1rem', position: 'relative', zIndex: 2 }}
      >
        {/* Lang toggle — above the card, aligned to the right */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '0.75rem' }}>
          {(['en', 'hi'] as const).map((l) => (
            <button key={l} onClick={() => { setUiLang(l); i18n.changeLanguage(l); }} aria-pressed={uiLang === l}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.4rem 0.9rem',
                background: uiLang === l ? 'var(--color-highlight)' : 'rgba(13,16,53,0.85)',
                color: uiLang === l ? '#0d0e1a' : 'var(--color-text)',
                border: '1.5px solid var(--color-highlight)', borderRadius: '9999px',
                fontWeight: 700, cursor: 'pointer', minHeight: '44px', fontSize: '0.9rem', backdropFilter: 'blur(4px)',
              }}
            >
              <GlobeIcon width={13} height={13} />{l.toUpperCase()}
            </button>
          ))}
        </div>

        <GlassCard>
          <h1
            className="nl-title-gold"
            style={{ fontSize: 'clamp(1.5rem,4vw,1.9rem)', margin: '0 0 1.75rem', fontWeight: 700, lineHeight: 1.2 }}
          >
            {isEdit ? t('child_profile_title_edit') : t('child_profile_title_add')}
          </h1>

          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <FormField label={t('child_profile_name')} id="cname" error={errors.name}>
              <input id="cname" type="text" value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} aria-required="true" />
            </FormField>

            <FormField label={t('child_profile_age')} id="cage" error={errors.age}>
              <input id="cage" type="number" min="1" max="18" value={age} onChange={(e) => setAge(e.target.value)} style={inputStyle} aria-required="true" />
            </FormField>

            {/* Language segmented control */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ color: 'var(--color-text)', fontSize: '1rem', fontWeight: 600, letterSpacing: '0.04em' }}>
                {t('child_profile_language')}
              </label>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                {(['en', 'hi'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setPreferredLang(l)}
                    aria-pressed={preferredLang === l}
                    style={{
                      flex: 1, minHeight: '56px', padding: '0.75rem 1rem',
                      background: preferredLang === l ? 'rgba(123,97,255,0.22)' : 'rgba(13,16,53,0.7)',
                      border: `2px solid ${preferredLang === l ? 'var(--color-accent)' : 'rgba(123,97,255,0.3)'}`,
                      borderRadius: '0.75rem', cursor: 'pointer',
                      color: preferredLang === l ? 'var(--color-text)' : 'var(--color-muted)',
                      fontWeight: 700, fontSize: '1.05rem', letterSpacing: '0.04em',
                      transition: 'background 0.2s, border-color 0.2s, color 0.2s',
                      boxShadow: preferredLang === l ? '0 0 12px rgba(123,97,255,0.3)' : 'none',
                    }}
                  >
                    {l === 'en' ? t('lang_en') : t('lang_hi')}
                  </button>
                ))}
              </div>
              <p style={{ color: 'var(--color-muted)', fontSize: '0.88rem', margin: 0, lineHeight: 1.5 }}>
                {t('child_language_helper')}
              </p>
            </div>

            <FormField label={t('child_profile_font')} id="cfont" error={undefined}>
              <select id="cfont" value={font} onChange={(e) => setFont(e.target.value as typeof font)} style={selectStyle}>
                <option value="opendyslexic">{t('font_opendyslexic')}</option>
                <option value="atkinson">{t('font_atkinson')}</option>
                <option value="default">{t('font_default')}</option>
              </select>
            </FormField>

            <FormField label={t('child_profile_username')} id="cusername" error={errors.username}>
              <input id="cusername" type="text" value={username} onChange={(e) => setUsername(e.target.value)} style={inputStyle} autoComplete="off" />
            </FormField>

            <FormField label={t('child_profile_password')} id="cpassword" error={errors.password}>
              <input id="cpassword" type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} autoComplete="new-password" />
            </FormField>

            {apiError && (
              <p role="alert" style={{ color: 'var(--color-error)', fontSize: '0.95rem', margin: 0 }}>{apiError}</p>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
              <GlowButton as="button" type="submit" variant="accent" size="lg" disabled={saving} style={{ flex: '1 1 180px' }}>
                {saving ? t('saving') : t('child_profile_save')}
              </GlowButton>
              <GlowButton variant="ghost" size="lg" onClick={() => navigate('/parent/dashboard')} style={{ flex: '1 1 120px' }}>
                {t('confirm_cancel')}
              </GlowButton>
            </div>

            {/* ── Biometric setup — only visible when editing an existing child ── */}
            {isEdit && id && parentToken && (
              <BiometricSection childId={id} childName={name} />
            )}

            {isEdit && (
              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <GlowButton variant="ghost" size="md" onClick={() => setConfirmReset(true)} style={{ color: 'var(--color-highlight)' }}>
                  {t('child_profile_delete_data')}
                </GlowButton>
                <GlowButton variant="ghost" size="md" onClick={() => setConfirmDelete(true)} style={{ color: 'var(--color-error)', borderColor: 'rgba(255,107,107,0.3)' }}>
                  {t('child_profile_delete')}
                </GlowButton>
              </div>
            )}
          </form>
        </GlassCard>
      </motion.div>

      {confirmDelete && (
        <ConfirmDialog message={t('child_profile_delete_confirm')} loading={actionLoading} onConfirm={handleDelete} onCancel={() => setConfirmDelete(false)} />
      )}
      {confirmReset && (
        <ConfirmDialog message={t('child_profile_delete_data_confirm')} loading={actionLoading} onConfirm={handleReset} onCancel={() => setConfirmReset(false)} />
      )}
    </div>
  );
}
