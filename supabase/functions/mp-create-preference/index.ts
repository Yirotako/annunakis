import { createClient } from 'npm:@supabase/supabase-js@2';
import { cors, json } from './_shared.ts';

// Crea la preferencia de pago. El monto sale del PEDIDO en la base, nunca del navegador.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { orderNumber, token } = await req.json().catch(() => ({}));
  if (!/^GR-\d{1,10}$/.test(orderNumber ?? '') || !/^[0-9a-f-]{36}$/i.test(token ?? '')) return json({ error: 'solicitud inválida' }, 400);

  const mpToken = Deno.env.get('MERCADOPAGO_ACCESS_TOKEN'), site = Deno.env.get('SITE_URL');
  if (!mpToken || !site) return json({ error: 'Mercado Pago no configurado' }, 503);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: o } = await sb.from('orders').select('id,total,customer_email,customer_name,payment_method,payment_status,status').eq('order_number', orderNumber).eq('public_token', token).maybeSingle();
  if (!o || o.payment_method !== 'mercadopago' || o.status !== 'pending' || !['unpaid', 'failed'].includes(o.payment_status)) return json({ error: 'pedido no válido' }, 404);

  const back = (r: string) => `${site.replace(/\/?$/, '/')}?mp=${r}&n=${orderNumber}&t=${token}`;
  const res = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: { Authorization: `Bearer ${mpToken}`, 'Content-Type': 'application/json', 'X-Idempotency-Key': `${o.id}-${Date.now()}` },
    body: JSON.stringify({
      items: [{ id: orderNumber, title: `Pedido ${orderNumber}`, quantity: 1, unit_price: Number(o.total), currency_id: Deno.env.get('CURRENCY') ?? 'MXN' }],
      payer: { email: o.customer_email, name: o.customer_name }, external_reference: o.id,
      notification_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/mp-webhook`,
      back_urls: { success: back('success'), failure: back('failure'), pending: back('pending') }, auto_return: 'approved',
    }),
  }).catch(() => null);
  if (!res || !res.ok) { console.error('MP preference', res?.status, await res?.text().catch(() => '')); return json({ error: 'no se pudo crear el pago' }, 502); }
  const pref = await res.json();
  await sb.from('payments').insert({ order_id: o.id, provider: 'mercadopago', status: 'unpaid', amount: o.total, raw_payload: { preference_id: pref.id } });
  return json({ url: pref.init_point });
});
