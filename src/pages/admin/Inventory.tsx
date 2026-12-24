import { useState } from 'react';
import { useAsync, useRun } from '@/lib/hooks';
import { fdatetime, num, s } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { Card, Flash, H1, Loading, Th } from '@/components/ui';

type V = { id: string; color: string; size: string; stock: number; reserved: number; low_stock_threshold: number; is_active: boolean; products: { name: string } | null };
type M = { id: string; type: string; quantity: number; note: string | null; created_at: string; product_variants: { color: string; products: { name: string } | null } | null };
const TYPE: Record<string, string> = { purchase_in: 'Entrada', sale_out: 'Venta', reserve: 'Reserva', release: 'Liberación', adjustment: 'Ajuste' };

export default function Inventory() {
  const [f, setF] = useState<'all' | 'low' | 'out'>('all');
  const { data, error, reload } = useAsync(async () => {
    const [v, m] = await Promise.all([supabase.from('product_variants').select('id,color,size,stock,reserved,low_stock_threshold,is_active,products(name)').order('stock'), supabase.from('inventory_movements').select('id,type,quantity,note,created_at,product_variants(color,products(name))').order('created_at', { ascending: false }).limit(40)]);
    return { vs: (v.data ?? []) as unknown as V[], mv: (m.data ?? []) as unknown as M[] };
  }, []);
  const { msg, run } = useRun(reload);
  if (!data) return <Loading error={error} />;
  const avail = (v: V) => v.stock - v.reserved;
  const low = data.vs.filter((v) => v.is_active && avail(v) > 0 && avail(v) <= v.low_stock_threshold), out = data.vs.filter((v) => v.is_active && avail(v) <= 0);
  const list = f === 'low' ? low : f === 'out' ? out : data.vs;
  const move = (vid: string) => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const form = e.currentTarget; run(async () => {
    const qty = num(fd, 'qty'); if (qty === null || !Number.isInteger(qty) || qty <= 0) throw new Error('La cantidad debe ser un entero positivo.');
    const inn = s(fd, 'kind') === 'in';
    const { error: er } = await supabase.rpc('adjust_stock', { p_variant: vid, p_delta: inn ? qty : -qty, p_type: inn ? 'purchase_in' : 'adjustment', p_note: s(fd, 'note') || null });
    if (er) throw new Error(er.message.includes('check') ? 'No se puede dejar el stock negativo ni menor a lo reservado.' : 'No se pudo registrar el movimiento.'); form.reset(); }, 'Movimiento registrado.'); };
  return (
    <div className="space-y-6"><H1>Inventario</H1><Flash m={msg} />
      <div className="flex flex-wrap gap-2 text-sm"><button onClick={() => setF('all')} className="btn-outline px-4 py-2">Todos ({data.vs.length})</button><button onClick={() => setF('low')} className="btn-outline px-4 py-2">Pocas existencias ({low.length})</button><button onClick={() => setF('out')} className="btn-outline px-4 py-2">Agotados ({out.length})</button></div>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card"><table className="w-full text-left text-sm"><thead className="border-b border-ink/10"><tr><Th>Producto</Th><Th>Stock</Th><Th>Reservado</Th><Th>Disp.</Th><Th>Registrar movimiento</Th></tr></thead>
        <tbody>{list.map((v) => (
          <tr key={v.id} className="border-b border-ink/5 align-top last:border-0"><td className="p-3">{v.products?.name}<br /><span className="text-xs text-ink/60">{v.color}{v.size !== 'Única' ? ` · ${v.size}` : ''}{!v.is_active && ' · inactiva'}</span></td><td>{v.stock}</td><td>{v.reserved}</td>
            <td className={avail(v) <= 0 ? 'font-bold text-red-700' : avail(v) <= v.low_stock_threshold ? 'font-bold text-amber-700' : ''}>{avail(v)}</td>
            <td className="py-2 pr-3"><form onSubmit={move(v.id)} className="flex flex-wrap gap-1"><select name="kind" className="input w-28"><option value="in">Entrada +</option><option value="out">Ajuste −</option></select><input name="qty" type="number" min="1" required placeholder="Cant." className="input w-20" /><input name="note" placeholder="Nota" maxLength={200} className="input w-32" /><button className="btn-outline px-3 py-2 text-xs">Registrar</button></form></td></tr>))}</tbody></table></div>
      <Card title="Últimos movimientos"><ul className="space-y-1 text-sm">{data.mv.map((m) => <li key={m.id} className="flex justify-between gap-3 border-b border-ink/5 py-1"><span>{fdatetime(m.created_at)} · {TYPE[m.type]} · {m.product_variants?.products?.name} ({m.product_variants?.color}) {m.note && <i className="text-ink/60">— {m.note}</i>}</span><b>{m.quantity > 0 ? '+' : ''}{m.quantity}</b></li>)}{!data.mv.length && <li className="text-ink/60">Sin movimientos.</li>}</ul></Card>
    </div>
  );
}
