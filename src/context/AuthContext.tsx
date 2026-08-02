import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

interface AuthState {
  user: User | null;
  profile: Profile | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUpOwner: (email: string, password: string, name: string) => Promise<void>;
  signUpWorker: (name: string, mobile: string, password: string, role: string, photoFile?: File) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid: string) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile((data as Profile) ?? null);
  }, []);

  useEffect(() => {
    let mounted = true;
    let initialSessionHandled = false;

    // Single source of truth: getSession first, then listen for changes.
    // onAuthStateChange fires an INITIAL_SESSION event right after subscribe,
    // which would otherwise redundantly re-trigger loading + profile fetch.
    // We skip that redundant event and only react to real sign-in/sign-out.
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      initialSessionHandled = true;
      setSession(data.session);
      if (data.session) {
        loadProfile(data.session.user.id).finally(() => mounted && setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, sess) => {
      if (!mounted) return;
      // Skip the redundant INITIAL_SESSION — getSession already handled it.
      if (event === 'INITIAL_SESSION') return;
      // Ignore token refreshes — session stays valid, no reload needed.
      if (event === 'TOKEN_REFRESHED') {
        setSession(sess);
        return;
      }

      setSession(sess);
      if (sess) {
        // Set loading true so RoleRouter doesn't redirect to /auth
        // while profile is being fetched after a fresh sign-in
        setLoading(true);
        (async () => {
          await loadProfile(sess.user.id);
          if (mounted) setLoading(false);
        })();
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  async function signIn(email: string, password: string) {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoading(false);
      throw error;
    }
    // onAuthStateChange handles profile loading + setLoading(false)
  }

  async function signUpOwner(email: string, password: string, name: string) {
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      setLoading(false);
      throw error;
    }
    if (data.user) {
      await supabase.from('profiles').upsert({
        id: data.user.id,
        role: 'owner',
        name,
        email,
      });
      await loadProfile(data.user.id);
      setLoading(false);
    }
  }

  async function signUpWorker(name: string, mobile: string, password: string, role: string, photoFile?: File) {
    setLoading(true);
    let photoUrl = '';
    if (photoFile) {
      const tempPath = `temp-${Date.now()}-${photoFile.name}`;
      const { error: upErr } = await supabase.storage.from('worker-photos').upload(tempPath, photoFile, { cacheControl: '3600', upsert: true });
      if (!upErr) {
        const { data: pub } = supabase.storage.from('worker-photos').getPublicUrl(tempPath);
        photoUrl = pub.publicUrl;
      }
    }

    const { data: fnData, error: fnErr } = await supabase.functions.invoke('worker-signup', {
      body: { name, mobile, password, role, photoUrl },
    });

    if (fnErr) { setLoading(false); throw fnErr; }
    if (fnData?.error) { setLoading(false); throw new Error(fnData.error); }

    if (fnData?.session) {
      const { error: setErr } = await supabase.auth.setSession({
        access_token: fnData.session.access_token,
        refresh_token: fnData.session.refresh_token,
      });
      if (setErr) { setLoading(false); throw setErr; }
      // onAuthStateChange will fire and load profile
      if (fnData.user?.id) {
        await loadProfile(fnData.user.id);
        setLoading(false);
      }
    } else {
      setLoading(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
  }

  async function refreshProfile() {
    if (session?.user?.id) await loadProfile(session.user.id);
  }

  return (
    <AuthContext.Provider
      value={{ user: session?.user ?? null, profile, session, loading, signIn, signUpOwner, signUpWorker, signOut, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
