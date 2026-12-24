export type Variant = { id: string; color: string; color_hex: string | null; size: string; stock: number; reserved: number; low_stock_threshold: number; is_active: boolean; sku?: string | null };
export type Img = { id: string; storage_path: string; alt: string | null; is_primary: boolean; sort_order: number };
export type Product = {
  id: string; name: string; slug: string; description: string | null; price: number; compare_at_price: number | null; cost?: number | null;
  brand: string | null; model: string | null; cap_type: string | null; fit_type: string | null; category_id: string | null;
  is_published: boolean; is_featured: boolean; is_new: boolean; is_on_sale: boolean; is_bestseller: boolean; is_test: boolean; sales_count: number; created_at: string;
  categories: { name: string; slug: string } | null; product_images: Img[]; product_variants: Variant[];
};
export type Category = { id: string; name: string; slug: string; sort_order: number; is_active: boolean };
export type Settings = {
  store_name: string; whatsapp_number: string; contact_email: string; store_info: string; announcement: string; logo_url: string; favicon_url: string;
  bank_transfer_instructions: string; shipping_flat_rate: number; free_shipping_min: number | null;
  payment_methods: { mercadopago: boolean; bank_transfer: boolean }; shipping_zones: string[];
  theme: { background: string; card: string; primary: string; text: string };
  hero: { title: string; subtitle: string; image: string; cta_label: string };
  benefits: { title: string; text: string }[]; socials: { instagram?: string; facebook?: string; tiktok?: string };
};
export type PricedLine = { variantId: string; name: string; slug: string; color: string; size: string; price: number; quantity: number; available: number; image: string | null };
export type Priced = { lines: PricedLine[]; missing: string[]; subtotal: number; discount: number; shipping: number; total: number; couponError?: string; couponApplied?: string };
