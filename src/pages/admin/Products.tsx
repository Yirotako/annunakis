import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAsync, useRun } from '@/lib/hooks';
import { chk, HEX, money, num, s, slugify, sniffImage } from '@/lib/format';
import { storageUrl, supabase } from '@/lib/supabase';
import { SELECT } from '@/lib/catalog';
import type { Category, Product } from '@/lib/types';
import { Card, Field, Flash, H1, Loading, Th } from '@/components/ui';

const I = ({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className="block text-xs"><span className="mb-0.5 block font-semibold">{label}</span><input className="input" {...p} /></label>;

export function ProductList() {
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useAsync(async () => ((await supabase.from('products').select('id,name,price,brand,is_published,is_test,product_variants(stock,reserved,is_active)').order('created_at', { ascending: false })).data ?? []) as unknown as (Product & { product_variants: Product['product_variants'] })[], []);
  const { msg, run } = useRun(reload);
  if (!data) return <Loading error={error} />;
  const list = data.filter((p) => !q || `${p.name} ${p.brand ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><H1>Productos</H1><div className="flex gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="input" /><Link to="/admin/productos/nuevo" className="btn-primary">Nuevo producto</Link></div></div>
      <Flash m={msg} />
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card"><table className="w-full text-left text-sm"><thead className="border-b border-ink/10"><tr><Th>Producto</Th><Th>Precio</Th><Th>Disponibles</Th><Th>Estado</Th><Th /></tr></thead>
        <tbody>{list.map((p) => { const left = p.product_variants.filter((v) => v.is_active).reduce((a, v) => a + Math.max(0, v.stock - v.reserved), 0); return (
          <tr key={p.id} className="border-b border-ink/5 last:border-0"><td className="p-3"><Link to={`/admin/productos/${p.id}`} className="font-semibold underline-offset-4 hover:underline">{p.name}</Link>{p.is_test && <span className="ml-2 rounded bg-amber-200 px-1.5 text-[10px] font-bold">PRUEBA</span>}<br /><span className="text-xs text-ink/50">{p.brand}</span></td>
            <td>{money(Number(p.price))}</td><td className={left === 0 ? 'font-bold text-red-700' : ''}>{left}</td><td>{p.is_published ? 'Publicado' : 'Oculto'}</td>
            <td className="pr-3 text-right"><button disabled={loading} onClick={() => run(async () => { const { error: e } = await supabase.from('products').update({ is_published: !p.is_published }).eq('id', p.id); if (e) throw e; }, 'Estado actualizado.')} className="text-xs underline">{p.is_published ? 'Ocultar' : 'Publicar'}</button></td></tr>); })}
          {!list.length && <tr><td colSpan={5} className="p-6 text-center text-ink/60">Sin productos.</td></tr>}</tbody></table></div>
    </div>
  );
}

export function ProductEdit() {
  const { id } = useParams(); const nav = useNavigate();
  const { data, error, reload } = useAsync(async () => {
    const [p, c] = await Promise.all([id ? supabase.from('products').select(SELECT).eq('id', id).maybeSingle() : Promise.resolve({ data: null }), supabase.from('categories').select('*').order('sort_order')]);
    return { p: p.data as unknown as Product | null, cats: (c.data ?? []) as Category[] };
  }, [id]);
  const { msg, run, busy } = useRun(reload);
  if (!data) return <Loading error={error} />;
  if (id && !data.p) return <p className="p-10">Producto no encontrado.</p>;
  const p = data.p;

  const save = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(async () => {
    const name = s(fd, 'name'), price = num(fd, 'price'), compare = num(fd, 'compare_at_price'), cost = num(fd, 'cost');
    if (name.length < 2) throw new Error('El nombre es obligatorio.');
    if (price === null || Number.isNaN(price) || price < 0) throw new Error('Precio inválido.');
    if ((compare !== null && (Number.isNaN(compare) || compare < 0)) || (cost !== null && (Number.isNaN(cost) || cost < 0))) throw new Error('Precio anterior o costo inválido.');
    const row = { name, slug: slugify(s(fd, 'slug') || name), description: s(fd, 'description') || null, price, compare_at_price: compare, cost, brand: s(fd, 'brand') || null, model: s(fd, 'model') || null, cap_type: s(fd, 'cap_type') || null, fit_type: s(fd, 'fit_type') || null, category_id: s(fd, 'category_id') || null, is_published: chk(fd, 'is_published'), is_featured: chk(fd, 'is_featured'), is_new: chk(fd, 'is_new'), is_on_sale: chk(fd, 'is_on_sale'), is_bestseller: chk(fd, 'is_bestseller') };
    if (!row.slug) throw new Error('No se pudo generar el slug.');
    if (p) { const { error: er } = await supabase.from('products').update(row).eq('id', p.id); if (er) throw er; }
    else { const { data: n, error: er } = await supabase.from('products').insert(row).select('id').single(); if (er) throw er; nav(`/admin/productos/${n.id}`, { replace: true }); }
  }, 'Producto guardado.'); };

  const addVariant = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const form = e.currentTarget; run(async () => {
    const color = s(fd, 'color'), hex = s(fd, 'color_hex'), stock = num(fd, 'stock') ?? 0;
    if (!color) throw new Error('El color es obligatorio.'); if (hex && !HEX.test(hex)) throw new Error('El color hexadecimal debe tener formato #RRGGBB.');
    if (!Number.isInteger(stock) || stock < 0) throw new Error('Stock inicial inválido.');
    const { data: v, error: er } = await supabase.from('product_variants').insert({ product_id: p!.id, color, color_hex: hex || null, size: s(fd, 'size') || 'Única', sku: s(fd, 'sku') || null, stock: 0 }).select('id').single();
    if (er) throw er;
    if (stock > 0) { const { error: e2 } = await supabase.rpc('adjust_stock', { p_variant: v.id, p_delta: stock, p_type: 'purchase_in', p_note: 'Stock inicial' }); if (e2) throw e2; }
    form.reset(); }, 'Variante agregada.'); };
  const updVariant = (vid: string) => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(async () => {
    const hex = s(fd, 'color_hex'), thr = num(fd, 'low_stock_threshold') ?? 3;
    if (!s(fd, 'color')) throw new Error('El color es obligatorio.'); if (hex && !HEX.test(hex)) throw new Error('El color hexadecimal debe tener formato #RRGGBB.'); if (!Number.isInteger(thr) || thr < 0) throw new Error('Alerta inválida.');
    const { error: er } = await supabase.from('product_variants').update({ color: s(fd, 'color'), color_hex: hex || null, size: s(fd, 'size') || 'Única', sku: s(fd, 'sku') || null, low_stock_threshold: thr, is_active: chk(fd, 'is_active') }).eq('id', vid); if (er) throw er; }, 'Variante actualizada.'); };
  const delVariant = (vid: string) => run(async () => { const { error: er } = await supabase.from('product_variants').delete().eq('id', vid); if (er) throw new Error('No se puede eliminar una variante con movimientos de inventario. Desactívala.'); }, 'Variante eliminada.');

  const upload = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget; const files = [...(form.elements.namedItem('files') as HTMLInputElement).files!]; run(async () => {
    let order = p!.product_images.length, done = 0;
    for (const f of files) {
      if (f.size > 4 * 1024 * 1024) continue;
      const k = await sniffImage(f); if (!k) continue;
      const path = `${p!.id}/${crypto.randomUUID()}.${k.ext}`;
      const up = await supabase.storage.from('product-images').upload(path, f, { contentType: k.mime }); if (up.error) continue; // la base valida rol, tipo y tamaño
      const { error: er } = await supabase.from('product_images').insert({ product_id: p!.id, storage_path: path, is_primary: order === 0, sort_order: order++ }); if (!er) done++;
    }
    if (!done) throw new Error('Ninguna imagen válida (JPG/PNG/WEBP, máx. 4 MB cada una).'); form.reset(); }, 'Imágenes subidas.'); };
  const setPrimary = (iid: string) => run(async () => { await supabase.from('product_images').update({ is_primary: false }).eq('product_id', p!.id); const { error: er } = await supabase.from('product_images').update({ is_primary: true }).eq('id', iid); if (er) throw er; }, 'Imagen principal actualizada.');
  const delImage = (iid: string, path: string, wasPrimary: boolean) => run(async () => {
    await supabase.from('product_images').delete().eq('id', iid); await supabase.storage.from('product-images').remove([path]);
    if (wasPrimary) { const { data: nx } = await supabase.from('product_images').select('id').eq('product_id', p!.id).order('sort_order').limit(1).maybeSingle(); if (nx) await supabase.from('product_images').update({ is_primary: true }).eq('id', nx.id); } }, 'Imagen eliminada.');
  const delProduct = () => { if (!confirm('¿Eliminar este producto?')) return; run(async () => {
    const paths = p!.product_images.map((i) => i.storage_path);
    const { error: er } = await supabase.from('products').delete().eq('id', p!.id); if (er) throw new Error('No se puede eliminar: tiene movimientos de inventario o pedidos. Ocúltalo (despublicar) en su lugar.');
    if (paths.length) await supabase.storage.from('product-images').remove(paths); nav('/admin/productos'); }, 'Producto eliminado.'); };

  const C = ({ name, label, v }: { name: string; label: string; v?: boolean }) => <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={v} /> {label}</label>;
  const imgs = [...(p?.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  return (
    <div className="max-w-4xl space-y-6"><H1>{p ? p.name : 'Nuevo producto'}</H1><Flash m={msg} />
      <Card title="Datos del producto">
        <form key={p?.id ?? 'new'} onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Nombre *"><input name="name" defaultValue={p?.name} required maxLength={150} className="input" /></Field></div>
          <Field label="Slug (URL, opcional)"><input name="slug" defaultValue={p?.slug} maxLength={80} className="input" /></Field>
          <Field label="Categoría"><select name="category_id" defaultValue={p?.category_id ?? ''} className="input"><option value="">Sin categoría</option>{data.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Descripción" full><textarea name="description" defaultValue={p?.description ?? ''} rows={4} maxLength={4000} className="input" /></Field>
          <Field label="Precio *"><input name="price" type="number" step="0.01" min="0" defaultValue={p?.price} required className="input" /></Field>
          <Field label="Precio anterior (para mostrar descuento)"><input name="compare_at_price" type="number" step="0.01" min="0" defaultValue={p?.compare_at_price ?? ''} className="input" /></Field>
          <Field label="Costo (solo admin; ganancia estimada)"><input name="cost" type="number" step="0.01" min="0" defaultValue={p?.cost ?? ''} className="input" /></Field><span />
          <Field label="Marca"><input name="brand" defaultValue={p?.brand ?? ''} className="input" /></Field><Field label="Modelo"><input name="model" defaultValue={p?.model ?? ''} className="input" /></Field>
          <Field label="Tipo de gorra (snapback, trucker…)"><input name="cap_type" defaultValue={p?.cap_type ?? ''} className="input" /></Field><Field label="Tipo de ajuste o talla"><input name="fit_type" defaultValue={p?.fit_type ?? ''} className="input" /></Field>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-5"><C name="is_published" label="Publicado" v={p?.is_published} /><C name="is_featured" label="Destacado" v={p?.is_featured} /><C name="is_new" label="Nuevo" v={p?.is_new} /><C name="is_on_sale" label="Oferta" v={p?.is_on_sale} /><C name="is_bestseller" label="Más vendido" v={p?.is_bestseller} /></div>
          <button disabled={busy} className="btn-primary sm:col-span-2">{p ? 'Guardar cambios' : 'Crear producto'}</button>
        </form>
      </Card>
      {p && <>
        <Card title="Variantes (color / talla)">
          <p className="mb-3 text-xs text-ink/60">Las existencias se modifican desde <b>Inventario</b> para dejar registro de cada movimiento.</p>
          <div className="space-y-3">{p.product_variants.map((v) => (
            <div key={v.id} className="flex flex-wrap items-end gap-2 rounded-xl border border-ink/10 p-3">
              <form onSubmit={updVariant(v.id)} className="flex flex-1 flex-wrap items-end gap-2">
                <I label="Color" name="color" defaultValue={v.color} required /><I label="Hex" name="color_hex" defaultValue={v.color_hex ?? ''} placeholder="#111111" style={{ width: 96 }} />
                <I label="Talla" name="size" defaultValue={v.size} style={{ width: 96 }} /><I label="SKU" name="sku" defaultValue={v.sku ?? ''} style={{ width: 112 }} />
                <I label="Alerta ≤" name="low_stock_threshold" type="number" min="0" defaultValue={v.low_stock_threshold} style={{ width: 80 }} />
                <label className="flex items-center gap-1 pb-2 text-xs"><input type="checkbox" name="is_active" defaultChecked={v.is_active} /> Activa</label>
                <span className="pb-2 text-xs text-ink/60">Stock {v.stock} · reservado {v.reserved}</span><button className="btn-outline px-3 py-2 text-xs">Guardar</button></form>
              <button onClick={() => delVariant(v.id)} className="pb-2 text-xs text-red-700 underline">Eliminar</button></div>))}</div>
          <form onSubmit={addVariant} className="mt-4 flex flex-wrap items-end gap-2 border-t border-ink/10 pt-4"><I label="Color *" name="color" required /><I label="Hex" name="color_hex" placeholder="#111111" style={{ width: 96 }} /><I label="Talla" name="size" placeholder="Única" style={{ width: 96 }} /><I label="SKU" name="sku" style={{ width: 112 }} /><I label="Stock inicial" name="stock" type="number" min="0" defaultValue={0} style={{ width: 96 }} /><button className="btn-primary px-4 py-2 text-xs">Agregar variante</button></form>
        </Card>
        <Card title="Fotografías">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{imgs.map((i) => (
            <div key={i.id} className="rounded-xl border border-ink/10 p-2 text-xs"><div className="aspect-square overflow-hidden rounded-lg bg-bg"><img src={storageUrl(i.storage_path)!} alt="" className="h-full w-full object-cover" /></div>
              <div className="mt-2 flex justify-between">{i.is_primary ? <b>Principal</b> : <button onClick={() => setPrimary(i.id)} className="underline">Hacer principal</button>}<button onClick={() => delImage(i.id, i.storage_path, i.is_primary)} className="text-red-700 underline">Quitar</button></div></div>))}</div>
          <form onSubmit={upload} className="mt-4 flex flex-wrap items-end gap-3"><label className="text-sm font-semibold">Subir fotos (JPG/PNG/WEBP, máx. 4 MB c/u)<input type="file" name="files" multiple accept="image/jpeg,image/png,image/webp" required className="input mt-1" /></label><button disabled={busy} className="btn-primary">Subir</button></form>
        </Card>
        <Card title="Zona peligrosa"><button onClick={delProduct} className="btn border border-red-700 text-red-700 hover:bg-red-700 hover:text-white">Eliminar producto</button><p className="mt-2 text-xs text-ink/60">Si ya tuvo movimientos o pedidos no podrá eliminarse; deja “Publicado” desactivado para ocultarlo.</p></Card>
      </>}
    </div>
  );
}
