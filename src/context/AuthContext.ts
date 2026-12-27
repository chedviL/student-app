import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

export interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  /** Returns an error message, or null when it worked */
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Returns an error message, or null when it worked */
  updatePassword: (password: string) => Promise<string | null>;
}

export const AuthContext = createContext<AuthState | null>(null);

/** Who is logged in, and the login actions. */
export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
