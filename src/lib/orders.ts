import { supabase } from './supabase';
import { money } from './format';
import { waLink } from './settings';
import type { CartItem } from './cart';

export type Customer = { name: string; email: string; phone: string; street: string; city: string; state: string; postal_code: string; notes: string };
export type PlacedOrder = { order_id: string; order_number: string; total: number; token: string; duplicate: boolean; items: { product_name: string; color: string; size: string; unit_price: number; quantity: number }[] };

const MSG: Record<string, string> = {
  EMPTY_CART: 'Tu carrito está vacío.', ITEM_UNAVAILABLE: 'Un producto de tu carrito ya no está disponible.', BAD_QUANTITY: 'Cantidad inválida.',
  COUPON_INVALID: 'Cupón no válido o vencido.', COUPON_MIN_PURCHASE: 'Tu compra no alcanza el mínimo del cupón.', METHOD_DISABLED: 'Ese método de pago no está disponible.',
  BAD_METHOD: 'Método de pago inválido.', BAD_CUSTOMER: 'Revisa tus datos de contacto y entrega.', RATE_LIMIT: 'Demasiados pedidos seguidos. Intenta más tarde o contáctanos.',
  ZONE: 'Por ahora no enviamos a ese estado.',
};
export function orderError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? '';
  if (m.includes('OUT_OF_STOCK')) return `Sin existencias suficientes: ${m.split('OUT_OF_STOCK:')[1]?.trim() || 'un producto'}.`;
  if (m.startsWith('ZONE')) return m.split('ZONE:')[1]?.trim() ? `Por ahora solo enviamos a: ${m.split('ZONE:')[1].trim()}.` : MSG.ZONE;
  const k = Object.keys(MSG).find((x) => m.includes(x));
  return k ? MSG[k] : 'No pudimos registrar tu pedido. Intenta de nuevo.';
}

export async function placeOrder(a: { channel: 'web' | 'whatsapp'; method: 'bank_transfer' | 'mercadopago'; items: CartItem[]; coupon?: string; customer?: Customer; key: string }): Promise<PlacedOrder> {
  const { data, error } = await supabase.rpc('place_order', {
    p_channel: a.channel, p_method: a.method, p_customer: a.customer ?? {}, p_items: a.items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity })),
    p_coupon: a.coupon || null, p_idem: a.key,
  });
  if (error) throw new Error(orderError(error));
  return data as PlacedOrder;
}

/** Registra el pedido (sin marcarlo como pagado) y devuelve la URL de WhatsApp con el mensaje armado. */
export async function whatsappOrderUrl(number: string, items: CartItem[], coupon?: string): Promise<string> {
  if (!number) throw new Error('La tienda aún no configuró su número de WhatsApp.');
  const o = await placeOrder({ channel: 'whatsapp', method: 'bank_transfer', items, coupon, key: crypto.randomUUID() });
  const lines = o.items.map((i) => `• ${i.quantity} x ${i.product_name} (${i.color}${i.size !== 'Única' ? `, ${i.size}` : ''}) — ${money(Number(i.unit_price))} c/u`);
  return waLink(number, `Hola, quiero hacer este pedido:\n${lines.join('\n')}\n\nTotal estimado: ${money(Number(o.total))}\nReferencia: ${o.order_number}`)!;
}

/** Inicia el pago con Mercado Pago (Edge Function: el token de MP vive solo en Supabase). */
export async function startMercadoPago(o: PlacedOrder): Promise<string> {
  const { data, error } = await supabase.functions.invoke('mp-create-preference', { body: { orderNumber: o.order_number, token: o.token } });
  if (error || !data?.url) {
    await supabase.rpc('cancel_order_public', { p_number: o.order_number, p_token: o.token }); // libera el stock reservado
    throw new Error('No pudimos iniciar el pago con Mercado Pago. Intenta de nuevo o elige transferencia.');
  }
  return data.url as string;
}
