import { Link } from 'react-router-dom';
import { getAllProducts, getCategories } from '@/lib/catalog';
import { useAsync } from '@/lib/hooks';
import { useSettings } from '@/lib/settings';
import { storageUrl, supabase } from '@/lib/supabase';
import { ProductSection } from '@/components/ProductCard';
import { Loading } from '@/components/ui';

export default function Home() {
  const { s } = useSettings();
  const { data, loading, error } = useAsync(async () => {
    const [all, cats, rev] = await Promise.all([getAllProducts(), getCategories(), supabase.from('reviews').select('id,rating,comment').eq('is_approved', true).order('created_at', { ascending: false }).limit(6)]);
    return { all, cats, reviews: (rev.data ?? []) as { id: string; rating: number; comment: string | null }[] };
  }, []);
  const hero = storageUrl(s.hero.image, 'branding');
  const all = data?.all ?? [];
  return (
    <>
      <section className="relative isolate overflow-hidden bg-ink text-bg">
        {hero && <img src={hero} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-50" />}
        <div className="container-x py-20 sm:py-32">
          <h1 className="max-w-2xl text-4xl font-black uppercase leading-[1.05] tracking-tight sm:text-6xl">{s.hero.title}</h1>
          <p className="mt-4 max-w-lg text-base opacity-80 sm:text-lg">{s.hero.subtitle}</p>
          <Link to="/catalogo" className="btn mt-8 bg-bg text-ink hover:opacity-90">{s.hero.cta_label}</Link>
        </div>
      </section>
      {loading && <Loading />}
      {error && <Loading error={error} />}
      {data && all.length === 0 && <p className="container-x py-16 text-center text-ink/60">Aún no hay productos publicados.</p>}
      <ProductSection title="Destacados" products={all.filter((p) => p.is_featured)} to="/catalogo?tag=featured" />
      <ProductSection title="Nuevos lanzamientos" products={all.filter((p) => p.is_new)} to="/catalogo?tag=new" />
      <ProductSection title="Ofertas" products={all.filter((p) => p.is_on_sale)} to="/catalogo?tag=sale" />
      {!!data?.cats.length && (
        <section className="container-x py-10">
          <h2 className="mb-6 text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">Colecciones</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{data.cats.map((c) => <Link key={c.id} to={`/catalogo?category=${c.slug}`} className="flex aspect-[4/3] items-end rounded-2xl border border-ink/10 bg-card p-4 text-lg font-bold transition duration-300 hover:bg-brand hover:text-white">{c.name}</Link>)}</div>
        </section>
      )}
      <ProductSection title="Más vendidos" products={all.filter((p) => p.is_bestseller).sort((a, b) => b.sales_count - a.sales_count)} to="/catalogo?tag=best" />
      {s.benefits.length > 0 && <section className="container-x grid gap-4 py-12 sm:grid-cols-2 lg:grid-cols-4">{s.benefits.map((b) => <div key={b.title} className="rounded-2xl border border-ink/10 bg-card p-5"><p className="font-bold">{b.title}</p><p className="mt-1 text-sm text-ink/70">{b.text}</p></div>)}</section>}
      {!!data?.reviews.length && (
        <section className="container-x py-10">
          <h2 className="mb-6 text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">Opiniones de clientes</h2>
          <div className="grid gap-4 md:grid-cols-3">{data.reviews.map((r) => <figure key={r.id} className="rounded-2xl border border-ink/10 bg-card p-5"><p aria-label={`${r.rating} de 5`} className="text-brand">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</p><blockquote className="mt-2 text-sm">{r.comment}</blockquote></figure>)}</div>
        </section>
      )}
    </>
  );
}
