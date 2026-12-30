'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import * as auth from '@/lib/simpleAuth';
import type { AuthResponse, ProfileChanges, SignupData, UserProfile } from '@/lib/simpleAuth';
import { supabase } from '@/lib/supabase';
import { messageOf } from '@/lib/api';

interface AuthContext {
  user: UserProfile | null;
  session: Session | null;
  /** True until the first check for an existing session has finished. */
  loading: boolean;
  isAuthenticated: boolean;
  /** Signed in, but the profile could not be loaded. Retry with refreshUser. */
  profileError: string | null;
  signUp: (data: SignupData) => Promise<AuthResponse>;
  signIn: (email: string, password: string) => Promise<AuthResponse>;
  signOut: () => Promise<void>;
  updateUserRole: (role: 'sender' | 'carrier') => Promise<{ error?: string }>;
  updateProfile: (changes: ProfileChanges) => Promise<{ error?: string }>;
  refreshUser: () => Promise<void>;
}

const Context = createContext<AuthContext | undefined>(undefined);

export function SimpleAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const currentId = useRef<string | null>(null);

  const refreshUser = useCallback(async () => {
    const id = currentId.current;
    try {
      const profile = await auth.loadProfile();
      if (currentId.current !== id) return; // signed out or switched account meanwhile
      setUser(profile);
      setProfileError(null);
    } catch (error) {
      if (currentId.current === id) setProfileError(messageOf(error));
    }
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      const id = next?.user.id ?? null;
      setSession(next);
      if (!id) {
        currentId.current = null;
        setUser(null);
        setProfileError(null);
        setLoading(false);
        return;
      }
      if (id === currentId.current) return; // token refresh or tab focus
      currentId.current = id;
      setUser(null);
      // Supabase holds a lock during this callback, so calling it here directly would deadlock.
      setTimeout(() => refreshUser().finally(() => setLoading(false)), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [refreshUser]);

  const value = useMemo<AuthContext>(() => {
    const enter = async (attempt: Promise<AuthResponse>): Promise<AuthResponse> => {
      try {
        const result = await attempt;
        if (result.user && result.session) {
          currentId.current = result.user.id;
          setSession(result.session);
          setUser(result.user);
          setProfileError(null);
        }
        return result;
      } catch (error) {
        return { error: messageOf(error) };
      }
    };
    const updateProfile = async (changes: ProfileChanges) => {
      if (!user) return { error: 'Please sign in first.' };
      const result = await auth.updateProfile(user.id, changes);
      if (!result.error) await refreshUser();
      return result;
    };
    return {
      user, session, loading, profileError,
      isAuthenticated: !!user && !!session,
      signUp: data => enter(auth.signUp(data)),
      signIn: (email, password) => enter(auth.signIn(email, password)),
      signOut: async () => {
        // Local scope works offline and leaves the user's other devices signed in.
        await supabase.auth.signOut({ scope: 'local' });
      },
      updateProfile,
      updateUserRole: role => updateProfile({ role }),
      refreshUser,
    };
  }, [user, session, loading, profileError, refreshUser]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSimpleAuth(): AuthContext {
  const context = useContext(Context);
  if (!context) throw new Error('useSimpleAuth must be used within a SimpleAuthProvider');
  return context;
}
