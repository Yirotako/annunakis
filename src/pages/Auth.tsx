import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { s as fs } from '@/lib/format';
import { SITE, supabase } from '@/lib/supabase';
import { Flash, H1 } from '@/components/ui';
import type { Msg } from '@/lib/hooks';

const safeNext = (v: string | null, fb = '/cuenta') => (v && v.startsWith('/') && !v.startsWith('//') && !v.includes('\\') ? v : fb);
const L = ({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className="block text-sm"><span className="mb-1 block font-semibold">{label}</span><input required className="input" {...p} /></label>;
const Shell = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="container-x max-w-md py-14"><H1>{title}</H1>{children}</div>;
function useForm(fn: (fd: FormData) => Promise<Msg | void>) {
  const [msg, setMsg] = useState<Msg>(null); const [busy, setBusy] = useState(false);
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); setBusy(true); setMsg(null); try { const m = await fn(new FormData(e.currentTarget)); if (m) setMsg(m); } catch (er) { setMsg({ error: (er as Error).message }); } finally { setBusy(false); } };
  return { msg, busy, onSubmit };
}
const Submit = ({ busy, label }: { busy: boolean; label: string }) => <button disabled={busy} className="btn-primary w-full">{busy ? 'Procesando…' : label}</button>;

export function Login() {
  const [sp] = useSearchParams(); const nav = useNavigate(); const { user } = useAuth();
  const next = safeNext(sp.get('next'));
  const f = useForm(async (fd) => {
    const { error } = await supabase.auth.signInWithPassword({ email: fs(fd, 'email').toLowerCase(), password: String(fd.get('password') ?? '') });
    if (error) return { error: 'Correo o contraseña incorrectos.' };
    nav(next, { replace: true });
  });
  if (user) return <Navigate to={next} replace />;
  return (
    <Shell title="Iniciar sesión">
      <form onSubmit={f.onSubmit} className="space-y-4">
        <L label="Correo" name="email" type="email" autoComplete="email" /><L label="Contraseña" name="password" type="password" autoComplete="current-password" />
        <Flash m={f.msg} /><Submit busy={f.busy} label="Iniciar sesión" />
        <p className="text-center text-sm"><Link to="/recuperar" className="underline">¿Olvidaste tu contraseña?</Link> · <Link to="/registro" className="underline">Crear cuenta</Link></p>
      </form>
    </Shell>
  );
}

export function Register() {
  const nav = useNavigate();
  const f = useForm(async (fd) => {
    const name = fs(fd, 'name'), password = String(fd.get('password') ?? '');
    if (name.length < 2) return { error: 'Escribe tu nombre.' };
    if (password.length < 8 || password.length > 72) return { error: 'La contraseña debe tener entre 8 y 72 caracteres.' };
    const { data, error } = await supabase.auth.signUp({ email: fs(fd, 'email').toLowerCase(), password, options: { data: { full_name: name }, emailRedirectTo: SITE } });
    if (error) return { error: 'No se pudo crear la cuenta. Intenta de nuevo.' };
    if (!data.session) return { ok: 'Te enviamos un correo para confirmar tu cuenta. Revisa tu bandeja y spam.' };
    nav('/cuenta');
  });
  return (
    <Shell title="Crear cuenta">
      <form onSubmit={f.onSubmit} className="space-y-4">
        <L label="Nombre" name="name" autoComplete="name" maxLength={100} /><L label="Correo" name="email" type="email" autoComplete="email" />
        <L label="Contraseña (mínimo 8 caracteres)" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} />
        <Flash m={f.msg} /><Submit busy={f.busy} label="Crear cuenta" />
        <p className="text-center text-sm">¿Ya tienes cuenta? <Link to="/login" className="underline">Inicia sesión</Link></p>
      </form>
    </Shell>
  );
}

export function Recover() {
  const f = useForm(async (fd) => {
    await supabase.auth.resetPasswordForEmail(fs(fd, 'email').toLowerCase(), { redirectTo: SITE });
    return { ok: 'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.' }; // misma respuesta exista o no la cuenta
  });
  return <Shell title="Recuperar contraseña"><form onSubmit={f.onSubmit} className="space-y-4"><L label="Correo" name="email" type="email" autoComplete="email" /><Flash m={f.msg} /><Submit busy={f.busy} label="Enviar enlace" /></form></Shell>;
}

export function Reset() {
  const nav = useNavigate(); const { user, loading } = useAuth();
  const f = useForm(async (fd) => {
    const p = String(fd.get('password') ?? '');
    if (p.length < 8 || p.length > 72) return { error: 'La contraseña debe tener entre 8 y 72 caracteres.' };
    if (p !== fd.get('confirm')) return { error: 'Las contraseñas no coinciden.' };
    const { error } = await supabase.auth.updateUser({ password: p });
    if (error) return { error: 'El enlace expiró. Solicita uno nuevo.' };
    nav('/cuenta');
  });
  if (!loading && !user) return <Shell title="Nueva contraseña"><p className="text-sm">Abre el enlace que te enviamos por correo, o <Link to="/recuperar" className="underline">solicita uno nuevo</Link>.</p></Shell>;
  return <Shell title="Nueva contraseña"><form onSubmit={f.onSubmit} className="space-y-4"><L label="Nueva contraseña" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} /><L label="Confirmar contraseña" name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={72} /><Flash m={f.msg} /><Submit busy={f.busy} label="Guardar contraseña" /></form></Shell>;
}
