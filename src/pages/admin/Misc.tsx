import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAsync, useRun } from '@/lib/hooks';
import { fdate, money, num, s, slugify, chk } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { Card, Flash, H1, Loading, Stat, Th } from '@/components/ui';

export function Categories() {
  const { data, error, reload } = useAsync(async () => (await supabase.from('categories').select('*').order('sort_order')).data ?? [], []);
  const { msg, run } = useRun(reload);
  if (!data) return <Loading error={error} />;
  const save = (id?: string) => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const form = e.currentTarget; run(async () => {
    const name = s(fd, 'name'), order = num(fd, 'sort_order') ?? 0; if (name.length < 2 || !Number.isInteger(order)) throw new Error('Nombre u orden inválido.');
    const row = { name, slug: slugify(s(fd, 'slug') || name), sort_order: order, is_active: id ? chk(fd, 'is_active') : true };
    const { error: er } = id ? await supabase.from('categories').update(row).eq('id', id) : await supabase.from('categories').insert(row); if (er) throw er; if (!id) form.reset(); }, 'Categoría guardada.'); };
  return (
    <div className="max-w-3xl space-y-6"><H1>Categorías</H1><Flash m={msg} />
      <Card title="Nueva categoría"><form onSubmit={save()} className="flex flex-wrap items-end gap-2"><input name="name" placeholder="Nombre" required className="input w-48" /><input name="slug" placeholder="slug (opcional)" className="input w-40" /><input name="sort_order" type="number" defaultValue={0} aria-label="Orden" className="input w-20" /><button className="btn-primary">Crear</button></form></Card>
      <Card title="Existentes"><ul className="space-y-2">{data.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-2"><form onSubmit={save(c.id)} className="flex flex-1 flex-wrap items-center gap-2"><input name="name" defaultValue={c.name} className="input w-44" /><input name="slug" defaultValue={c.slug} className="input w-36" /><input name="sort_order" type="number" defaultValue={c.sort_order} aria-label="Orden" className="input w-20" /><label className="flex items-center gap-1 text-xs"><input type="checkbox" name="is_active" defaultChecked={c.is_active} /> Activa</label><button className="btn-outline px-3 py-2 text-xs">Guardar</button></form>
          <button onClick={() => run(async () => { const { error: er } = await supabase.from('categories').delete().eq('id', c.id); if (er) throw er; }, 'Categoría eliminada (sus productos quedan sin categoría).')} className="text-xs text-red-700 underline">Eliminar</button></li>))}
        {!data.length && <li className="text-sm text-ink/60">Sin categorías.</li>}</ul></Card>
    </div>
  );
}

export function Coupons() {
  const { data, error, reload } = useAsync(async () => (await supabase.from('coupons').select('*').order('created_at', { ascending: false })).data ?? [], []);
  const { msg, run } = useRun(reload);
  if (!data) return <Loading error={error} />;
  const date = (v: string) => { if (!v) return null; const d = new Date(v); if (Number.isNaN(+d)) throw new Error('Fechas inválidas.'); return d.toISOString(); };
  const create = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const form = e.currentTarget; run(async () => {
    const code = s(fd, 'code').toUpperCase().replace(/\s+/g, ''), kind = s(fd, 'kind'), val = num(fd, 'value'), min = num(fd, 'min_purchase') ?? 0, max = num(fd, 'max_uses');
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) throw new Error('El código debe tener 3-30 letras, números, guion o guion bajo.');
    if (val === null || Number.isNaN(val) || val <= 0 || (kind === 'percent' && val > 100)) throw new Error('Valor de descuento inválido.');
    if (Number.isNaN(min) || min < 0 || (max !== null && (!Number.isInteger(max) || max < 1))) throw new Error('Compra mínima o límite de usos inválido.');
    const from = date(s(fd, 'starts_at')), to = date(s(fd, 'ends_at')); if (from && to && from > to) throw new Error('Fechas inválidas.');
    const { error: er } = await supabase.from('coupons').insert({ code, percent_off: kind === 'percent' ? val : null, amount_off: kind === 'amount' ? val : null, min_purchase: min, max_uses: max, starts_at: from, ends_at: to }); if (er) throw er; form.reset(); }, 'Cupón creado.'); };
  const L = ({ t, children }: { t: string; children: React.ReactNode }) => <label className="block text-xs font-semibold">{t}{children}</label>;
  return (
    <div className="space-y-6"><H1>Cupones</H1><Flash m={msg} />
      <Card title="Nuevo cupón"><form onSubmit={create} className="grid gap-3 sm:grid-cols-3">
        <L t="Código"><input name="code" required placeholder="BIENVENIDA10" className="input mt-1 uppercase" /></L><L t="Tipo"><select name="kind" className="input mt-1"><option value="percent">Porcentaje (%)</option><option value="amount">Monto fijo</option></select></L><L t="Valor"><input name="value" type="number" step="0.01" min="0.01" required className="input mt-1" /></L>
        <L t="Compra mínima"><input name="min_purchase" type="number" step="0.01" min="0" defaultValue={0} className="input mt-1" /></L><L t="Límite de usos (vacío = ilimitado)"><input name="max_uses" type="number" min="1" className="input mt-1" /></L><span />
        <L t="Vigente desde"><input name="starts_at" type="datetime-local" className="input mt-1" /></L><L t="Vigente hasta"><input name="ends_at" type="datetime-local" className="input mt-1" /></L><div className="flex items-end"><button className="btn-primary w-full">Crear cupón</button></div></form></Card>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card"><table className="w-full text-left text-sm"><thead className="border-b border-ink/10"><tr><Th>Código</Th><Th>Descuento</Th><Th>Mínimo</Th><Th>Usos</Th><Th>Vigencia</Th><Th>Estado</Th><Th /></tr></thead>
        <tbody>{data.map((c) => <tr key={c.id} className="border-b border-ink/5 last:border-0"><td className="p-3 font-semibold">{c.code}</td><td>{c.percent_off != null ? `${c.percent_off}%` : money(Number(c.amount_off))}</td><td>{money(Number(c.min_purchase))}</td><td>{c.uses_count}{c.max_uses ? ` / ${c.max_uses}` : ''}</td><td className="text-xs">{c.starts_at ? fdate(c.starts_at) : '—'} → {c.ends_at ? fdate(c.ends_at) : '—'}</td><td>{c.is_active ? 'Activo' : 'Inactivo'}</td>
          <td className="space-x-3 pr-3 text-right text-xs"><button className="underline" onClick={() => run(async () => { await supabase.from('coupons').update({ is_active: !c.is_active }).eq('id', c.id); }, 'Cupón actualizado.')}>{c.is_active ? 'Desactivar' : 'Activar'}</button><button className="text-red-700 underline" onClick={() => run(async () => { const { error: er } = await supabase.from('coupons').delete().eq('id', c.id); if (er) throw new Error('No se pudo eliminar; desactívalo.'); }, 'Cupón eliminado.')}>Eliminar</button></td></tr>)}
          {!data.length && <tr><td colSpan={7} className="p-6 text-center text-ink/60">Sin cupones.</td></tr>}</tbody></table></div>
    </div>
  );
}

export function Customers() {
  const [q, setQ] = useState('');
  const { data, error } = useAsync(async () => (await supabase.from('profiles').select('id,full_name,email,phone,created_at').eq('role', 'customer').order('created_at', { ascending: false }).limit(500)).data ?? [], []);
  if (!data) return <Loading error={error} />;
  const list = data.filter((c) => !q || `${c.full_name} ${c.email}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><H1>Clientes</H1><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="input" style={{ width: 220 }} /></div>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card"><table className="w-full text-left text-sm"><thead className="border-b border-ink/10"><tr><Th>Nombre</Th><Th>Correo</Th><Th>Teléfono</Th><Th>Registro</Th></tr></thead>
        <tbody>{list.map((c) => <tr key={c.id} className="border-b border-ink/5 last:border-0"><td className="p-3"><Link className="font-semibold underline" to={`/admin/clientes/${c.id}`}>{c.full_name || '(sin nombre)'}</Link></td><td>{c.email}</td><td>{c.phone ?? '—'}</td><td>{fdate(c.created_at)}</td></tr>)}{!list.length && <tr><td colSpan={4} className="p-6 text-center text-ink/60">Sin clientes.</td></tr>}</tbody></table></div></div>
  );
}

export function CustomerDetail() {
  const { id = '' } = useParams();
  const { data, error } = useAsync(async () => {
    const [c, o] = await Promise.all([supabase.from('profiles').select('id,full_name,email,phone,created_at').eq('id', id).eq('role', 'customer').maybeSingle(), supabase.from('orders').select('id,order_number,status,payment_status,total,created_at').eq('user_id', id).order('created_at', { ascending: false })]); // sin datos de autenticación
    return { c: c.data, orders: o.data ?? [] };
  }, [id]);
  if (!data) return <Loading error={error} />;
  if (!data.c) return <p className="p-10">Cliente no encontrado.</p>;
  const spent = data.orders.filter((o) => o.payment_status === 'paid' && o.status !== 'cancelled').reduce((a, o) => a + Number(o.total), 0);
  return (
    <div className="max-w-3xl space-y-6"><Link to="/admin/clientes" className="text-xs underline">← Clientes</Link><H1>{data.c.full_name || '(sin nombre)'}</H1>
      <div className="grid grid-cols-3 gap-3"><Stat label="Pedidos" value={data.orders.length} /><Stat label="Total pagado" value={money(spent)} /><Stat label="Registro" value={fdate(data.c.created_at)} /></div>
      <Card title="Contacto"><p className="text-sm">{data.c.email}<br />{data.c.phone ?? 'Sin teléfono'}</p></Card>
      <Card title="Historial de compras"><ul className="space-y-1 text-sm">{data.orders.map((o) => <li key={o.id} className="flex justify-between"><Link className="underline" to={`/admin/pedidos/${o.id}`}>{o.order_number}</Link><span>{fdate(o.created_at)} · {o.status} · {money(Number(o.total))}</span></li>)}{!data.orders.length && <li className="text-ink/60">Sin compras con cuenta.</li>}</ul></Card></div>
  );
}

export function Reviews() {
  const { data, error, reload } = useAsync(async () => ((await supabase.from('reviews').select('id,rating,comment,is_approved,products(name)').order('created_at', { ascending: false }).limit(100)).data ?? []) as unknown as { id: string; rating: number; comment: string | null; is_approved: boolean; products: { name: string } | null }[], []);
  const { msg, run } = useRun(reload);
  if (!data) return <Loading error={error} />;
  return (
    <div className="max-w-3xl"><H1>Opiniones</H1><Flash m={msg} />
      <ul className="space-y-3">{data.map((r) => <li key={r.id} className="rounded-2xl border border-ink/10 bg-card p-4 text-sm"><p><b>{r.products?.name}</b> · {'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} · {r.is_approved ? 'Publicada' : 'Pendiente'}</p><p className="mt-1">{r.comment}</p>
        <div className="mt-2 flex gap-3 text-xs"><button className="underline" onClick={() => run(async () => { const { error: er } = await supabase.from('reviews').update({ is_approved: !r.is_approved }).eq('id', r.id); if (er) throw er; }, 'Opinión actualizada.')}>{r.is_approved ? 'Ocultar' : 'Aprobar'}</button><button className="text-red-700 underline" onClick={() => run(async () => { const { error: er } = await supabase.from('reviews').delete().eq('id', r.id); if (er) throw er; }, 'Opinión eliminada.')}>Eliminar</button></div></li>)}
        {!data.length && <li className="text-ink/60">Aún no hay opiniones.</li>}</ul></div>
  );
}
