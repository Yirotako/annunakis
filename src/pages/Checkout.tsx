import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useCart, usePriced } from '@/lib/cart';
import { money } from '@/lib/format';
import { placeOrder, startMercadoPago } from '@/lib/orders';
import { useSettings } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { H1 } from '@/components/ui';

const FIELDS: [string, string, string, string?][] = [['name', 'Nombre completo', 'name'], ['email', 'Correo electrónico', 'email'], ['phone', 'Teléfono', 'tel'], ['street', 'Dirección', 'street-address'], ['city', 'Ciudad', 'address-level2'], ['state', 'Estado', 'address-level1'], ['postal_code', 'Código postal', 'postal-code']];

export default function Checkout() {
  const cart = useCart(); const { s } = useSettings(); const { user } = useAuth(); const nav = useNavigate();
  const { data } = usePriced();
  const key = useRef(crypto.randomUUID()); // evita pedidos duplicados por doble clic
  const [v, setV] = useState<Record<string, string>>({ name: '', email: '', phone: '', street: '', city: '', state: '', postal_code: '', notes: '' });
  const [method, setMethod] = useState<'bank_transfer' | 'mercadopago'>(s.payment_methods.bank_transfer ? 'bank_transfer' : 'mercadopago');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  useEffect(() => { // datos guardados de la cuenta
    if (!user) return;
    (async () => {
      const [{ data: p }, { data: a }] = await Promise.all([supabase.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle(), supabase.from('addresses').select('*').order('is_default', { ascending: false }).limit(1).maybeSingle()]);
      setV((c) => ({ ...c, name: a?.full_name ?? p?.full_name ?? '', email: user.email ?? '', phone: a?.phone ?? p?.phone ?? '', street: a?.street ?? '', city: a?.city ?? '', state: a?.state ?? '', postal_code: a?.postal_code ?? '', notes: a?.delivery_notes ?? '' }));
    })();
  }, [user]);
  useEffect(() => { setMethod((m) => (s.payment_methods[m] ? m : s.payment_methods.bank_transfer ? 'bank_transfer' : 'mercadopago')); }, [s.payment_methods]);

  if (cart.ready && !cart.items.length) return <p className="container-x py-16">Tu carrito está vacío. <Link to="/catalogo" className="underline">Ir al catálogo</Link></p>;
  const noMethods = !s.payment_methods.bank_transfer && !s.payment_methods.mercadopago;
  const blocked = !data || data.lines.some((l) => l.quantity > l.available) || noMethods;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || blocked) return;
    setBusy(true); setErr('');
    try {
      const o = await placeOrder({ channel: 'web', method, items: cart.items, coupon: cart.coupon, key: key.current, customer: v as never });
      if (method === 'mercadopago') { const url = await startMercadoPago(o); cart.clear(); window.location.href = url; return; }
      cart.clear();
      nav(`/pedido/confirmacion?n=${encodeURIComponent(o.order_number)}&t=${encodeURIComponent(o.token)}`);
    } catch (e2) { setErr((e2 as Error).message); setBusy(false); key.current = crypto.randomUUID(); }
  };

  return (
    <div className="container-x py-8 sm:py-12">
      <H1>Finalizar compra</H1>
      {!user && <p className="text-sm text-ink/70">Puedes comprar como invitado o <Link to="/login?next=/checkout" className="font-semibold underline">iniciar sesión</Link> para guardar tus datos.</p>}
      <form onSubmit={submit} className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="grid gap-4 rounded-2xl border border-ink/10 bg-card p-5 sm:grid-cols-2">
            <h2 className="font-bold uppercase tracking-widest sm:col-span-2">Contacto y entrega</h2>
            {FIELDS.map(([k, label, ac]) => <label key={k} className="block text-sm"><span className="mb-1 block font-semibold">{label}</span><input required className="input" autoComplete={ac} type={k === 'email' ? 'email' : k === 'phone' ? 'tel' : 'text'} maxLength={200} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>)}
            <label className="block text-sm sm:col-span-2"><span className="mb-1 block font-semibold">Referencias de entrega (opcional)</span><input className="input" maxLength={300} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></label>
          </section>
          <section className="rounded-2xl border border-ink/10 bg-card p-5 text-sm">
            <h2 className="mb-3 font-bold uppercase tracking-widest">Método de pago</h2>
            {noMethods && <p className="text-red-700">La tienda no tiene métodos de pago habilitados. Compra por WhatsApp desde el carrito.</p>}
            {s.payment_methods.mercadopago && <label className="flex items-start gap-3"><input type="radio" name="method" checked={method === 'mercadopago'} onChange={() => setMethod('mercadopago')} className="mt-1" /><span><b>Tarjeta / Mercado Pago</b><br /><span className="text-ink/60">Serás redirigido a Mercado Pago. El pedido se confirma cuando el pago sea verificado.</span></span></label>}
            {s.payment_methods.bank_transfer && <label className="mt-3 flex items-start gap-3"><input type="radio" name="method" checked={method === 'bank_transfer'} onChange={() => setMethod('bank_transfer')} className="mt-1" /><span><b>Transferencia bancaria</b><br /><span className="text-ink/60">Verás los datos para transferir y podrás subir tu comprobante. Se marca como pagado cuando la tienda lo verifique.</span></span></label>}
          </section>
        </div>
        <aside className="h-fit rounded-2xl border border-ink/10 bg-card p-5 text-sm">
          <h2 className="font-bold uppercase tracking-widest">Tu pedido</h2>
          <ul className="mt-3 space-y-1">{data?.lines.map((l) => <li key={l.variantId} className="flex justify-between gap-2"><span>{l.quantity} × {l.name} ({l.color})</span><span>{money(l.price * l.quantity)}</span></li>)}</ul>
          {data && <dl className="mt-4 space-y-1 border-t border-ink/10 pt-3"><div className="flex justify-between"><dt>Subtotal</dt><dd>{money(data.subtotal)}</dd></div>{data.discount > 0 && <div className="flex justify-between"><dt>Descuento</dt><dd>−{money(data.discount)}</dd></div>}<div className="flex justify-between"><dt>Envío</dt><dd>{data.shipping ? money(data.shipping) : 'Gratis'}</dd></div><div className="flex justify-between text-lg font-black"><dt>Total</dt><dd>{money(data.total)}</dd></div></dl>}
          {err && <p role="alert" className="mt-3 rounded-lg bg-red-100 p-3 text-red-800">{err}</p>}
          <button disabled={busy || blocked} className="btn-primary mt-4 w-full">{busy ? 'Registrando…' : 'Confirmar pedido'}</button>
          <Link to="/carrito" className="mt-3 block text-center text-xs underline">Volver al carrito</Link>
        </aside>
      </form>
    </div>
  );
}
