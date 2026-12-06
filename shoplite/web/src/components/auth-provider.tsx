'use client';

import { createContext, ReactNode, useContext } from 'react';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';

export type Auth =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: User }
  | { status: 'error'; message: string };

type AuthContextValue = Auth & {
  /** Asks the server again who is signed in, for example after a request is refused. */
  refresh: () => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function signOut(): Promise<void> {
  try {
    await api('/auth/logout', { method: 'POST' });
  } finally {
    // A full page load drops everything this user had on screen.
    window.location.assign('/');
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const me = useApi<{ user: User | null }>('/auth/me');

  let auth: Auth;
  if (me.status === 'loading') auth = { status: 'loading' };
  else if (me.status === 'error') auth = { status: 'error', message: me.error.message };
  else if (me.data.user) auth = { status: 'signed-in', user: me.data.user };
  else auth = { status: 'signed-out' };

  return (
    <AuthContext.Provider value={{ ...auth, refresh: me.reload, signOut }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth needs an AuthProvider above it');
  return value;
}
