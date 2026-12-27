import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { clearPersistentState } from '../hooks/usePersistentState';
import { supabase } from '../lib/supabaseClient';
import { AuthContext } from './AuthContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // also called once at the start, with the login saved in the browser (if there is one)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, newSession) => {
      // saved list filters belong to the user who chose them
      if (event === 'SIGNED_OUT') clearPersistentState();
      setSession(newSession);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : null;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    return error ? error.message : null;
  }, []);

  const user = session?.user ?? null;
  return (
    <AuthContext.Provider value={{ user, session, loading, signIn, signOut, updatePassword }}>
      {children}
    </AuthContext.Provider>
  );
}
