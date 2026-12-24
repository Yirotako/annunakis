import { useAsync } from '@/lib/hooks';
import { money } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { Card, H1, Loading, Stat } from '@/components/ui';

type O = { status: string; payment_status: string; total: number; shipping_total: number; created_at: string };
type It = { product_name: string; quantity: number; unit_cost: number | null; orders: { status: string; payment_status: string } };
const day = (d: Date) => d.toISOString().slice(0, 10);
const monday = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; };
function series(paid: O[], kind: 'day' | 'week' | 'month') {
  const now = new Date(), keys: { key: string; label: string }[] = [];
  if (kind === 'day') for (let i = 29; i >= 0; i--) { const d = new Date(now); d.setUTCDate(d.getUTCDate() - i); keys.push({ key: day(d), label: day(d).slice(5) }); }
  if (kind === 'week') for (let i = 11; i >= 0; i--) { const d = monday(now); d.setUTCDate(d.getUTCDate() - i * 7); keys.push({ key: day(d), label: day(d).slice(5) }); }
  if (kind === 'month') for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); keys.push({ key: day(d).slice(0, 7), label: day(d).slice(0, 7) }); }
  const sums = new Map<string, number>();
  paid.forEach((o) => { const d = new Date(o.created_at); const k = kind === 'day' ? day(d) : kind === 'week' ? day(monday(d)) : day(d).slice(0, 7); sums.set(k, (sums.get(k) ?? 0) + Number(o.total)); });
  return keys.map((k) => ({ label: k.label, value: sums.get(k.key) ?? 0 }));
}
function BarChart({ data, title }: { data: { label: string; value: number }[]; title: string }) {
  const max = Math.max(1, ...data.map((d) => d.value)), W = 600, H = 180, bw = W / data.length;
  return (
    <figure className="rounded-2xl border border-ink/10 bg-card p-4"><figcaption className="mb-2 text-sm font-bold uppercase tracking-widest">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H + 24}`} role="img" aria-label={title} className="w-full">{data.map((d, i) => { const h = (d.value / max) * H; return (
        <g key={d.label}><rect x={i * bw + 3} y={H - h} width={Math.max(2, bw - 6)} height={h} rx="3" fill="var(--c-primary)" opacity={d.value ? 1 : 0.15}><title>{`${d.label}: ${money(d.value)}`}</title></rect>
          {(data.length <= 12 || i % Math.ceil(data.length / 10) === 0) && <text x={i * bw + bw / 2} y={H + 16} textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.6">{d.label}</text>}</g>); })}</svg></figure>
  );
}

export default function Dashboard() {
  const { data, loading, error } = useAsync(async () => {
    const since = new Date(); since.setUTCFullYear(since.getUTCFullYear() - 1);
    const [o, i, c, p] = await Promise.all([
      supabase.from('orders').select('status,payment_status,total,shipping_total,created_at').gte('created_at', since.toISOString()).limit(10000),
      supabase.from('order_items').select('product_name,quantity,unit_cost,orders!inner(status,payment_status,created_at)').gte('orders.created_at', since.toISOString()).neq('orders.status', 'cancelled').limit(20000),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
      supabase.from('products').select('is_published,product_variants(stock,reserved,is_active)'),
    ]);
    return { orders: (o.data ?? []) as O[], items: (i.data ?? []) as unknown as It[], customers: c.count ?? 0, prods: (p.data ?? []) as { is_published: boolean; product_variants: { stock: number; reserved: number; is_active: boolean }[] }[] };
  }, []);
  if (!data) return <Loading error={error} />;
  const { orders, items, prods } = data;
  const active = orders.filter((x) => x.status !== 'cancelled'), paid = active.filter((x) => x.payment_status === 'paid');
  const revenue = paid.reduce((s, x) => s + Number(x.total), 0);
  const cogs = items.filter((x) => x.orders.payment_status === 'paid').reduce((s, x) => s + Number(x.unit_cost ?? 0) * x.quantity, 0);
  const profit = paid.reduce((s, x) => s + Number(x.total) - Number(x.shipping_total), 0) - cogs;
  const published = prods.filter((x) => x.is_published);
  const soldOut = published.filter((x) => x.product_variants.filter((v) => v.is_active).reduce((s, v) => s + Math.max(0, v.stock - v.reserved), 0) <= 0).length;
  const best = [...items.reduce((m, x) => m.set(x.product_name, (m.get(x.product_name) ?? 0) + x.quantity), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <div className="space-y-6"><H1>Dashboard</H1>{loading && <p className="text-xs">Actualizando…</p>}
      <p className="text-xs text-ink/60">Últimos 12 meses (hora UTC). Ventas e ingresos cuentan pedidos no cancelados; los ingresos, solo pagos confirmados.</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ventas (pedidos)" value={active.length} /><Stat label="Ingresos cobrados" value={money(revenue)} /><Stat label="Ganancia estimada" value={money(profit)} hint="Sin envío; productos sin costo cuentan como costo 0" /><Stat label="Pedidos recibidos" value={orders.length} />
        <Stat label="Pendientes" value={orders.filter((x) => x.status === 'pending').length} /><Stat label="Entregados" value={orders.filter((x) => x.status === 'delivered').length} /><Stat label="Clientes registrados" value={data.customers} /><Stat label="Productos publicados" value={published.length} hint={`${soldOut} agotados`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2"><BarChart title="Ingresos por día (30 días)" data={series(paid, 'day')} /><BarChart title="Ingresos por semana (12 semanas)" data={series(paid, 'week')} /></div>
      <BarChart title="Ingresos por mes (12 meses)" data={series(paid, 'month')} />
      <Card title="Más vendidos">{best.length ? <ol className="space-y-1 text-sm">{best.map(([n, q], k) => <li key={n} className="flex justify-between"><span>{k + 1}. {n}</span><b>{q} pzs</b></li>)}</ol> : <p className="text-sm text-ink/60">Aún no hay ventas registradas.</p>}</Card>
    </div>
  );
}
