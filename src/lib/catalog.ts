import { supabase } from './supabase';
import type { Category, Product } from './types';

export type Filters = { q?: string; category?: string; brand?: string; color?: string; type?: string; tag?: 'new' | 'sale' | 'best' | 'featured'; min?: number; max?: number; available?: boolean; sort?: 'new' | 'price_asc' | 'price_desc' | 'popular' };
export const SELECT = '*, categories(name,slug), product_images(*), product_variants(*)';
export const availableUnits = (p: Product) => p.product_variants.filter((v) => v.is_active).reduce((s, v) => s + Math.max(0, v.stock - v.reserved), 0);

/** Solo productos publicados (RLS también lo garantiza). Filtrado en el navegador: suficiente para catálogos pequeños/medianos. */
export async function getAllProducts(): Promise<Product[]> {
  const { data, error } = await supabase.from('products').select(SELECT).eq('is_published', true).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as Product[];
}
export async function getCategories(): Promise<Category[]> {
  const { data } = await supabase.from('categories').select('*').eq('is_active', true).order('sort_order');
  return (data ?? []) as Category[];
}
export function applyFilters(list: Product[], f: Filters): Product[] {
  const r = list.filter((p) => {
    if (f.q) { const s = f.q.toLowerCase(); if (![p.name, p.brand, p.model].some((x) => x?.toLowerCase().includes(s))) return false; }
    if (f.category && p.categories?.slug !== f.category) return false;
    if (f.brand && p.brand !== f.brand) return false;
    if (f.type && p.cap_type !== f.type) return false;
    if (f.color && !p.product_variants.some((v) => v.is_active && v.color === f.color)) return false;
    if (f.min != null && p.price < f.min) return false;
    if (f.max != null && p.price > f.max) return false;
    if (f.available && availableUnits(p) <= 0) return false;
    if (f.tag === 'new' && !p.is_new) return false;
    if (f.tag === 'sale' && !p.is_on_sale) return false;
    if (f.tag === 'best' && !p.is_bestseller) return false;
    if (f.tag === 'featured' && !p.is_featured) return false;
    return true;
  });
  const by = { price_asc: (a: Product, b: Product) => a.price - b.price, price_desc: (a: Product, b: Product) => b.price - a.price, popular: (a: Product, b: Product) => b.sales_count - a.sales_count, new: (a: Product, b: Product) => +new Date(b.created_at) - +new Date(a.created_at) };
  return r.sort(by[f.sort ?? 'new']);
}
