/**
 * PortalTransitionContext.tsx — STUB
 *
 * The old smoke/fog rocket transition was replaced by the new cartoon
 * ChildPortalLaunch component in components/transition/ChildPortalLaunch.tsx.
 *
 * This file is kept as a minimal stub so any remaining imports of
 * usePortalNavigate or PortalTransitionProvider compile without errors.
 * The child portal button in App.tsx now calls useChildPortalLaunch()
 * directly.  The parent portal uses plain navigate().
 *
 * navigateWithTransition() is a no-op wrapper around navigate() —
 * it performs an immediate navigation with no animation for anything
 * that still calls it (back-compat).
 */

import {
  createContext,
  useCallback,
  useContext,
  type ReactNode,
} from 'react';
import { useNavigate, type NavigateOptions } from 'react-router-dom';

// ── Types ─────────────────────────────────────────────────────────────────────

export type TransitionTheme = 'child' | 'parent';

export interface TransitionOpts {
  theme?:      TransitionTheme;
  navOptions?: NavigateOptions;
}

interface PortalTransitionContextValue {
  navigateWithTransition: (to: string, opts?: TransitionOpts) => boolean;
}

// ── Context ───────────────────────────────────────────────────────────────────

export const PortalTransitionContext =
  createContext<PortalTransitionContextValue | null>(null);

// ── Provider (no-op) ──────────────────────────────────────────────────────────

export function PortalTransitionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();

  const navigateWithTransition = useCallback(
    (to: string, opts?: TransitionOpts): boolean => {
      navigate(to, opts?.navOptions);
      return true;
    },
    [navigate],
  );

  return (
    <PortalTransitionContext.Provider value={{ navigateWithTransition }}>
      {children}
    </PortalTransitionContext.Provider>
  );
}

// ── Public hook ───────────────────────────────────────────────────────────────

/**
 * Back-compat stub.  Calls navigate() immediately with no animation.
 * Use useChildPortalLaunch() for the child portal cartoon transition.
 */
export function usePortalNavigate() {
  const ctx      = useContext(PortalTransitionContext);
  const navigate = useNavigate();

  const navigateWithTransition = useCallback(
    (to: string, opts?: TransitionOpts): boolean => {
      if (ctx) return ctx.navigateWithTransition(to, opts);
      navigate(to, opts?.navOptions);
      return true;
    },
    [ctx, navigate],
  );

  return { navigateWithTransition };
}
