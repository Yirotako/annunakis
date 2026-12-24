const CURRENCY = (import.meta.env.VITE_CURRENCY as string | undefined) ?? 'MXN';
export const money = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: CURRENCY }).format(n);
export const discountPct = (p: number, old: number | null) => (old && old > p ? Math.round((1 - p / old) * 100) : 0);
export const fdate = (d: string) => new Date(d).toLocaleDateString('es-MX');
export const fdatetime = (d: string) => new Date(d).toLocaleString('es-MX');
export const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
/** null = vacío; NaN = inválido */
export const num = (fd: FormData, k: string) => { const v = s(fd, k); if (!v) return null; const x = Number(v.replace(',', '.')); return Number.isFinite(x) ? x : NaN; };
export const chk = (fd: FormData, k: string) => fd.get(k) === 'on';
export const HEX = /^#[0-9a-fA-F]{6}$/;
export const slugify = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
/** Tipo real de imagen por sus primeros bytes (el servidor además limita MIME y tamaño en el bucket). */
export async function sniffImage(f: File): Promise<{ ext: string; mime: string } | null> {
  const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: 'webp', mime: 'image/webp' };
  return null;
}
