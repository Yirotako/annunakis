import { useParams } from 'react-router-dom';
import { useAsync } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import { H1 } from '@/components/ui';

const MAP: Record<string, [string, string]> = { privacidad: ['policy_privacy', 'Aviso de privacidad'], envios: ['policy_shipping', 'Envíos y devoluciones'] };
export default function Policy() {
  const { slug = '' } = useParams(); const m = MAP[slug];
  const { data } = useAsync(async () => { if (!m) return ''; const { data: r } = await supabase.from('store_settings').select('value').eq('key', m[0]).maybeSingle(); return typeof r?.value === 'string' ? r.value : ''; }, [slug]);
  if (!m) return <p className="container-x py-20 text-center">Página no encontrada.</p>;
  return <div className="container-x max-w-2xl py-12"><H1>{m[1]}</H1><p className="whitespace-pre-line text-sm leading-relaxed">{data === null ? 'Cargando…' : data || 'La tienda aún no ha publicado este texto. Se edita desde el panel de administración.'}</p></div>;
}
