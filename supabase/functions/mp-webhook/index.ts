import { createClient } from 'npm:@supabase/supabase-js@2';
import { json } from './_shared.ts';

const MAP: Record<string, string> = { approved: 'paid', rejected: 'failed', cancelled: 'failed', refunded: 'refunded', charged_back: 'refunded' };
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function validSignature(req: Request, dataId: string | null): Promise<boolean> {
  const secret = Deno.env.get('MERCADOPAGO_WEBHOOK_SECRET'), sig = req.headers.get('x-signature');
  if (!secret || !sig) return false; // sin secreto configurado se rechaza todo
  const p = Object.fromEntries(sig.split(',').map((x) => x.trim().split('=') as [string, string]));
  if (!p.ts || !p.v1) return false;
  const id = dataId && /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const rid = req.headers.get('x-request-id');
  const manifest = `${id ? `id:${id};` : ''}${rid ? `request-id:${rid};` : ''}ts:${p.ts};`;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mine = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest)));
  if (mine.length !== p.v1.length) return false;
  let diff = 0; for (let i = 0; i < mine.length; i++) diff |= mine.charCodeAt(i) ^ p.v1.charCodeAt(i); // comparación en tiempo constante
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'método no permitido' }, 405);
  const url = new URL(req.url);
  const body = await req.json().catch(() => null) as { type?: string; data?: { id?: string | number } } | null;
  const qid = url.searchParams.get('data.id');
  const dataId = qid ?? (body?.data?.id != null ? String(body.data.id) : null);
  const type = url.searchParams.get('type') ?? url.searchParams.get('topic') ?? body?.type;

  if (!(await validSignature(req, qid ?? dataId))) return json({ error: 'firma inválida' }, 401); // 1) autenticidad
  if (type !== 'payment' || !dataId) return json({ ok: true, ignored: true });

  // 2) verificación: se consulta el pago directamente a Mercado Pago
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, { headers: { Authorization: `Bearer ${Deno.env.get('MERCADOPAGO_ACCESS_TOKEN')}` } }).catch(() => null);
  if (!r || !r.ok) return json({ error: 'no se pudo verificar' }, 502); // MP reintenta
  const pay = await r.json();
  const status = MAP[String(pay.status)];
  const orderId = String(pay.external_reference ?? '');
  if (!status || !/^[0-9a-f-]{36}$/i.test(orderId)) return json({ ok: true, ignored: true });
  if (status === 'paid' && pay.currency_id !== (Deno.env.get('CURRENCY') ?? 'MXN')) return json({ ok: true, ignored: 'moneda distinta' });

  // 3) registro idempotente y confirmación (la función SQL compara el monto con el total del pedido)
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await sb.rpc('apply_payment_result', { p_order: orderId, p_provider: 'mercadopago', p_payment_id: String(pay.id), p_status: status, p_amount: Number(pay.transaction_amount), p_payload: pay });
  if (error) { console.error('apply_payment_result', error); return json({ error: 'error interno' }, 500); }
  if (data !== 'ok') console.warn(`MP webhook: ${data} (pedido ${orderId}, pago ${pay.id})`);
  return json({ ok: true, result: data });
});
