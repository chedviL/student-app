import { vi, describe, it, expect, beforeEach } from 'vitest';
import { render, renderHook, screen, act } from '@testing-library/react';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
      updateUser: vi.fn(),
    },
  },
}));

import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { useAuth } from '../../context/AuthContext';
import { AuthProvider } from '../../context/AuthProvider';
import { supabase } from '../../lib/supabaseClient';

const mockOnAuthStateChange = vi.mocked(supabase.auth.onAuthStateChange);
const mockSignInWithPassword = vi.mocked(supabase.auth.signInWithPassword);

type AuthCallback = (event: AuthChangeEvent, session: Session | null) => void | Promise<void>;
type SignInResult = Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>;

// only the parts of the Supabase answers that AuthProvider reads
const subscription = { data: { subscription: { unsubscribe: vi.fn() } } } as unknown as
  ReturnType<typeof supabase.auth.onAuthStateChange>;
const signInResult = (error: { message: string } | null) => ({ error }) as unknown as SignInResult;

function TestConsumer() {
  const { user, session, loading } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="user">{user?.email ?? 'null'}</span>
      <span data-testid="session">{session ? 'has-session' : 'no-session'}</span>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('starts in loading state', () => {
    mockOnAuthStateChange.mockReturnValue(subscription);
    render(<AuthProvider><TestConsumer /></AuthProvider>);
    expect(screen.getByTestId('loading').textContent).toBe('true');
  });

  it('sets loading=false after auth state resolves with no session', async () => {
    let callback: AuthCallback = () => {};
    mockOnAuthStateChange.mockImplementation((cb) => {
      callback = cb;
      return subscription;
    });
    render(<AuthProvider><TestConsumer /></AuthProvider>);
    await act(async () => { callback('SIGNED_OUT', null); });
    expect(screen.getByTestId('loading').textContent).toBe('false');
    expect(screen.getByTestId('session').textContent).toBe('no-session');
  });

  it('sets session when auth state resolves with session', async () => {
    const fakeSession = { user: { email: 'test@test.com' } } as unknown as Session;
    let callback: AuthCallback = () => {};
    mockOnAuthStateChange.mockImplementation((cb) => {
      callback = cb;
      return subscription;
    });
    render(<AuthProvider><TestConsumer /></AuthProvider>);
    await act(async () => { callback('SIGNED_IN', fakeSession); });
    expect(screen.getByTestId('session').textContent).toBe('has-session');
    expect(screen.getByTestId('user').textContent).toBe('test@test.com');
  });

  it('signIn calls supabase.auth.signInWithPassword', async () => {
    mockOnAuthStateChange.mockReturnValue(subscription);
    mockSignInWithPassword.mockResolvedValue(signInResult(null));
    const { result: auth } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await act(async () => { await auth.current.signIn('a@b.com', 'pass'); });
    expect(mockSignInWithPassword).toHaveBeenCalledWith({ email: 'a@b.com', password: 'pass' });
  });

  it('signIn returns error message on failure', async () => {
    mockOnAuthStateChange.mockReturnValue(subscription);
    mockSignInWithPassword.mockResolvedValue(signInResult({ message: 'Invalid credentials' }));
    const { result: auth } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    let result!: string | null;
    await act(async () => { result = await auth.current.signIn('a@b.com', 'wrong'); });
    expect(result).toBe('Invalid credentials');
  });

  it('signIn returns null on success', async () => {
    mockOnAuthStateChange.mockReturnValue(subscription);
    mockSignInWithPassword.mockResolvedValue(signInResult(null));
    const { result: auth } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    let result!: string | null;
    await act(async () => { result = await auth.current.signIn('a@b.com', 'pass'); });
    expect(result).toBeNull();
  });

  it('throws if useAuth used outside AuthProvider', () => {
    function Bad() { useAuth(); return null; }
    expect(() => render(<Bad />)).toThrow('useAuth must be used inside <AuthProvider>');
  });
});
