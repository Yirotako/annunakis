import { Link } from 'react-router-dom';
import type { Product } from '@/lib/types';
import { availableUnits } from '@/lib/catalog';
import { discountPct, money } from '@/lib/format';
import { storageUrl } from '@/lib/supabase';

export default function ProductCard({ p }: { p: Product }) {
  const imgs = [...p.product_images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
  const main = storageUrl(imgs[0]?.storage_path), second = storageUrl(imgs[1]?.storage_path);
  const soldOut = availableUnits(p) <= 0, off = discountPct(p.price, p.compare_at_price);
  const badges = [soldOut && 'Agotado', !soldOut && p.is_on_sale && (off ? `-${off}%` : 'Oferta'), p.is_new && 'Nuevo', p.is_bestseller && 'Más vendido'].filter(Boolean) as string[];
  return (
    <Link to={`/producto/${p.slug}`} className="group block overflow-hidden rounded-2xl border border-ink/10 bg-card transition duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative aspect-square overflow-hidden bg-bg">
        {main ? (<>
          <img src={main} alt={imgs[0]?.alt ?? p.name} loading="lazy" className={`absolute inset-0 h-full w-full object-cover transition duration-500 ${second ? 'group-hover:opacity-0' : 'group-hover:scale-105'} ${soldOut ? 'opacity-60' : ''}`} />
          {second && <img src={second} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-500 group-hover:opacity-100" />}
        </>) : <div className="flex h-full items-center justify-center text-xs text-ink/40">Sin foto</div>}
        <div className="absolute left-2 top-2 flex flex-col gap-1">{badges.map((b) => <span key={b} className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-bg">{b}</span>)}</div>
      </div>
      <div className="p-3 sm:p-4">
        {p.brand && <p className="text-[11px] uppercase tracking-widest text-ink/50">{p.brand}</p>}
        <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold sm:text-base">{p.name}</h3>
        <p className="mt-2 flex items-baseline gap-2"><span className="font-bold">{money(p.price)}</span>{p.compare_at_price && p.compare_at_price > p.price && <span className="text-xs text-ink/50 line-through">{money(p.compare_at_price)}</span>}</p>
      </div>
    </Link>
  );
}

export function ProductSection({ title, products, to }: { title: string; products: Product[]; to?: string }) {
  if (!products.length) return null;
  return (
    <section className="container-x py-10 sm:py-14">
      <div className="mb-6 flex items-end justify-between"><h2 className="text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">{title}</h2>{to && <Link to={to} className="text-sm font-semibold underline-offset-4 hover:underline">Ver todo →</Link>}</div>
      <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">{products.slice(0, 8).map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </section>
  );
}
