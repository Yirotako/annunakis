import { useAuth } from '@/lib/auth';
import { useAsync } from '@/lib/hooks';
import { SELECT } from '@/lib/catalog';
import { supabase } from '@/lib/supabase';
import type { Product } from '@/lib/types';
import ProductCard from '@/components/ProductCard';
import { H1, Loading } from '@/components/ui';

export default function Favorites() {
  const { user } = useAuth();
  const { data, loading, error } = useAsync(async () => {
    const { data: favs, error: e } = await supabase.from('favorites').select(`products(${SELECT})`).order('created_at', { ascending: false });
    if (e) throw e;
    return (favs ?? []).map((r) => (r as unknown as { products: Product | null }).products).filter(Boolean) as Product[]; // RLS: solo publicados
  }, [user?.id]);
  return (
    <div className="container-x py-8 sm:py-12"><H1>Favoritos</H1>
      {loading && !data ? <Loading error={error} /> : data?.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">{data.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <p className="mt-6 text-ink/60">Aún no guardas productos. Usa “Guardar en favoritos” en la página de una gorra.</p>}
    </div>
  );
}
