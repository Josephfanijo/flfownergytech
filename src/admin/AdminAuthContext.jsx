import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { clearCmsCache } from '../services/cmsData';

const AdminAuthContext = createContext(null);

export function AdminAuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [adminUser, setAdminUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const verifyAdminSession = useCallback(async (currentSession) => {
    if (!currentSession?.user || !supabase) {
      setAdminUser(null);
      return false;
    }

    try {
      // 1. Verify via server endpoint if deployed on Vercel (enforces server-side check)
      try {
        const resp = await fetch('/api/admin/verify', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${currentSession.access_token}`,
          },
        });
        if (resp.status === 403 || resp.status === 401) {
          await supabase.auth.signOut();
          setSession(null);
          setAdminUser(null);
          setAuthError('Access denied: Your account is not authorized as an admin.');
          return false;
        }
        if (resp.ok) {
          const data = await resp.json();
          if (data.isAdmin) {
            setAdminUser({ email: data.email, role: data.role, id: currentSession.user.id });
            setAuthError('');
            return true;
          }
        }
      } catch {
        // Local Vite dev server may not serve /api/*; fall through to RLS-protected check
      }

      // 2. Verify via RLS-protected admin_users query
      const { data: row, error } = await supabase
        .from('admin_users')
        .select('id, email, role, is_active')
        .eq('is_active', true)
        .maybeSingle();

      if (error || !row) {
        await supabase.auth.signOut();
        setSession(null);
        setAdminUser(null);
        setAuthError('Access denied: Your account is not authorized as an admin.');
        return false;
      }

      setAdminUser({ email: row.email, role: row.role, id: currentSession.user.id });
      setAuthError('');
      return true;
    } catch {
      setAdminUser(null);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session: initialSession } }) => {
      if (!mounted) return;
      setSession(initialSession);
      if (initialSession) {
        await verifyAdminSession(initialSession);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (event === 'SIGNED_OUT' || !nextSession) {
        setAdminUser(null);
        setLoading(false);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        await verifyAdminSession(nextSession);
        if (mounted) setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [verifyAdminSession]);

  const signIn = async (email, password) => {
    if (!supabase) {
      return { error: 'Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.' };
    }
    setAuthError('');
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      return { error: error.message };
    }
    const ok = await verifyAdminSession(data.session);
    if (!ok) {
      return { error: 'Access denied: This account is not in the authorized admin list.' };
    }
    return { error: null };
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    clearCmsCache();
    setSession(null);
    setAdminUser(null);
    try {
      sessionStorage.clear();
    } catch {
      // ignore
    }
  };

  const sendPasswordReset = async (email) => {
    if (!supabase) {
      return { error: 'Supabase is not configured.' };
    }
    const redirectTo = `${window.location.origin}/admin/login`;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    return { error: error ? error.message : null };
  };

  const updatePassword = async (newPassword) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error: error ? error.message : null };
  };

  return (
    <AdminAuthContext.Provider
      value={{
        session,
        adminUser,
        loading,
        authError,
        setAuthError,
        signIn,
        signOut,
        sendPasswordReset,
        updatePassword,
        isConfigured: isSupabaseConfigured,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
