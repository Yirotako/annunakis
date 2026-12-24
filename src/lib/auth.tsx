import { createContext, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type Profile = { full_name: string | null; phone: string | null; role: 'customer' | 'admin' } | null;
const Ctx = createContext<{ user: User | null; profile: Profile; loading: boolean; isAdmin: boolean; refreshProfile: () => void }>({ user: null, profile: null, loading: true, isAdmin: false, refreshProfile: () => {} });
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const nav = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); if (!data.session) setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (!session) { setProfile(null); setLoading(false); }
      if (event === 'PASSWORD_RECOVERY') nav('/restablecer');
    });
    return () => sub.subscription.unsubscribe();
  }, [nav]);

  // Se consulta aparte (no dentro del callback de auth) para evitar bloqueos del cliente.
  useEffect(() => {
    if (!user) return;
    let alive = true;
    supabase.from('profiles').select('full_name,phone,role').eq('id', user.id).maybeSingle().then(({ data }) => { if (alive) { setProfile((data as Profile) ?? null); setLoading(false); } });
    return () => { alive = false; };
  }, [user, tick]);

  // OJO: isAdmin solo decide qué se MUESTRA. Los datos y acciones de admin están protegidos por RLS y funciones SQL en Supabase.
  return <Ctx.Provider value={{ user, profile, loading, isAdmin: profile?.role === 'admin', refreshProfile: () => setTick((t) => t + 1) }}>{children}</Ctx.Provider>;
}
