import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAsync, useRun } from '@/lib/hooks';
import { fdatetime, money, s } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { Card, Flash, H1, Loading, Th } from '@/components/ui';

const ST: Record<string, string> = { pending: 'Pendiente', confirmed: 'Confirmado', preparing: 'Preparando', shipped: 'Enviado', delivered: 'Entregado', cancelled: 'Cancelado' };
const PAYL: Record<string, string> = { unpaid: 'Sin pagar', pending_review: 'En revisión', paid: 'Pagado', failed: 'Fallido', refunded: 'Reembolsado' };
const METHOD: Record<string, string> = { mercadopago: 'Mercado Pago', bank_transfer: 'Transferencia', whatsapp: 'WhatsApp', cash: 'Efectivo' };
type O = { id: string; order_number: string; status: string; payment_status: string; channel: string; customer_name: string; total: number; created_at: string; is_test: boolean };

export function Orders() {
  const [sp] = useSearchParams();
  const status = sp.get('status') ?? '', channel = sp.get('channel') ?? '';
  const { data, error } = useAsync(async () => {
    let q = supabase.from('orders').select('id,order_number,status,payment_status,payment_method,channel,customer_name,total,created_at,is_test').order('created_at', { ascending: false }).limit(200);
    if (ST[status]) q = q.eq('status', status); if (channel === 'web' || channel === 'whatsapp') q = q.eq('channel', channel);
    return ((await q).data ?? []) as unknown as O[];
  }, [status, channel]);
  return (
    <div><H1>Pedidos</H1>
      <div className="mb-4 flex flex-wrap gap-2 text-xs"><Link to="/admin/pedidos" className="btn-outline px-3 py-1.5">Todos</Link>{Object.entries(ST).map(([k, v]) => <Link key={k} to={`/admin/pedidos?status=${k}`} className="btn-outline px-3 py-1.5">{v}</Link>)}<Link to="/admin/pedidos?channel=whatsapp" className="btn-outline px-3 py-1.5">WhatsApp</Link></div>
      {!data ? <Loading error={error} /> : <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card"><table className="w-full text-left text-sm"><thead className="border-b border-ink/10"><tr><Th>Pedido</Th><Th>Cliente</Th><Th>Canal</Th><Th>Estado</Th><Th>Pago</Th><Th right>Total</Th></tr></thead>
        <tbody>{data.map((o) => <tr key={o.id} className="border-b border-ink/5 last:border-0"><td className="p-3"><Link to={`/admin/pedidos/${o.id}`} className="font-semibold underline">{o.order_number}</Link>{o.is_test && <span className="ml-1 rounded bg-amber-200 px-1 text-[10px] font-bold">PRUEBA</span>}<br /><span className="text-xs text-ink/50">{fdatetime(o.created_at)}</span></td><td>{o.customer_name}</td><td>{o.channel === 'whatsapp' ? 'WhatsApp' : 'Web'}</td><td>{ST[o.status]}</td><td>{PAYL[o.payment_status]}</td><td className="pr-3 text-right font-semibold">{money(Number(o.total))}</td></tr>)}
          {!data.length && <tr><td colSpan={6} className="p-6 text-center text-ink/60">Sin pedidos.</td></tr>}</tbody></table></div>}
    </div>
  );
}

type Full = Record<string, any> & { order_items: { id: string; product_name: string; color: string; size: string; unit_price: number; quantity: number }[]; payments: { id: string; provider: string; status: string; amount: number; receipt_path: string | null; provider_payment_id: string | null; created_at: string; url?: string | null }[]; coupons: { code: string } | null }; // eslint-disable-line @typescript-eslint/no-explicit-any

export function OrderDetail() {
  const { id = '' } = useParams();
  const { data: o, error, reload } = useAsync(async () => {
    const { data } = await supabase.from('orders').select('*, order_items(*), payments(*), coupons(code)').eq('id', id).maybeSingle();
    if (!data) return null;
    const full = data as unknown as Full;
    full.payments = await Promise.all(full.payments.map(async (p) => ({ ...p, url: p.receipt_path ? (await supabase.storage.from('receipts').createSignedUrl(p.receipt_path, 600)).data?.signedUrl ?? null : null }))); // URL firmada de 10 min (solo admin)
    return full;
  }, [id]);
  const { msg, run, busy } = useRun(reload);
  if (o === undefined || (o === null && !error)) return <Loading error={error} />;
  if (!o) return error ? <Loading error={error} /> : <p className="p-10">Pedido no encontrado.</p>;
  const setStatus = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(async () => {
    const { error: er } = await supabase.rpc('admin_set_order_status', { p_order: o.id, p_status: s(fd, 'status'), p_tracking: s(fd, 'tracking') || null });
    if (er) throw new Error(er.message.includes('OUT_OF_STOCK') ? 'No hay existencias suficientes para confirmar este pedido.' : er.message.includes('ORDER_CANCELLED') ? 'Un pedido cancelado no se puede reactivar; crea uno nuevo.' : 'No se pudo cambiar el estado.'); }, 'Estado actualizado.'); };
  const markPay = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(async () => {
    const { error: er } = await supabase.rpc('admin_mark_payment', { p_order: o.id, p_status: s(fd, 'payment_status'), p_note: s(fd, 'note') || null }); if (er) throw new Error('No se pudo actualizar el pago.'); }, 'Pago actualizado.'); };
  return (
    <div className="max-w-4xl space-y-6">
      <div><Link to="/admin/pedidos" className="text-xs underline">← Pedidos</Link><h1 className="text-3xl font-black uppercase tracking-tight">{o.order_number}</h1>
        <p className="text-sm text-ink/60">{fdatetime(o.created_at)} · {o.channel === 'whatsapp' ? 'WhatsApp' : 'Web'} · {METHOD[o.payment_method ?? ''] ?? '—'} · Inventario: {o.stock_state === 'none' ? 'sin reservar' : o.stock_state === 'reserved' ? 'reservado' : 'descontado'}</p></div>
      <Flash m={msg} />
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Comprador"><p className="text-sm">{o.customer_name}<br />{o.customer_email}<br />{o.customer_phone}</p></Card>
        <Card title="Entrega"><p className="text-sm">{o.shipping_street ? <>{o.shipping_street}<br />{o.shipping_city}, {o.shipping_state} {o.shipping_postal_code}<br />{o.delivery_notes && <i>{o.delivery_notes}</i>}</> : 'Sin dirección (pedido por WhatsApp: confirmar con el cliente).'}</p></Card>
      </div>
      <Card title="Productos">
        <ul className="space-y-1 text-sm">{o.order_items.map((i) => <li key={i.id} className="flex justify-between"><span>{i.quantity} × {i.product_name} ({i.color}{i.size !== 'Única' ? `, ${i.size}` : ''})</span><span>{money(Number(i.unit_price) * i.quantity)}</span></li>)}</ul>
        <dl className="mt-3 space-y-1 border-t border-ink/10 pt-3 text-sm"><div className="flex justify-between"><dt>Subtotal</dt><dd>{money(Number(o.subtotal))}</dd></div>{Number(o.discount_total) > 0 && <div className="flex justify-between"><dt>Descuento {o.coupons?.code && `(${o.coupons.code})`}</dt><dd>−{money(Number(o.discount_total))}</dd></div>}<div className="flex justify-between"><dt>Envío</dt><dd>{money(Number(o.shipping_total))}</dd></div><div className="flex justify-between text-lg font-black"><dt>Total</dt><dd>{money(Number(o.total))}</dd></div></dl>
      </Card>
      <Card title="Estado del pedido">
        <p className="mb-3 text-sm">Actual: <b>{ST[o.status]}</b>{o.tracking_number && <> · Guía: <b>{o.tracking_number}</b></>}</p>
        <form onSubmit={setStatus} className="flex flex-wrap items-end gap-2"><label className="text-xs font-semibold">Nuevo estado<select name="status" defaultValue={o.status} className="input mt-1">{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><label className="text-xs font-semibold">Número de guía<input name="tracking" defaultValue={o.tracking_number ?? ''} maxLength={80} className="input mt-1" /></label><button disabled={busy} className="btn-primary">Actualizar</button></form>
        <p className="mt-3 text-xs text-ink/60">Confirmar descuenta el inventario (convierte la reserva en venta). Cancelar libera o devuelve las piezas. Un pedido cancelado no se reactiva.</p>
      </Card>
      <Card title="Pago">
        <p className="mb-3 text-sm">Estado de pago: <b>{PAYL[o.payment_status]}</b></p>
        <ul className="mb-4 space-y-2 text-sm">{o.payments.map((p) => <li key={p.id} className="rounded-xl border border-ink/10 p-3">{METHOD[p.provider]} · {PAYL[p.status]} · {money(Number(p.amount))} · {fdatetime(p.created_at)}{p.provider_payment_id && <span className="block text-xs text-ink/50">ID Mercado Pago: {p.provider_payment_id}</span>}{p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" className="block underline">Ver comprobante</a>}</li>)}{!o.payments.length && <li className="text-ink/60">Sin registros de pago.</li>}</ul>
        <form onSubmit={markPay} className="flex flex-wrap items-end gap-2"><label className="text-xs font-semibold">Marcar pago como<select name="payment_status" defaultValue="paid" className="input mt-1">{Object.entries(PAYL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><label className="text-xs font-semibold">Nota<input name="note" maxLength={200} className="input mt-1" /></label><button disabled={busy} className="btn-outline">Aplicar</button></form>
        <p className="mt-3 text-xs text-ink/60">Los pagos de Mercado Pago se confirman solos por webhook verificado. Usa esto para revisar transferencias o pagos en efectivo; “Pagado” confirma el pedido y descuenta inventario.</p>
      </Card>
    </div>
  );
}
