import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { ReactNode } from 'react';
import { Splash } from '../components/common/Loading';

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();

  // wait until we know if there is a saved login
  if (loading) return <Splash />;

  if (!session) return <Navigate to="/login" replace />;

  return <>{children}</>;
}
