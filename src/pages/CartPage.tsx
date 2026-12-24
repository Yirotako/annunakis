import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart, usePriced } from '@/lib/cart';
import { money } from '@/lib/format';
import { whatsappOrderUrl } from '@/lib/orders';
import { useSettings } from '@/lib/settings';
import { storageUrl } from '@/lib/supabase';
import { H1 } from '@/components/ui';

const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => <div className={`flex justify-between ${bold ? 'text-lg font-black' : ''}`}><dt>{k}</dt><dd>{v}</dd></div>;

export default function CartPage() {
  const cart = useCart(); const { s } = useSettings();
  const { data, loading } = usePriced();
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (!cart.ready) return <p className="container-x py-16 text-center text-ink/60">Cargando…</p>;
  if (!cart.items.length || !data || !data.lines.length) return <div className="container-x py-20 text-center"><h1 className="text-3xl font-black uppercase">Tu carrito está vacío</h1><Link to="/catalogo" className="btn-primary mt-6">Explorar catálogo</Link></div>;
  const blocked = data.lines.some((l) => l.quantity > l.available);
  const whatsapp = async () => { setBusy(true); setErr(''); try { window.location.href = await whatsappOrderUrl(s.whatsapp_number, cart.items, cart.coupon); } catch (e) { setErr((e as Error).message); setBusy(false); } };
  return (
    <div className="container-x py-8 sm:py-12">
      <H1>Carrito</H1>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
        <ul className="space-y-3">{data.lines.map((l) => { const img = storageUrl(l.image); return (
          <li key={l.variantId} className="flex gap-4 rounded-2xl border border-ink/10 bg-card p-3 sm:p-4">
            <Link to={`/producto/${l.slug}`} className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-bg">{img && <img src={img} alt={l.name} className="h-full w-full object-cover" />}</Link>
            <div className="flex flex-1 flex-col justify-between">
              <div><p className="font-semibold">{l.name}</p><p className="text-xs text-ink/60">{l.color}{l.size !== 'Única' ? ` · ${l.size}` : ''} · {money(l.price)}</p>
                {l.quantity > l.available && <p className="mt-1 text-xs font-semibold text-red-700">{l.available ? `Solo quedan ${l.available}.` : 'Agotado.'} Ajusta la cantidad.</p>}</div>
              <div className="flex items-center justify-between">
                <div className="flex items-center rounded-full border border-ink/20"><button aria-label="Menos" onClick={() => cart.setQty(l.variantId, l.quantity - 1)} className="h-9 w-9">−</button><span className="w-7 text-center text-sm">{l.quantity}</span><button aria-label="Más" disabled={l.quantity >= l.available} onClick={() => cart.setQty(l.variantId, l.quantity + 1)} className="h-9 w-9 disabled:opacity-30">+</button></div>
                <p className="font-bold">{money(l.price * l.quantity)}</p><button onClick={() => cart.remove(l.variantId)} className="text-xs text-ink/60 underline">Quitar</button>
              </div></div></li>); })}</ul>
        <aside className="h-fit rounded-2xl border border-ink/10 bg-card p-5">
          <h2 className="font-bold uppercase tracking-widest">Resumen</h2>
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); cart.setCoupon(code.trim()); }}><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Cupón" aria-label="Código de cupón" maxLength={40} className="input" /><button className="btn-outline px-4">Aplicar</button></form>
          {data.couponError && <p className="mt-2 text-xs text-red-700">{data.couponError}</p>}
          {data.couponApplied && <p className="mt-2 text-xs text-green-800">Cupón {data.couponApplied} aplicado. <button onClick={() => { cart.setCoupon(''); setCode(''); }} className="underline">Quitar</button></p>}
          <dl className={`mt-5 space-y-2 text-sm ${loading ? 'opacity-50' : ''}`}><Row k="Subtotal" v={money(data.subtotal)} />{data.discount > 0 && <Row k="Descuento" v={`−${money(data.discount)}`} />}<Row k="Envío" v={data.shipping ? money(data.shipping) : 'Gratis'} /><div className="border-t border-ink/10 pt-3"><Row k="Total" v={money(data.total)} bold /></div></dl>
          <Link to="/checkout" aria-disabled={blocked} className={`btn-primary mt-5 w-full ${blocked ? 'pointer-events-none opacity-50' : ''}`}>Finalizar compra</Link>
          {s.whatsapp_number && <button onClick={whatsapp} disabled={busy || blocked} className="btn-outline mt-3 w-full">{busy ? 'Preparando…' : 'Pedir por WhatsApp'}</button>}
          {err && <p role="alert" className="mt-3 text-xs text-red-700">{err}</p>}
          <p className="mt-3 text-xs text-ink/50">Los precios y el total final los confirma la base de datos al registrar el pedido.</p>
        </aside>
      </div>
    </div>
  );
}
