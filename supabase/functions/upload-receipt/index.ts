import { createClient } from 'npm:@supabase/supabase-js@2';
import { cors, json } from './_shared.ts';

const MAX = 4 * 1024 * 1024;
function kind(b: Uint8Array): { ext: string; mime: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: 'webp', mime: 'image/webp' };
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { ext: 'pdf', mime: 'application/pdf' };
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const fd = await req.formData().catch(() => null);
  const number = String(fd?.get('orderNumber') ?? ''), token = String(fd?.get('token') ?? ''), file = fd?.get('file');
  if (!fd || !(file instanceof File) || !/^GR-\d{1,10}$/.test(number) || !/^[0-9a-f-]{36}$/i.test(token)) return json({ error: 'Solicitud inválida.' }, 400);
  if (file.size === 0 || file.size > MAX) return json({ error: 'El archivo debe pesar menos de 4 MB.' }, 413);
  const buf = new Uint8Array(await file.arrayBuffer());
  const k = kind(buf);
  if (!k) return json({ error: 'Solo se aceptan JPG, PNG, WEBP o PDF.' }, 415);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: o } = await sb.from('orders').select('id,total,payment_method,payment_status,status').eq('order_number', number).eq('public_token', token).maybeSingle();
  if (!o || o.payment_method !== 'bank_transfer') return json({ error: 'Pedido no encontrado.' }, 404);
  if (o.payment_status === 'paid' || o.status === 'cancelled') return json({ error: 'Este pedido ya no admite comprobantes.' }, 409);
  const { count } = await sb.from('payments').select('id', { count: 'exact', head: true }).eq('order_id', o.id).not('receipt_path', 'is', null);
  if ((count ?? 0) >= 3) return json({ error: 'Ya enviaste varios comprobantes; la tienda los está revisando.' }, 429);

  const path = `${o.id}/${crypto.randomUUID()}.${k.ext}`;
  const up = await sb.storage.from('receipts').upload(path, buf, { contentType: k.mime, upsert: false });
  if (up.error) { console.error(up.error); return json({ error: 'No se pudo guardar el archivo.' }, 500); }
  await sb.from('payments').insert({ order_id: o.id, provider: 'bank_transfer', status: 'pending_review', amount: o.total, receipt_path: path });
  await sb.from('orders').update({ payment_status: 'pending_review' }).eq('id', o.id).neq('payment_status', 'paid');
  return json({ ok: true });
});
