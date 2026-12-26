/**
 * ChildLogin.tsx
 *
 * Entry point for the child portal.
 *
 * Language resolution order (before child identity is known):
 *   1. localStorage.lastChildLanguage — language of the last logged-in child on this device
 *   2. i18n.language — language currently selected on the landing page (parent's toggle)
 *   3. 'en' — hard fallback
 *
 * As soon as a child logs in:
 *   - i18n switches to the child's preferred_language
 *   - TTS voice switches to match
 *   - localStorage.lastChildLanguage is updated for next visit
 *
 * Audio unlock:
 *   Browsers block SpeechSynthesis until a user gesture. We call speak() inside the
 *   tile tap handler synchronously (before the network request) with a short greeting
 *   in the login-screen language to unlock audio. After login we speak the proper
 *   greeting in the child's own language.
 *
 * Two login sections:
 *   1. Demo tiles — fetched from GET /api/auth/demo-children (non-production only)
 *   2. Registered tiles — read from localStorage.registered_children
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { startAuthentication } from '@simplewebauthn/browser';
import { StarBackground, GlassCard, GlowButton } from '../../components/common';
import CharacterGuide from '../../components/common/CharacterGuide';
import CharacterAvatar from '../../components/child/characters/CharacterAvatar';
import { useAuthStore } from '../../store/authStore';
import { useChildStore } from '../../store/childStore';
import { api, parseApiError } from '../../services/api';
import { ArrowIcon } from '../../components/common/icons';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';

const IS_DEMO_ALLOWED = import.meta.env.VITE_APP_ENV !== 'production' && !import.meta.env.PROD;

interface DemoChild {
  id: string;
  name: string;
  preferred_language: 'en' | 'hi';
  character_id: string | null;
  character: {
    key: string;
    model_key: string;
    fallback_svg: string;
  } | null;
}

/** The model_key of a demo child's character (for the avatar in the tile) */
function demoCharacterKey(child: DemoChild): string | null {
  return child.character?.model_key ?? null;
}

interface RegisteredChild {
  childId: string;
  name: string;
}

type BiometricStatus = 'idle' | 'prompting' | 'verifying' | 'cancelled' | 'error';

const fadeUp = {
  hidden:  { opacity: 0, y: 24 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: i * 0.1 },
  }),
};

/** Resolve the best language for the login screen before a child is known */
function resolveLoginLang(i18nLang: string): 'en' | 'hi' {
  const last = localStorage.getItem('lastChildLanguage');
  if (last === 'en' || last === 'hi') return last;
  if (i18nLang.startsWith('hi')) return 'hi';
  return 'en';
}

const SHORT_GREETINGS: Record<'en' | 'hi', string> = {
  en: 'Hello!',
  hi: 'नमस्ते!',
};

const FULL_GREETINGS: Record<'en' | 'hi', string> = {
  en: "Welcome back! Let's go on a space adventure!",
  hi: 'वापस आए! चलो अंतरिक्ष की सैर पर चलते हैं!',
};

export default function ChildLogin() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const loginChild = useAuthStore((s) => s.loginChild);
  const setProfile = useChildStore((s) => s.setProfile);
  const { speak } = useSpeechSynthesis();

  /** Navigate using rocket transition when character is not yet set */
  function goToNext(hasCharacter: boolean) {
    if (!hasCharacter) {
      navigate('/child/launch', { state: { destination: '/child/character' } });
    } else {
      navigate('/child/dashboard');
    }
  }

  // Language for the login screen itself (before we know the child)
  const loginLang = resolveLoginLang(i18n.language);

  const [demoChildren, setDemoChildren] = useState<DemoChild[]>([]);
  const [registeredChildren, setRegisteredChildren] = useState<RegisteredChild[]>([]);
  const [loading, setLoading] = useState(IS_DEMO_ALLOWED);
  const [loggingIn, setLoggingIn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Password prompt state (for registered children with password_hash set)
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submittingPassword, setSubmittingPassword] = useState(false);

  // First character for guide (before character_id is known)
  const [guideCharacter, setGuideCharacter] = useState<DemoChild['character'] | null>(null);

  useEffect(() => {
    // Load registered children from localStorage
    try {
      const raw = localStorage.getItem('registered_children');
      if (raw) setRegisteredChildren(JSON.parse(raw));
    } catch { /* ignore corrupt data */ }

    // Load demo children
    if (IS_DEMO_ALLOWED) {
      api.get<DemoChild[]>('/api/auth/demo-children')
        .then((r) => {
          setDemoChildren(r.data);
          const first = r.data[0];
          if (first?.character) setGuideCharacter(first.character);
        })
        .catch(() => setDemoChildren([]))
        .finally(() => setLoading(false));
    }
  }, []);

  useEffect(() => {
    if (demoChildren[0]?.character) {
      setGuideCharacter(demoChildren[0].character);
    }
  }, [demoChildren]);

  /** Apply the child's preferred_language to i18n and store for next visit */
  async function applyChildLanguage(lang: 'en' | 'hi') {
    localStorage.setItem('lastChildLanguage', lang);
    if (i18n.language !== lang) {
      await i18n.changeLanguage(lang);
    }
  }

  async function fetchAndStoreProfile(childId: string) {
    const me = await api.get('/api/child/me');
    const data = me.data;
    const childLang: 'en' | 'hi' = data.preferred_language === 'hi' ? 'hi' : 'en';
    setProfile({
      id: data.id ?? childId,
      name: data.name,
      character_id: data.character_id ?? null,
      character_model_key: data.character?.model_key ?? null,
      preferred_language: childLang,
      preferred_font: data.preferred_font ?? 'opendyslexic',
      total_points: data.total_points ?? 0,
      points_balance: data.points_balance ?? 0,
      total_stars: data.total_stars ?? 0,
      active_theme: data.active_theme ?? 'default',
      unlocks: data.unlocks ?? [],
      child_game_progress: data.child_game_progress ?? data.game_progress ?? [],
    });
    // Switch i18n to the child's language
    await applyChildLanguage(childLang);
    return childLang;
  }

  async function handleDemoLogin(child: DemoChild) {
    setLoggingIn(child.id);
    setError(null);

    // Audio unlock: speak immediately on gesture (before network)
    speak(SHORT_GREETINGS[loginLang], loginLang);

    try {
      const res = await api.post<{ token: string; childId: string }>('/api/auth/child/demo-login', {
        childId: child.id,
      });
      const { token, childId } = res.data;
      loginChild(token, childId);
      const childLang = await fetchAndStoreProfile(childId);

      // Speak full greeting in child's own language
      speak(FULL_GREETINGS[childLang], childLang);

      goToNext(!!child.character_id);
    } catch (err) {
      const parsed = parseApiError(err);
      setError(parsed.isNetwork ? (parsed.networkMessage ?? 'Network error') : (parsed.body?.message ?? 'Login failed'));
      setLoggingIn(null);
    }
  }

  /**
   * Biometric login flow for a registered child tile.
   * Called from RegisteredTile when the tile is tapped.
   * Returns true if login succeeded (so the tile can update state).
   */
  async function handleBiometricLogin(childId: string, onStatusChange: (s: BiometricStatus) => void) {
    onStatusChange('prompting');
    // Speak instructions immediately (audio unlock on gesture)
    speak(t('login_biometric_touch'), loginLang);

    try {
      // 1. Get authentication options
      const optRes = await api.get(`/api/auth/webauthn/authenticate/options?childId=${childId}`);

      // 2. Start browser WebAuthn ceremony (shows biometric prompt)
      const authResponse = await startAuthentication({ optionsJSON: optRes.data });

      onStatusChange('verifying');

      // 3. Verify with server
      const verifyRes = await api.post<{
        verified: boolean;
        requiresPassword: boolean;
        token?: string;
        pendingToken?: string;
        childId: string;
      }>('/api/auth/webauthn/authenticate/verify', { childId, response: authResponse });

      const data = verifyRes.data;

      if (data.requiresPassword && data.pendingToken) {
        // Password step required
        setPendingToken(data.pendingToken);
        onStatusChange('idle');
        return;
      }

      if (!data.token) { onStatusChange('error'); return; }

      loginChild(data.token, data.childId);
      const childLang = await fetchAndStoreProfile(data.childId);
      speak(FULL_GREETINGS[childLang], childLang);
      onStatusChange('idle');
      navigate('/child/dashboard');
    } catch (err: unknown) {
      // User cancelled / timed out
      const domErr = err as { name?: string };
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'AbortError') {
        onStatusChange('cancelled');
        return;
      }
      // Credential no longer exists on server — remove from localStorage
      const parsed = parseApiError(err);
      if (parsed.body?.code === 'CREDENTIAL_NOT_FOUND') {
        const stored: Array<{ childId: string }> = JSON.parse(localStorage.getItem('registered_children') ?? '[]');
        localStorage.setItem('registered_children', JSON.stringify(stored.filter((c) => c.childId !== childId)));
        setRegisteredChildren((prev) => prev.filter((c) => c.childId !== childId));
      }
      onStatusChange('error');
    }
  }

  async function handlePasswordSubmit() {
    if (!pendingToken || !passwordInput) return;
    setSubmittingPassword(true);
    setPasswordError(null);
    try {
      const res = await api.post<{ token: string; childId: string }>('/api/auth/child/password', {
        pendingToken,
        password: passwordInput,
      });
      const { token, childId } = res.data;
      loginChild(token, childId);
      const childLang = await fetchAndStoreProfile(childId);
      speak(FULL_GREETINGS[childLang], childLang);
      navigate('/child/dashboard'); // password login always has a character already
    } catch (err) {
      const parsed = parseApiError(err);
      setPasswordError(parsed.body?.message ?? 'Incorrect password');
    } finally {
      setSubmittingPassword(false);
    }
  }

  function removeRegistered(childId: string) {
    const updated = registeredChildren.filter((c) => c.childId !== childId);
    setRegisteredChildren(updated);
    localStorage.setItem('registered_children', JSON.stringify(updated));
  }

  const guideMessage = t('login_title');

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: '2rem 1.5rem 3rem',
        position: 'relative',
      }}
    >
      <StarBackground intensity="calm" />

      {/* Password prompt modal */}
      {pendingToken && (
        <PasswordPrompt
          label={t('login_password_label')}
          submitLabel={t('login_password_submit')}
          value={passwordInput}
          onChange={setPasswordInput}
          onSubmit={handlePasswordSubmit}
          onCancel={() => { setPendingToken(null); setPasswordInput(''); setPasswordError(null); }}
          error={passwordError}
          submitting={submittingPassword}
        />
      )}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '2rem',
          maxWidth: '640px',
          width: '100%',
          position: 'relative',
          zIndex: 2,
          paddingTop: '2rem',
        }}
      >
        {/* Guide */}
        {guideCharacter && (
          <CharacterGuide
            characterKey={guideCharacter.model_key}
            fallbackSvg={guideCharacter.fallback_svg}
            message={guideMessage}
            lang={loginLang}
            autoSpeak
            size={160}
          />
        )}

        {/* Title */}
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="nl-title-gold"
          style={{ fontSize: 'clamp(1.6rem, 5vw, 2.2rem)', margin: 0, fontWeight: 700, textAlign: 'center' }}
        >
          {t('login_title')}
        </motion.h1>

        {error && (
          <p
            role="alert"
            style={{
              color: 'var(--color-error)',
              background: 'rgba(255,107,107,0.1)',
              border: '1px solid rgba(255,107,107,0.3)',
              borderRadius: '0.75rem',
              padding: '0.75rem 1rem',
              fontSize: '1rem',
              margin: 0,
              maxWidth: '480px',
              textAlign: 'center',
            }}
          >
            {error}
          </p>
        )}

        {/* ── Demo Mode section ── */}
        {IS_DEMO_ALLOWED && (
          <GlassCard glow="gold" style={{ width: '100%' }}>
            <h2
              style={{
                color: 'var(--color-highlight)',
                fontSize: '1.1rem',
                fontWeight: 700,
                margin: '0 0 1.25rem',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              {t('login_demo_banner')}
            </h2>

            {loading ? (
              <p style={{ color: 'var(--color-muted)', margin: 0 }}>Loading…</p>
            ) : demoChildren.length === 0 ? (
              <p style={{ color: 'var(--color-muted)', margin: 0, fontSize: '0.95rem' }}>
                No demo children found. Run the seed script.
              </p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'center' }}>
                {demoChildren.map((child, i) => (
                  <motion.div key={child.id} variants={fadeUp} custom={i} initial="hidden" animate="visible">
                    <DemoTile
                      child={child}
                      loggingIn={loggingIn === child.id}
                      onLogin={() => handleDemoLogin(child)}
                      tapLabel={t('login_demo_tap')}
                    />
                  </motion.div>
                ))}
              </div>
            )}
          </GlassCard>
        )}

        {/* ── Registered children section (Phase 8) ── */}
        {registeredChildren.length > 0 && (
          <GlassCard style={{ width: '100%' }}>
            <h2
              style={{
                color: 'var(--color-text)',
                fontSize: '1.1rem',
                fontWeight: 700,
                margin: '0 0 1.25rem',
              }}
            >
              {t('login_touch_id')}
            </h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'center' }}>
              {registeredChildren.map((child, i) => (
                <motion.div key={child.childId} variants={fadeUp} custom={i} initial="hidden" animate="visible">
                  <RegisteredTile
                    child={child}
                    onLogin={(onStatus) => handleBiometricLogin(child.childId, onStatus)}
                    onRemove={() => removeRegistered(child.childId)}
                    loginLang={loginLang}
                    t={t}
                  />
                </motion.div>
              ))}
            </div>
          </GlassCard>
        )}

        {/* Back to home */}
        <GlowButton as="a" href="/" variant="ghost" size="md" style={{ alignSelf: 'center' }}>
          <ArrowIcon width={16} height={16} style={{ transform: 'rotate(180deg)' }} />
          Back
        </GlowButton>
      </div>
    </div>
  );
}

// ── Demo tile ─────────────────────────────────────────────────────────────────

function DemoTile({
  child,
  loggingIn,
  onLogin,
  tapLabel,
}: {
  child: DemoChild;
  loggingIn: boolean;
  onLogin: () => void;
  tapLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onLogin}
      disabled={loggingIn}
      aria-label={`${tapLabel} ${child.name}`}
      style={{
        width: '148px',
        minHeight: '180px',
        padding: '1rem 0.75rem',
        background: loggingIn ? 'rgba(255,215,0,0.18)' : 'rgba(255,215,0,0.1)',
        border: '2px solid rgba(255,215,0,0.5)',
        borderRadius: '1.1rem',
        cursor: loggingIn ? 'wait' : 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.4rem',
        transition: 'transform 0.18s, box-shadow 0.18s',
        color: 'var(--color-text)',
        WebkitTapHighlightColor: 'transparent',
      }}
      onMouseEnter={(e) => {
        if (!loggingIn) (e.currentTarget as HTMLElement).style.transform = 'scale(1.04)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.transform = 'scale(1)';
      }}
    >
      {/* Character avatar */}
      <CharacterAvatar
        characterKey={demoCharacterKey(child)}
        mood={loggingIn ? 'celebrate' : 'idle'}
        size={88}
        style={{ pointerEvents: 'none' }}
      />
      <span style={{ fontWeight: 700, fontSize: '1.05rem', letterSpacing: '0.04em', lineHeight: 1.3 }}>
        {child.name}
      </span>
      <span style={{ fontSize: '0.8rem', color: loggingIn ? 'var(--color-highlight)' : 'var(--color-muted)' }}>
        {loggingIn ? 'Entering…' : tapLabel}
      </span>
    </button>
  );
}

// ── Registered tile — real biometric auth ────────────────────────────────────

function FingerprintSvg() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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

function XSvg() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function RegisteredTile({
  child,
  onLogin,
  onRemove,
  loginLang: _loginLang,
  t,
}: {
  child: RegisteredChild;
  onLogin: (onStatus: (s: BiometricStatus) => void) => void;
  onRemove: () => void;
  loginLang: 'en' | 'hi';
  t: ReturnType<typeof useTranslation<'child'>>['t'];
}) {
  const [status, setStatus] = useState<BiometricStatus>('idle');
  const busy = status === 'prompting' || status === 'verifying';

  function statusLabel(): string {
    switch (status) {
      case 'prompting':  return t('login_biometric_touch');
      case 'verifying':  return t('login_biometric_logging_in');
      case 'cancelled':  return t('login_biometric_retry');
      case 'error':      return t('login_biometric_retry');
      default:           return t('login_touch_id');
    }
  }

  const borderColor = status === 'cancelled' || status === 'error'
    ? 'rgba(255,107,107,0.55)'
    : busy
      ? 'rgba(123,97,255,0.7)'
      : 'rgba(123,97,255,0.4)';

  return (
    <div style={{ position: 'relative' }}>
    <button
      type="button"
      onClick={() => { if (!busy) onLogin(setStatus); }}
      disabled={busy}
      aria-label={`${child.name} — ${statusLabel()}`}
      style={{
        width: '148px',
        minHeight: '180px',
        padding: '1rem 0.75rem',
        background: busy ? 'rgba(123,97,255,0.18)' : 'rgba(123,97,255,0.1)',
        border: `2px solid ${borderColor}`,
        borderRadius: '1.1rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.5rem',
        color: 'var(--color-text)',
        position: 'relative',
        cursor: busy ? 'wait' : 'pointer',
        transition: 'border-color 0.2s, background 0.2s',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {/* Initials circle */}
      <div style={{
        width: 56, height: 56, borderRadius: '50%',
        background: busy
          ? 'linear-gradient(135deg, #7b61ff, #5a44d0)'
          : 'linear-gradient(135deg, #5a44d0, #3a2da0)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 800, color: '#fff', flexShrink: 0, fontSize: '1.5rem',
        boxShadow: busy ? '0 0 14px rgba(123,97,255,0.6)' : 'none',
        transition: 'box-shadow 0.3s',
      }}>
        <span aria-hidden="true" style={{ lineHeight: 1 }}>
          {child.name.charAt(0).toUpperCase()}
        </span>
      </div>

      {/* Name */}
      <span style={{ fontWeight: 700, fontSize: '1.05rem', letterSpacing: '0.03em' }}>
        {child.name}
      </span>

      {/* Biometric icon or status */}
      <span style={{
        fontSize: '0.78rem',
        color: status === 'cancelled' || status === 'error'
          ? 'var(--color-error)'
          : busy ? 'var(--color-accent)' : 'var(--color-muted)',
        display: 'flex', alignItems: 'center', gap: '0.3rem',
      }}>
        {!busy && <FingerprintSvg />}
        {statusLabel()}
      </span>
    </button>

      {/* Remove button — sits beside the tile: a button cannot contain a button */}
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onRemove(); }}
        aria-label={`${t('login_biometric_remove')} ${child.name}`}
        style={{
          position: 'absolute', top: 2, right: 2,
          width: 32, height: 32,
          borderRadius: '50%', border: 'none',
          background: 'rgba(255,107,107,0.15)',
          color: 'var(--color-error)',
          cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          minWidth: 32, minHeight: 32,
        }}
      >
        <XSvg />
      </button>
    </div>
  );
}

// ── Password prompt overlay ───────────────────────────────────────────────────

function PasswordPrompt({
  label, submitLabel, value, onChange, onSubmit, onCancel, error, submitting,
}: {
  label: string; submitLabel: string; value: string;
  onChange: (v: string) => void; onSubmit: () => void; onCancel: () => void;
  error: string | null; submitting: boolean;
}) {
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(5,7,26,0.85)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '1.5rem',
    }}>
      <GlassCard style={{ maxWidth: 360, width: '100%', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--color-text)', fontSize: '1.4rem', margin: '0 0 1.25rem', fontWeight: 700 }}>
          {label}
        </h2>
        <input
          type="password" value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') onSubmit(); }}
          style={{
            width: '100%', padding: '0.875rem 1rem',
            background: 'rgba(255,255,255,0.06)',
            border: `1px solid ${error ? 'var(--color-error)' : 'rgba(123,97,255,0.4)'}`,
            borderRadius: '0.75rem', color: 'var(--color-text)', fontSize: '1.1rem',
            letterSpacing: '0.06em', boxSizing: 'border-box', marginBottom: '0.75rem',
          }}
          autoFocus
          aria-label={label}
        />
        {error && (
          <p style={{ color: 'var(--color-error)', fontSize: '0.95rem', margin: '0 0 0.75rem' }} role="alert">
            {error}
          </p>
        )}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <GlowButton variant="accent" size="md" onClick={onSubmit} disabled={submitting || !value}>
            {submitting ? 'Checking…' : submitLabel}
          </GlowButton>
          <GlowButton variant="ghost" size="md" onClick={onCancel}>Cancel</GlowButton>
        </div>
      </GlassCard>
    </div>
  );
}
