import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

export default function ProtectedParentRoute({ children }: Props) {
  const parentToken = useAuthStore((s) => s.parentToken);
  if (!parentToken) {
    return <Navigate to="/parent/login" replace />;
  }
  return <>{children}</>;
}
