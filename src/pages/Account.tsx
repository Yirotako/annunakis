import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useAsync, useRun } from '@/lib/hooks';
import { fdate, money, s as fs } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { Card, Flash, H1 } from '@/components/ui';

const STATUS: Record<string, string> = { pending: 'Pendiente', confirmed: 'Confirmado', preparing: 'Preparando', shipped: 'Enviado', delivered: 'Entregado', cancelled: 'Cancelado' };
const PAY: Record<string, string> = { unpaid: 'Sin pagar', pending_review: 'En revisión', paid: 'Pagado', failed: 'Fallido', refunded: 'Reembolsado' };
type Addr = { id: string; full_name: string; phone: string; street: string; city: string; state: string; postal_code: string; is_default: boolean };
type Ord = { id: string; order_number: string; status: string; payment_status: string; payment_method: string | null; public_token: string; total: number; tracking_number: string | null; created_at: string };
const I = ({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className="block text-sm"><span className="mb-1 block font-semibold">{label}</span><input className="input" {...p} /></label>;

export default function Account() {
  const { user, profile, isAdmin, refreshProfile } = useAuth(); const nav = useNavigate();
  const { data, reload } = useAsync(async () => {
    const [a, o] = await Promise.all([supabase.from('addresses').select('*').order('is_default', { ascending: false }), supabase.from('orders').select('id,order_number,status,payment_status,payment_method,public_token,total,tracking_number,created_at').order('created_at', { ascending: false }).limit(20)]); // RLS: solo datos propios
    return { addrs: (a.data ?? []) as Addr[], orders: (o.data ?? []) as Ord[] };
  }, [user?.id]);
  const { msg, run, busy } = useRun(() => { reload(); refreshProfile(); });
  if (!user) return null;

  const saveProfile = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(async () => {
    const name = fs(fd, 'name'); if (name.length < 2) throw new Error('Escribe tu nombre.');
    const { error } = await supabase.from('profiles').update({ full_name: name, phone: fs(fd, 'phone') || null }).eq('id', user.id); // el rol no se envía y un trigger lo protege
    if (error) throw error; }, 'Perfil actualizado.'); };
  const addAddr = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const form = e.currentTarget; run(async () => {
    const need = ['full_name', 'phone', 'street', 'city', 'state', 'postal_code']; if (need.some((k) => fs(fd, k).length < 2)) throw new Error('Completa todos los campos.');
    const { error } = await supabase.from('addresses').insert({ user_id: user.id, ...Object.fromEntries(need.map((k) => [k, fs(fd, k)])), delivery_notes: fs(fd, 'delivery_notes').slice(0, 300) || null, is_default: !data?.addrs.length });
    if (error) throw error; form.reset(); }, 'Dirección guardada.'); };
  const setDefault = (id: string) => run(async () => { await supabase.from('addresses').update({ is_default: false }).eq('user_id', user.id); const { error } = await supabase.from('addresses').update({ is_default: true }).eq('id', id); if (error) throw error; }, 'Dirección principal actualizada.');
  const delAddr = (id: string) => run(async () => { const { error } = await supabase.from('addresses').delete().eq('id', id); if (error) throw error; }, 'Dirección eliminada.');
  const logout = async () => { await supabase.auth.signOut(); nav('/'); };

  return (
    <div className="container-x space-y-10 py-8 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><H1>Mi cuenta</H1><p className="-mt-3 text-sm text-ink/60">{user.email}</p></div>
        <div className="flex gap-3">{isAdmin && <Link to="/admin" className="btn-primary">Panel admin</Link>}<button onClick={logout} className="btn-outline">Cerrar sesión</button></div></div>
      <Flash m={msg} />
      <section className="grid gap-8 lg:grid-cols-2">
        <Card title="Perfil"><form key={profile?.full_name ?? ''} onSubmit={saveProfile} className="space-y-3"><I label="Nombre" name="name" defaultValue={profile?.full_name ?? ''} required maxLength={100} /><I label="Teléfono" name="phone" type="tel" defaultValue={profile?.phone ?? ''} maxLength={30} /><button disabled={busy} className="btn-primary w-full">Guardar perfil</button></form></Card>
        <Card title="Direcciones">
          <ul className="mb-5 space-y-3 text-sm">{(data?.addrs ?? []).map((a) => (
            <li key={a.id} className="rounded-xl border border-ink/10 p-3"><p className="font-semibold">{a.full_name} {a.is_default && <span className="ml-1 rounded-full bg-brand px-2 py-0.5 text-[10px] text-white">Principal</span>}</p><p>{a.street}, {a.city}, {a.state} {a.postal_code}</p>
              <div className="mt-2 flex gap-4 text-xs">{!a.is_default && <button onClick={() => setDefault(a.id)} className="underline">Hacer principal</button>}<button onClick={() => delAddr(a.id)} className="underline">Eliminar</button></div></li>))}
            {!data?.addrs.length && <li className="text-ink/60">Aún no tienes direcciones guardadas.</li>}</ul>
          <form onSubmit={addAddr} className="grid gap-3 sm:grid-cols-2"><I label="Nombre de quien recibe" name="full_name" required /><I label="Teléfono" name="phone" type="tel" required /><div className="sm:col-span-2"><I label="Calle y número" name="street" required /></div><I label="Ciudad" name="city" required /><I label="Estado" name="state" required /><I label="Código postal" name="postal_code" required maxLength={10} /><I label="Referencias" name="delivery_notes" maxLength={300} /><button disabled={busy} className="btn-primary sm:col-span-2">Agregar dirección</button></form>
        </Card>
      </section>
      <section><h2 className="mb-4 font-bold uppercase tracking-widest">Mis pedidos</h2>
        {data?.orders.length ? <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card"><table className="w-full text-left text-sm"><thead className="border-b border-ink/10 text-xs uppercase text-ink/60"><tr><th className="p-3">Pedido</th><th>Fecha</th><th>Estado</th><th>Pago</th><th>Guía</th><th className="pr-3 text-right">Total</th></tr></thead>
          <tbody>{data.orders.map((o) => <tr key={o.id} className="border-b border-ink/5 last:border-0"><td className="p-3 font-semibold">{o.order_number}{o.payment_method === 'bank_transfer' && o.payment_status !== 'paid' && o.status !== 'cancelled' && <Link className="ml-2 text-xs font-normal underline" to={`/pedido/confirmacion?n=${o.order_number}&t=${o.public_token}`}>Pagar / comprobante</Link>}</td><td>{fdate(o.created_at)}</td><td>{STATUS[o.status]}</td><td>{PAY[o.payment_status]}</td><td>{o.tracking_number ?? '—'}</td><td className="pr-3 text-right">{money(Number(o.total))}</td></tr>)}</tbody></table></div>
          : <p className="text-sm text-ink/60">Todavía no tienes pedidos.</p>}</section>
    </div>
  );
}
