import { BrowserRouter, Routes, Route, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { motion } from 'framer-motion';
import { useChildStore } from './store/childStore';
import { useAuthStore } from './store/authStore';
import { StarBackground, GlowButton, GlassCard, ProtectedParentRoute } from './components/common';
import ProtectedChildRoute from './components/common/ProtectedChildRoute';
import NeuroLexiaLogo from './components/common/NeuroLexiaLogo';
import { GlobeIcon, ParentIcon, ChildIcon, ArrowIcon } from './components/common/icons';
import { useClickSound } from './hooks/useClickSound';
import { useChildPortalLaunch, ChildPortalLaunchPortal } from './components/transition/ChildPortalLaunch';

// Phase 1 — Parent portal pages
import ParentLogin    from './pages/parent/ParentLogin';
import ParentRegister from './pages/parent/ParentRegister';
import ParentDashboard from './pages/parent/ParentDashboard';
import ChildProfileForm from './pages/parent/ChildProfileForm';
import Reports from './pages/parent/Reports';

// Phase 2 — Child portal pages
import ChildLogin           from './pages/child/ChildLogin';
import CharacterSelectChild from './pages/child/CharacterSelectChild';
import ChildDashboard       from './pages/child/ChildDashboard';
import UnlockShopPage       from './pages/child/UnlockShopPage';
import StarsPage            from './pages/child/StarsPage';

// Phase 3 — Game pages
import TripToSpace  from './pages/child/games/TripToSpace';
import EchoGalaxy   from './pages/child/games/EchoGalaxy';
import Astrotales   from './pages/child/games/AstrotalesLite';
import WordOrbit    from './pages/child/games/WordOrbit';
import MathMission  from './pages/child/games/MathMission';

// Dev-only — lazy-loaded so it does not bloat production bundles
const DevCharacterPreview = lazy(() => import('./pages/DevCharacterPreview'));

// ── Entrance animation variants ───────────────────────────────────────────────

const fadeRise = {
  hidden:  { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.72, ease: [0.22, 1, 0.36, 1] } },
};

const staggerContainer = {
  hidden:  {},
  visible: { transition: { staggerChildren: 0.16 } },
};

// ── Landing / Home ────────────────────────────────────────────────────────────

function HomePage() {
  const { t, i18n } = useTranslation('common');

  // Child portal: full cartoon rocket launch animation
  const launchState = useChildPortalLaunch();

  // Parent portal: instant 200 ms fade navigate (no rocket)
  const navigate = useNavigate();
  function goParent() {
    navigate('/parent/login');
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem',
        position: 'relative',
        zIndex: 0,
      }}
    >
      <StarBackground intensity="full" />

      {/* Child-portal rocket overlay — rendered via React portal into document.body */}
      <ChildPortalLaunchPortal state={launchState as any} />

      {/* ── Language toggle — top right ── */}
      <div
        style={{
          position: 'fixed',
          top: '1.25rem',
          right: '1.25rem',
          display: 'flex',
          gap: '0.5rem',
          zIndex: 10,
        }}
      >
        <LangButton lang="en" label="EN" current={i18n.language} onChange={i18n.changeLanguage} />
        <LangButton lang="hi" label="HI" current={i18n.language} onChange={i18n.changeLanguage} />
      </div>

      {/* ── Centre card ── */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.75rem',
          maxWidth: '520px',
          width: '100%',
          textAlign: 'center',
          position: 'relative',
          zIndex: 2,
        }}
      >
        {/* Logo mark + title */}
        <motion.div variants={fadeRise} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <NeuroLexiaLogo size={64} label={t('aria_logo', { ns: 'child', defaultValue: 'NeuroLexia logo mark' })} />
          <h1
            className="nl-title-gold"
            style={{
              fontSize: 'clamp(2.2rem, 6vw, 3.2rem)',
              margin: 0,
              letterSpacing: '0.04em',
              lineHeight: 1.15,
              fontWeight: 700,
            }}
          >
            {t('app_name')}
          </h1>
        </motion.div>

        {/* Tagline */}
        <motion.p
          variants={fadeRise}
          style={{
            color: 'var(--color-text)',
            fontSize: 'clamp(1.1rem, 3vw, 1.3rem)',
            lineHeight: 1.8,
            margin: 0,
            letterSpacing: '0.06em',
          }}
          lang={i18n.language === 'hi' ? 'hi' : undefined}
        >
          {t('tagline')}
        </motion.p>

        {/* Portal buttons */}
        <motion.div
          variants={fadeRise}
          style={{
            display: 'flex',
            gap: '1rem',
            flexWrap: 'wrap',
            justifyContent: 'center',
            width: '100%',
          }}
        >
          {/*
           * Parent Portal — plain instant navigate.
           * No rocket, no transition overlay, no TransitionPage.
           */}
          <GlowButton
            variant="accent"
            size="lg"
            style={{ flex: '1 1 200px' }}
            onClick={goParent}
          >
            <ParentIcon width={20} height={20} />
            {t('parent_portal')}
            <ArrowIcon width={16} height={16} style={{ opacity: 0.7 }} />
          </GlowButton>

          {/*
           * Child Portal — triggers the cartoon rocket launch overlay.
           * The overlay mounts into document.body via a React portal.
           */}
          <GlowButton
            variant="highlight"
            size="lg"
            style={{ flex: '1 1 200px' }}
            onClick={launchState.launchToChildPortal}
          >
            <ChildIcon width={20} height={20} />
            {t('child_portal')}
            <ArrowIcon width={16} height={16} style={{ opacity: 0.7 }} />
          </GlowButton>
        </motion.div>
      </motion.div>

      {/* ── Dev-only API status badge ── */}
      {import.meta.env.DEV && <ApiStatusBadge />}
    </div>
  );
}

function LangButton({
  lang,
  label,
  current,
  onChange,
}: {
  lang: string;
  label: string;
  current: string;
  onChange: (l: string) => void;
}) {
  const active = current === lang || current.startsWith(lang);
  return (
    <button
      onClick={() => onChange(lang)}
      aria-pressed={active}
      title={lang === 'en' ? 'English' : 'हिन्दी'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: '0.45rem 0.9rem',
        background: active ? 'var(--color-highlight)' : 'rgba(13,16,53,0.85)',
        color: active ? '#0d0e1a' : 'var(--color-text)',
        border: '1.5px solid var(--color-highlight)',
        borderRadius: '9999px',
        fontWeight: 700,
        cursor: 'pointer',
        minHeight: '44px',
        fontSize: '0.9rem',
        backdropFilter: 'blur(4px)',
        transition: 'background 0.25s, color 0.25s',
        letterSpacing: '0.06em',
      }}
    >
      <GlobeIcon width={14} height={14} />
      {label}
    </button>
  );
}

function ApiStatusBadge() {
  const { t } = useTranslation('common');
  const [ok, setOk] = useState<boolean | null>(null);
  const [env, setEnv] = useState<string>('');

  useEffect(() => {
    // Use relative URL so it goes through the Vite proxy (no cross-origin)
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => { setOk(true); setEnv(d.env); })
      .catch(() => { setOk(false); setEnv(''); });
  }, []);

  const dotClass =
    ok === null ? 'nl-status-dot nl-status-dot--wait' :
    ok          ? 'nl-status-dot nl-status-dot--ok' :
                  'nl-status-dot nl-status-dot--error';

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        bottom: '0.75rem',
        left: '0.75rem',
        padding: '0.3rem 0.75rem',
        borderRadius: '0.4rem',
        background: 'rgba(13,16,53,0.78)',
        border: '1px solid var(--color-border)',
        color: 'var(--color-muted)',
        fontSize: '0.72rem',
        backdropFilter: 'blur(4px)',
        zIndex: 10,
        display: 'flex',
        alignItems: 'center',
        gap: '0.45rem',
        letterSpacing: '0.04em',
      }}
    >
      <span className={dotClass} />
      {ok === null ? t('api_status_checking') : ok ? t('api_status_ok', { env }) : t('api_status_error')}
    </div>
  );
}

// ── Theme applier ─────────────────────────────────────────────────────────────

const ALL_THEME_CLASSES_APP = [
  'theme-mercury', 'theme-venus', 'theme-earth', 'theme-mars',
  'theme-jupiter', 'theme-saturn', 'theme-uranus', 'theme-neptune',
  'theme-aurora', 'theme-void',
];

function ThemeApplier() {
  const profile = useChildStore((s) => s.profile);

  // Apply active_theme (set by child via ThemePicker, persisted in DB)
  useEffect(() => {
    const theme = profile?.active_theme ?? 'default';
    document.body.classList.remove(...ALL_THEME_CLASSES_APP);
    if (theme && theme !== 'default') {
      document.body.classList.add(`theme-${theme}`);
    }
  }, [profile?.active_theme]);

  useEffect(() => {
    const font = profile?.preferred_font ?? 'opendyslexic';
    document.body.classList.remove('font-opendyslexic', 'font-atkinson', 'font-default');
    document.body.classList.add(`font-${font}`);
  }, [profile?.preferred_font]);

  return null;
}

// ── Child portal root — single pointerdown listener provides click sounds ─────

/**
 * Thin layout wrapper rendered for all /child/* routes.
 * Attaches one capture-phase pointerdown listener that plays a UI click sound
 * on any interactive element (button, [role=button], a, [data-click-sound])
 * unless the element carries [data-no-click-sound].
 * Uses a zero-size fragment so it adds no DOM nodes of its own.
 */
function ChildPortalRoot() {
  const ref = useRef<HTMLDivElement>(null);
  useClickSound(ref);
  return (
    <div ref={ref} data-child-portal style={{ display: 'contents' }}>
      <Outlet />
    </div>
  );
}

// ── JWT expiry watcher — logs parent out when token expires ───────────────────

function JwtExpiryWatcher() {
  const { parentToken, logoutParent } = useAuthStore();

  useEffect(() => {
    if (!parentToken) return;
    try {
      const payload = JSON.parse(atob(parentToken.split('.')[1]));
      if (!payload.exp) return;
      const msUntilExpiry = payload.exp * 1000 - Date.now();
      if (msUntilExpiry <= 0) { logoutParent(); return; }
      const timer = setTimeout(logoutParent, msUntilExpiry);
      return () => clearTimeout(timer);
    } catch { /* ignore malformed tokens */ }
  }, [parentToken, logoutParent]);

  return null;
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ThemeApplier />
      <JwtExpiryWatcher />
      <Routes>
      {/* Landing */}
      <Route path="/" element={<HomePage />} />

      {/* Parent portal — Phase 1 (instant navigate, no rocket) */}
      <Route path="/parent/login"    element={<ParentLogin />} />
      <Route path="/parent/register" element={<ParentRegister />} />
      <Route
        path="/parent/dashboard"
        element={
          <ProtectedParentRoute>
            <ParentDashboard />
          </ProtectedParentRoute>
        }
      />
      <Route
        path="/parent/children/new"
        element={
          <ProtectedParentRoute>
            <ChildProfileForm />
          </ProtectedParentRoute>
        }
      />
      <Route
        path="/parent/children/:id/edit"
        element={
          <ProtectedParentRoute>
            <ChildProfileForm />
          </ProtectedParentRoute>
        }
      />
      <Route
        path="/parent/reports/:childId"
        element={
          <ProtectedParentRoute>
            <Reports />
          </ProtectedParentRoute>
        }
      />
      {/* Legacy /parent/* catch → login */}
      <Route path="/parent/*" element={<Navigate to="/parent/login" replace />} />

      {/* Child portal — all /child/* routes wrapped in ChildPortalRoot so   */}
      {/* a single pointerdown listener provides click sounds across every   */}
      {/* screen without touching individual components.                     */}
      <Route element={<ChildPortalRoot />}>
        {/* /child/launch kept as redirect fallback for any stale links */}
        <Route path="/child/launch"  element={<Navigate to="/child/login" replace />} />
        <Route path="/child/login"   element={<ChildLogin />} />
        <Route
          path="/child/character"
          element={
            <ProtectedChildRoute>
              <CharacterSelectChild />
            </ProtectedChildRoute>
          }
        />
        <Route
          path="/child/dashboard"
          element={
            <ProtectedChildRoute>
              <ChildDashboard />
            </ProtectedChildRoute>
          }
        />
        {/* Phase 13 — Shop */}
        <Route
          path="/child/shop"
          element={
            <ProtectedChildRoute>
              <UnlockShopPage />
            </ProtectedChildRoute>
          }
        />
        {/* Star Vault page */}
        <Route
          path="/child/stars"
          element={
            <ProtectedChildRoute>
              <StarsPage />
            </ProtectedChildRoute>
          }
        />
        {/* Phase 3 — Game routes */}
        <Route path="/child/games/trip-to-space" element={<ProtectedChildRoute><TripToSpace /></ProtectedChildRoute>} />
        <Route path="/child/games/echo-galaxy"   element={<ProtectedChildRoute><EchoGalaxy /></ProtectedChildRoute>} />
        <Route path="/child/games/astrotales"    element={<ProtectedChildRoute><Astrotales /></ProtectedChildRoute>} />
        <Route path="/child/games/word-orbit"    element={<ProtectedChildRoute><WordOrbit /></ProtectedChildRoute>} />
        <Route path="/child/games/math-mission"  element={<ProtectedChildRoute><MathMission /></ProtectedChildRoute>} />
        {/* Unknown /child/* paths → landing page (no child session = no access) */}
        <Route path="/child/*" element={<Navigate to="/" replace />} />
      </Route>

      {/* Dev-only character preview — not linked from UI */}
      {(import.meta.env.VITE_APP_ENV === 'development' || import.meta.env.DEV) && (
        <Route
          path="/dev/characters"
          element={
            <Suspense fallback={null}>
              <DevCharacterPreview />
            </Suspense>
          }
        />
      )}

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
