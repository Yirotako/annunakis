import { Link, useSearchParams } from 'react-router-dom';
import { applyFilters, getAllProducts, getCategories, type Filters } from '@/lib/catalog';
import { useAsync } from '@/lib/hooks';
import ProductCard from '@/components/ProductCard';
import { H1, Loading } from '@/components/ui';

const nn = (v: string | null) => { const n = Number(v); return v && Number.isFinite(n) && n >= 0 ? n : undefined; };
function Select({ name, label, value, options, noAll }: { name: string; label: string; value?: string; options: string[][]; noAll?: boolean }) {
  return (
    <label className="block"><span className="mb-1 block font-semibold">{label}</span>
      <select name={name} defaultValue={value ?? (noAll ? 'new' : '')} className="input">{!noAll && <option value="">Todas</option>}{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
  );
}

export default function Catalog() {
  const [sp, setSp] = useSearchParams();
  const { data, loading, error } = useAsync(async () => ({ all: await getAllProducts(), cats: await getCategories() }), []);
  const g = (k: string) => sp.get(k) || undefined;
  const f: Filters = {
    q: g('q')?.slice(0, 80), category: g('category'), brand: g('brand'), color: g('color'), type: g('type'),
    tag: (['new', 'sale', 'best', 'featured'] as const).find((t) => t === sp.get('tag')), min: nn(sp.get('min')), max: nn(sp.get('max')), available: sp.get('available') === '1',
    sort: (['new', 'price_asc', 'price_desc', 'popular'] as const).find((x) => x === sp.get('sort')),
  };
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const out = new URLSearchParams();
    new FormData(e.currentTarget).forEach((v, k) => { if (String(v)) out.set(k, String(v)); });
    if (f.q) out.set('q', f.q); if (f.tag) out.set('tag', f.tag);
    setSp(out);
  };
  if (!data) return <Loading error={error} />;
  const list = applyFilters(data.all, f);
  const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])].sort();
  return (
    <div className="container-x py-8 sm:py-12">
      <H1>Catálogo</H1>
      <div className="mt-6 grid gap-8 lg:grid-cols-[250px_1fr]">
        <details className="h-fit rounded-2xl border border-ink/10 bg-card p-4" open>
          <summary className="cursor-pointer text-sm font-bold uppercase tracking-widest">Filtros</summary>
          <form key={sp.toString()} onSubmit={submit} className="mt-4 space-y-4 text-sm">
            <Select name="category" label="Categoría" value={f.category} options={data.cats.map((c) => [c.slug, c.name])} />
            <Select name="brand" label="Marca" value={f.brand} options={uniq(data.all.map((p) => p.brand)).map((b) => [b, b])} />
            <Select name="type" label="Tipo de gorra" value={f.type} options={uniq(data.all.map((p) => p.cap_type)).map((b) => [b, b])} />
            <Select name="color" label="Color" value={f.color} options={uniq(data.all.flatMap((p) => p.product_variants.filter((v) => v.is_active).map((v) => v.color))).map((b) => [b, b])} />
            <div><p className="mb-1 font-semibold">Precio</p><div className="flex gap-2"><input name="min" type="number" min={0} placeholder="Mín" defaultValue={f.min} className="input" /><input name="max" type="number" min={0} placeholder="Máx" defaultValue={f.max} className="input" /></div></div>
            <label className="flex items-center gap-2"><input type="checkbox" name="available" value="1" defaultChecked={f.available} /> Solo disponibles</label>
            <Select name="sort" label="Ordenar por" value={f.sort} noAll options={[['new', 'Novedades'], ['popular', 'Popularidad'], ['price_asc', 'Precio: menor a mayor'], ['price_desc', 'Precio: mayor a menor']]} />
            <div className="flex gap-2"><button className="btn-primary flex-1">Aplicar</button><Link to="/catalogo" className="btn-outline">Limpiar</Link></div>
          </form>
        </details>
        <div>
          <p className="mb-4 text-sm text-ink/60">{loading ? 'Actualizando…' : `${list.length} ${list.length === 1 ? 'producto' : 'productos'}${f.q ? ` para “${f.q}”` : ''}`}</p>
          {list.length ? <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <p className="rounded-2xl border border-ink/10 bg-card p-10 text-center text-ink/60">No encontramos productos con esos filtros.</p>}
        </div>
      </div>
    </div>
  );
}
