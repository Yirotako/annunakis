import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = !!url && !!key;

// PKCE: los enlaces de correo (confirmación / recuperar contraseña) regresan con ?code=… en lugar de #fragmento,
// que chocaría con el router por hash que usa GitHub Pages.
export const supabase = createClient(url ?? 'https://placeholder.supabase.co', key ?? 'placeholder', {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** URL pública del sitio (incluye /repo/ en GitHub Pages), siempre terminada en "/" */
export const SITE = `${window.location.origin}${import.meta.env.BASE_URL}`;

export const storageUrl = (path: string | null | undefined, bucket = 'product-images') => {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${url}/storage/v1/object/public/${bucket}/${path}`;
};

export const errText = (e: unknown): string => {
  const x = e as { code?: string; message?: string };
  const m = x?.message ?? '';
  if (x?.code === '23505') return 'Ya existe un registro con ese valor único (nombre, código o slug).';
  if (x?.code === '23503') return 'Está en uso por otros registros; ocúltalo o desactívalo en lugar de eliminarlo.';
  if (x?.code === '23514' || m.includes('check constraint')) return 'Un valor no cumple las reglas (por ejemplo, stock negativo o menor a lo reservado).';
  if (x?.code === '42501' || m.includes('FORBIDDEN') || m.includes('row-level security')) return 'No tienes permiso para esta acción.';
  if (m.includes('OUT_OF_STOCK')) return 'No hay existencias suficientes.';
  if (m.includes('ORDER_CANCELLED')) return 'Un pedido cancelado no se puede reactivar; crea uno nuevo.';
  return m && m.length < 160 ? m : 'No se pudo completar la operación.';
};
