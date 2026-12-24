-- =====================================================================
-- ETAPA 1: Esquema, índices y RLS  (Supabase / PostgreSQL)
-- Ejecutar en: Supabase Dashboard > SQL Editor.  NO PROBADO en tu proyecto.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- Tipos ----------
create type user_role      as enum ('customer','admin');
create type order_status   as enum ('pending','confirmed','preparing','shipped','delivered','cancelled');
create type payment_status as enum ('unpaid','pending_review','paid','failed','refunded');
create type payment_method as enum ('mercadopago','bank_transfer','whatsapp','cash');
create type order_channel  as enum ('web','whatsapp');
create type movement_type  as enum ('purchase_in','sale_out','reserve','release','adjustment');

-- ---------- Utilidades ----------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- profiles ----------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role user_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_upd before update on profiles for each row execute function set_updated_at();

-- is_admin(): SECURITY DEFINER para evitar recursión de RLS
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- Todo usuario nuevo nace como 'customer'. Nunca se acepta el rol desde el cliente.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name) values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Bloquea la escalada de privilegios (cambiar el propio rol)
create or replace function prevent_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and not is_admin() and auth.role() <> 'service_role' then
    raise exception 'No autorizado para cambiar el rol';
  end if;
  return new;
end $$;
create trigger trg_profiles_role before update on profiles
  for each row execute function prevent_role_change();

-- ---------- Catálogo ----------
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  parent_id uuid references categories(id) on delete set null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  price numeric(12,2) not null check (price >= 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= 0),
  cost numeric(12,2) check (cost is null or cost >= 0),      -- para ganancias estimadas (solo admin)
  brand text,
  model text,
  cap_type text,                                              -- snapback, trucker, dad hat...
  fit_type text,                                              -- ajustable, cerrada, talla
  category_id uuid references categories(id) on delete set null,
  is_published boolean not null default false,
  is_featured boolean not null default false,
  is_new boolean not null default false,
  is_on_sale boolean not null default false,
  is_bestseller boolean not null default false,
  sales_count int not null default 0,
  is_test boolean not null default false,                     -- datos de prueba identificables
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_products_upd before update on products for each row execute function set_updated_at();
create index idx_products_category  on products(category_id);
create index idx_products_published on products(is_published, created_at desc);
create index idx_products_brand     on products(brand);

create table product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  storage_path text not null,
  alt text,
  is_primary boolean not null default false,
  sort_order int not null default 0
);
create index idx_product_images_product on product_images(product_id);
create unique index uq_product_primary_image on product_images(product_id) where is_primary;

create table product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  color text not null,
  color_hex text,
  size text not null default 'Única',
  sku text unique,
  stock int not null default 0 check (stock >= 0),
  reserved int not null default 0 check (reserved >= 0),
  low_stock_threshold int not null default 3,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (product_id, color, size),
  check (reserved <= stock)
);
create index idx_variants_product on product_variants(product_id);

create table inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants(id) on delete restrict,
  type movement_type not null,
  quantity int not null,                    -- positivo o negativo
  order_id uuid,                            -- FK se agrega tras crear orders
  note text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index idx_inv_mov_variant on inventory_movements(variant_id, created_at desc);

-- ---------- Direcciones ----------
create table addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  full_name text not null,
  phone text not null,
  street text not null,
  city text not null,
  state text not null,
  postal_code text not null,
  delivery_notes text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_addresses_user on addresses(user_id);

-- ---------- Cupones ----------
create table coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  percent_off numeric(5,2) check (percent_off between 0 and 100),
  amount_off numeric(12,2) check (amount_off >= 0),
  min_purchase numeric(12,2) not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  max_uses int,
  uses_count int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((percent_off is not null) <> (amount_off is not null))   -- uno u otro
);

-- ---------- Carritos ----------
create table carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  guest_token uuid unique,                  -- invitados: solo accesible vía servidor
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_id is not null or guest_token is not null)
);
create unique index uq_cart_user on carts(user_id) where user_id is not null;

create table cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references carts(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete cascade,
  quantity int not null check (quantity > 0),
  unique (cart_id, variant_id)
);

-- ---------- Pedidos ----------
create sequence order_number_seq start 1001;

create table orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('GR-' || nextval('order_number_seq')),
  user_id uuid references profiles(id) on delete set null,   -- null = invitado
  channel order_channel not null default 'web',
  status order_status not null default 'pending',
  payment_status payment_status not null default 'unpaid',
  payment_method payment_method,
  customer_name text not null,
  customer_email text,
  customer_phone text not null,
  shipping_street text, shipping_city text, shipping_state text,
  shipping_postal_code text, delivery_notes text,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  discount_total numeric(12,2) not null default 0,
  shipping_total numeric(12,2) not null default 0,
  total numeric(12,2) not null check (total >= 0),
  coupon_id uuid references coupons(id) on delete set null,
  tracking_number text,
  idempotency_key text unique,              -- evita pedidos duplicados
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_orders_upd before update on orders for each row execute function set_updated_at();
create index idx_orders_user    on orders(user_id, created_at desc);
create index idx_orders_status  on orders(status, created_at desc);
alter table inventory_movements add constraint fk_mov_order foreign key (order_id) references orders(id) on delete set null;

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  variant_id uuid references product_variants(id) on delete set null,
  product_name text not null,               -- snapshot
  color text, size text,
  unit_price numeric(12,2) not null check (unit_price >= 0),  -- precio calculado en servidor
  unit_cost numeric(12,2),
  quantity int not null check (quantity > 0)
);
create index idx_order_items_order on order_items(order_id);

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  provider payment_method not null,
  provider_payment_id text,                 -- id de Mercado Pago
  status payment_status not null default 'pending_review',
  amount numeric(12,2) not null,
  receipt_path text,                        -- comprobante de transferencia (Storage privado)
  raw_payload jsonb,                        -- respuesta verificada del proveedor
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, provider_payment_id)    -- webhook idempotente
);
create index idx_payments_order on payments(order_id);

create table coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references coupons(id) on delete cascade,
  order_id uuid not null references orders(id) on delete cascade,
  user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (coupon_id, order_id)
);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text,
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (product_id, user_id)
);

-- Ajustes de tienda (clave/valor). El nombre NO está fijo en el código.
create table store_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default true,  -- false = solo admin/servidor (datos bancarios, etc.)
  updated_at timestamptz not null default now()
);
insert into store_settings (key, value, is_public) values
  ('store_name',      '"Mi Tienda de Gorras"', true),
  ('whatsapp_number', '""', true),
  ('contact_email',   '""', true),
  ('theme',           '{"background":"#F5F0E6","card":"#FFFFFF","primary":"#7B5233","text":"#3B2314"}', true),
  ('free_shipping_min','null', true),
  ('shipping_flat_rate','0', true),
  ('bank_transfer_instructions','""', true);

-- =====================================================================
-- ROW LEVEL SECURITY
-- Regla general: el servidor (service_role) crea pedidos, valida precios,
-- descuenta inventario y procesa webhooks. El cliente NUNCA escribe orders/payments.
-- =====================================================================
alter table profiles            enable row level security;
alter table categories          enable row level security;
alter table products            enable row level security;
alter table product_images      enable row level security;
alter table product_variants    enable row level security;
alter table inventory_movements enable row level security;
alter table addresses           enable row level security;
alter table coupons             enable row level security;
alter table coupon_redemptions  enable row level security;
alter table carts               enable row level security;
alter table cart_items          enable row level security;
alter table orders              enable row level security;
alter table order_items         enable row level security;
alter table payments            enable row level security;
alter table reviews             enable row level security;
alter table store_settings      enable row level security;

-- profiles
create policy profiles_select_own  on profiles for select using (id = auth.uid() or is_admin());
create policy profiles_update_own  on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_all   on profiles for all using (is_admin()) with check (is_admin());

-- catálogo público (solo publicado) + admin total
create policy categories_read  on categories for select using (is_active or is_admin());
create policy categories_admin on categories for all using (is_admin()) with check (is_admin());

create policy products_read  on products for select using (is_published or is_admin());
create policy products_admin on products for all using (is_admin()) with check (is_admin());

create policy images_read  on product_images for select
  using (exists (select 1 from products p where p.id = product_id and (p.is_published or is_admin())));
create policy images_admin on product_images for all using (is_admin()) with check (is_admin());

create policy variants_read  on product_variants for select
  using (exists (select 1 from products p where p.id = product_id and (p.is_published or is_admin())));
create policy variants_admin on product_variants for all using (is_admin()) with check (is_admin());

-- inventario: solo admin (el servidor usa service_role)
create policy inv_admin on inventory_movements for all using (is_admin()) with check (is_admin());

-- direcciones: dueño
create policy addr_own   on addresses for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy addr_admin on addresses for select using (is_admin());

-- cupones: solo admin ven/gestionan; el servidor los valida
create policy coupons_admin on coupons for all using (is_admin()) with check (is_admin());
create policy redemptions_admin on coupon_redemptions for select using (is_admin());

-- carritos: usuarios autenticados, los suyos. Invitados -> por servidor.
create policy carts_own on carts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_items_own on cart_items for all
  using (exists (select 1 from carts c where c.id = cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from carts c where c.id = cart_id and c.user_id = auth.uid()));

-- pedidos: lectura propia; escritura solo admin/servidor
create policy orders_read_own on orders for select using (user_id = auth.uid() or is_admin());
create policy orders_admin_upd on orders for update using (is_admin()) with check (is_admin());
create policy order_items_read on order_items for select
  using (exists (select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or is_admin())));
create policy payments_read on payments for select
  using (exists (select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or is_admin())));
create policy payments_admin_upd on payments for update using (is_admin()) with check (is_admin());

-- reseñas: públicas si aprobadas; el cliente escribe las suyas (quedan sin aprobar)
create policy reviews_read on reviews for select using (is_approved or user_id = auth.uid() or is_admin());
create policy reviews_insert on reviews for insert
  with check (user_id = auth.uid() and is_approved = false);
create policy reviews_admin on reviews for all using (is_admin()) with check (is_admin());

-- ajustes: público solo is_public; admin todo
create policy settings_read  on store_settings for select using (is_public or is_admin());
create policy settings_admin on store_settings for all using (is_admin()) with check (is_admin());

-- =====================================================================
-- Reserva atómica de inventario (solo service_role)
-- =====================================================================
create or replace function reserve_stock(p_variant uuid, p_qty int, p_order uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update product_variants
     set reserved = reserved + p_qty
   where id = p_variant and is_active and (stock - reserved) >= p_qty;
  if not found then return false; end if;
  insert into inventory_movements(variant_id,type,quantity,order_id,note)
  values (p_variant,'reserve',p_qty,p_order,'Reserva por pedido');
  return true;
end $$;
revoke all on function reserve_stock(uuid,int,uuid) from public, anon, authenticated;
grant execute on function reserve_stock(uuid,int,uuid) to service_role;

-- =====================================================================
-- STORAGE (crear en el Dashboard o con SQL):
--   bucket 'product-images'  -> público (lectura), escritura solo admin
--   bucket 'branding'        -> público (logo, favicon, banners)
--   bucket 'receipts'        -> PRIVADO (comprobantes); acceso por URL firmada desde el servidor
-- =====================================================================

-- ADMIN INICIAL: regístrate normalmente y luego ejecuta (con TU correo):
--   update profiles set role='admin' where id = (select id from auth.users where email='tu@correo.com');
