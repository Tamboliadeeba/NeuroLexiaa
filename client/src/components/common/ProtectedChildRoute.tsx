/**
 * ProtectedChildRoute.tsx
 *
 * Wraps child-portal routes.
 * - If no child token in sessionStorage → redirects to /child/login
 * - If token is expired → redirects to /child/login
 */

import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuthStore } from '../../store/authStore';

function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.exp ? payload.exp * 1000 < Date.now() : false;
  } catch {
    return true;
  }
}

export default function ProtectedChildRoute({ children }: { children: ReactNode }) {
  const childToken = useAuthStore((s) => s.childToken);

  if (!childToken || isTokenExpired(childToken)) {
    // No child session → land on the root landing page (Child Portal + Parent Portal).
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
