import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { applyFilters, availableUnits, getAllProducts, SELECT } from '@/lib/catalog';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import { useAsync, useRun } from '@/lib/hooks';
import { discountPct, money, s as fs } from '@/lib/format';
import { whatsappOrderUrl } from '@/lib/orders';
import { useSettings } from '@/lib/settings';
import { storageUrl, supabase } from '@/lib/supabase';
import type { Product } from '@/lib/types';
import { Flash, Loading } from '@/components/ui';
import { ProductSection } from '@/components/ProductCard';

function Gallery({ images, name }: { images: { src: string; alt: string }[]; name: string }) {
  const [i, setI] = useState(0); const [zoom, setZoom] = useState(false);
  if (!images.length) return <div className="flex aspect-square items-center justify-center rounded-2xl bg-card text-sm text-ink/40">Sin fotos</div>;
  const cur = images[Math.min(i, images.length - 1)];
  return (
    <div>
      <button onClick={() => setZoom(true)} aria-label="Ampliar imagen" className="relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-2xl border border-ink/10 bg-card"><img src={cur.src} alt={cur.alt || name} className="h-full w-full object-cover transition duration-500 hover:scale-105" /></button>
      {images.length > 1 && <div className="mt-3 grid grid-cols-5 gap-2">{images.map((im, n) => <button key={n} onClick={() => setI(n)} aria-label={`Foto ${n + 1}`} className={`aspect-square overflow-hidden rounded-lg border-2 transition ${n === i ? 'border-brand' : 'border-transparent opacity-70 hover:opacity-100'}`}><img src={im.src} alt="" className="h-full w-full object-cover" /></button>)}</div>}
      {zoom && <div role="dialog" aria-modal="true" onClick={() => setZoom(false)} className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/85 p-4"><img src={cur.src} alt={cur.alt || name} className="max-h-[90vh] max-w-full object-contain" /><button aria-label="Cerrar" className="absolute right-4 top-4 text-3xl text-white">×</button></div>}
    </div>
  );
}

function Buy({ p }: { p: Product }) {
  const cart = useCart(); const { s } = useSettings();
  const variants = p.product_variants.filter((v) => v.is_active).map((v) => ({ ...v, left: Math.max(0, v.stock - v.reserved) }));
  const [id, setId] = useState((variants.find((v) => v.left > 0) ?? variants[0])?.id ?? '');
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const cur = variants.find((v) => v.id === id);
  if (!cur) return <p className="mt-6 text-sm text-ink/60">Sin variantes disponibles.</p>;
  const inCart = cart.items.find((i) => i.variantId === id)?.quantity ?? 0, max = Math.max(0, cur.left - inCart), soldOut = cur.left <= 0;
  const addNow = () => { if (qty > max) { setMsg({ ok: false, text: max ? `Solo puedes agregar ${max} más.` : 'Ya tienes todas las piezas disponibles en tu carrito.' }); return; } cart.add(id, qty); setMsg({ ok: true, text: 'Agregado al carrito.' }); };
  const whatsapp = async () => {
    if (qty > cur.left) { setMsg({ ok: false, text: `Solo hay ${cur.left} disponibles.` }); return; }
    setBusy(true); setMsg(null);
    try { window.location.href = await whatsappOrderUrl(s.whatsapp_number, [{ variantId: id, quantity: qty }]); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); setBusy(false); }
  };
  return (
    <div className="mt-6">
      <fieldset><legend className="mb-2 text-sm font-semibold">Color{variants.some((v) => v.size !== 'Única') ? ' / talla' : ''}</legend>
        <div className="flex flex-wrap gap-2">{variants.map((v) => (
          <label key={v.id} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${v.id === id ? 'border-brand bg-brand text-white' : 'border-ink/20 bg-card'} ${v.left <= 0 ? 'opacity-40 line-through' : ''}`}>
            <input type="radio" name="variant" className="sr-only" checked={v.id === id} onChange={() => { setId(v.id); setQty(1); setMsg(null); }} />
            {v.color_hex && /^#[0-9a-fA-F]{6}$/.test(v.color_hex) && <span className="h-4 w-4 rounded-full border border-ink/20" style={{ background: v.color_hex }} />}{v.color}{v.size !== 'Única' ? ` · ${v.size}` : ''}</label>))}</div></fieldset>
      <div className="mt-5 flex items-center gap-3"><span className="text-sm font-semibold">Cantidad</span>
        <div className="flex items-center rounded-full border border-ink/20 bg-card"><button type="button" aria-label="Menos" onClick={() => setQty(Math.max(1, qty - 1))} className="h-10 w-10 text-lg">−</button><span className="w-8 text-center text-sm font-semibold" aria-live="polite">{qty}</span><button type="button" aria-label="Más" onClick={() => setQty(Math.min(Math.max(cur.left, 1), qty + 1))} className="h-10 w-10 text-lg">+</button></div></div>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button onClick={addNow} disabled={soldOut} className="btn-primary flex-1">{soldOut ? 'Agotado' : 'Agregar al carrito'}</button>
        {s.whatsapp_number && <button onClick={whatsapp} disabled={soldOut || busy} className="btn-outline flex-1">{busy ? 'Preparando…' : 'Comprar por WhatsApp'}</button>}
      </div>
      {msg && <p role="status" className={`mt-3 text-sm font-medium ${msg.ok ? 'text-green-800' : 'text-red-700'}`}>{msg.text} {msg.ok && <Link to="/carrito" className="underline">Ver carrito</Link>}</p>}
    </div>
  );
}

export default function ProductPage() {
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(async () => {
    const { data: p } = await supabase.from('products').select(SELECT).eq('slug', slug).eq('is_published', true).maybeSingle();
    if (!p) return { p: null, related: [] as Product[], fav: false };
    const prod = p as unknown as Product;
    const all = await getAllProducts();
    let fav = false;
    if (user) { const { data: f } = await supabase.from('favorites').select('product_id').eq('product_id', prod.id).maybeSingle(); fav = !!f; }
    return { p: prod, fav, related: applyFilters(all.filter((x) => x.id !== prod.id && x.category_id === prod.category_id), { sort: 'popular' }).slice(0, 4) };
  }, [slug, user?.id]);
  const { msg, run, busy } = useRun(reload);
  if (loading && !data) return <Loading />;
  if (error) return <Loading error={error} />;
  if (!data?.p) return <p className="container-x py-20 text-center">Producto no encontrado. <Link to="/catalogo" className="underline">Volver al catálogo</Link></p>;
  const { p, related, fav } = data;
  const images = [...p.product_images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order).map((i) => ({ src: storageUrl(i.storage_path)!, alt: i.alt ?? '' }));
  const units = availableUnits(p), low = p.product_variants.length ? Math.min(...p.product_variants.map((v) => v.low_stock_threshold)) : 3, off = discountPct(p.price, p.compare_at_price);

  const toggleFav = () => run(async () => {
    if (!user) { window.location.hash = `#/login?next=/producto/${p.slug}`; return; }
    const r = fav ? await supabase.from('favorites').delete().eq('product_id', p.id).eq('user_id', user.id) : await supabase.from('favorites').insert({ product_id: p.id, user_id: user.id });
    if (r.error) throw r.error;
  }, fav ? 'Quitado de favoritos.' : 'Guardado en favoritos.');
  const review = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget); const form = e.currentTarget;
    run(async () => {
      const comment = fs(fd, 'comment');
      if (comment.length < 3) throw new Error('Escribe al menos unas palabras.');
      const { error: er } = await supabase.from('reviews').insert({ product_id: p.id, user_id: user!.id, rating: Number(fd.get('rating')), comment, is_approved: false });
      if (er) throw new Error(er.code === '23505' ? 'Ya enviaste una opinión para este producto.' : 'No se pudo enviar.');
      form.reset();
    }, 'Gracias. Tu opinión se publicará cuando la tienda la apruebe.');
  };

  return (
    <>
      <div className="container-x grid gap-8 py-8 sm:py-12 lg:grid-cols-2 lg:gap-14">
        <Gallery images={images} name={p.name} />
        <div>
          {p.brand && <p className="text-xs uppercase tracking-widest text-ink/50">{p.brand}{p.model ? ` · ${p.model}` : ''}</p>}
          <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">{p.name}</h1>
          <p className="mt-4 flex flex-wrap items-baseline gap-3"><span className="text-3xl font-bold">{money(p.price)}</span>
            {p.compare_at_price && p.compare_at_price > p.price && <><span className="text-lg text-ink/50 line-through">{money(p.compare_at_price)}</span>{off > 0 && <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-white">-{off}%</span>}</>}</p>
          <p className={`mt-4 text-sm font-semibold ${units <= 0 ? 'text-red-700' : units <= low ? 'text-amber-700' : 'text-green-800'}`}>{units <= 0 ? 'Agotado por el momento' : units <= low ? `¡Últimas ${units} piezas!` : 'Disponible'}</p>
          {p.fit_type && <p className="mt-3 text-sm text-ink/70">Ajuste: {p.fit_type}</p>}
          <Buy key={p.id} p={p} />
          <button onClick={toggleFav} disabled={busy} className="mt-4 text-sm font-semibold underline-offset-4 hover:underline">{fav ? '♥ Quitar de favoritos' : '♡ Guardar en favoritos'}</button>
          {p.description && <div className="mt-8 whitespace-pre-line border-t border-ink/10 pt-6 text-sm leading-relaxed text-ink/80">{p.description}</div>}
        </div>
      </div>
      <section className="container-x max-w-2xl pb-6">
        <h2 className="mb-3 text-lg font-bold uppercase tracking-widest">Tu opinión</h2>
        <Flash m={msg} />
        {user ? (
          <form onSubmit={review} className="space-y-3">
            <select name="rating" defaultValue="5" className="input w-40" aria-label="Calificación">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}</select>
            <textarea name="comment" required minLength={3} maxLength={500} rows={3} className="input" placeholder="¿Qué te pareció?" />
            <button className="btn-outline" disabled={busy}>Enviar opinión</button>
          </form>
        ) : <p className="text-sm text-ink/60"><Link to={`/login?next=/producto/${p.slug}`} className="underline">Inicia sesión</Link> para dejar tu opinión.</p>}
      </section>
      <ProductSection title="Productos relacionados" products={related} />
    </>
  );
}
