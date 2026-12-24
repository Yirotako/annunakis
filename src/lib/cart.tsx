import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import type { Priced } from './types';

export type CartItem = { variantId: string; quantity: number };
const KEY = 'cart:v1', CKEY = 'cart:coupon';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ctx = { items: CartItem[]; count: number; ready: boolean; coupon: string; setCoupon: (c: string) => void; add: (id: string, q?: number) => void; setQty: (id: string, q: number) => void; remove: (id: string) => void; clear: () => void };
const CartCtx = createContext<Ctx | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [coupon, setCoupon] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const arr = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      if (Array.isArray(arr)) setItems(arr.filter((i) => i && UUID.test(i.variantId) && Number.isInteger(i.quantity) && i.quantity > 0));
      setCoupon(localStorage.getItem(CKEY) ?? '');
    } catch { /* almacenamiento bloqueado */ }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(KEY, JSON.stringify(items)); localStorage.setItem(CKEY, coupon); } catch { /* ignore */ } }, [items, coupon, ready]);

  const add = useCallback((id: string, q = 1) => setItems((cur) => { const f = cur.find((i) => i.variantId === id); return f ? cur.map((i) => (i.variantId === id ? { ...i, quantity: Math.min(50, i.quantity + q) } : i)) : [...cur, { variantId: id, quantity: q }]; }), []);
  const setQty = useCallback((id: string, q: number) => setItems((cur) => (q < 1 ? cur.filter((i) => i.variantId !== id) : cur.map((i) => (i.variantId === id ? { ...i, quantity: Math.min(50, q) } : i)))), []);
  const remove = useCallback((id: string) => setItems((cur) => cur.filter((i) => i.variantId !== id)), []);
  const clear = useCallback(() => { setItems([]); setCoupon(''); }, []);
  const value = useMemo(() => ({ items, count: items.reduce((s, i) => s + i.quantity, 0), ready, coupon, setCoupon, add, setQty, remove, clear }), [items, ready, coupon, add, setQty, remove, clear]);
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}
export function useCart() { const c = useContext(CartCtx); if (!c) throw new Error('useCart fuera de CartProvider'); return c; }

/** Precios, stock, cupón y envío los calcula la función SQL price_cart (el navegador solo los muestra). */
export function usePriced() {
  const cart = useCart();
  const [data, setData] = useState<Priced | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!cart.ready) return;
    if (!cart.items.length) { setData(null); return; }
    let alive = true;
    setLoading(true);
    supabase.rpc('price_cart', { p_items: cart.items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity })), p_coupon: cart.coupon || null })
      .then(({ data: d }) => { if (!alive || !d) return; setData(d as Priced); (d as Priced).missing?.forEach((id) => cart.remove(id)); })
      .then(() => { if (alive) setLoading(false); }, () => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.items, cart.coupon, cart.ready]);
  return { data, loading };
}
