-- =====================================================================
-- 006: BACKEND SIN SERVIDOR para GitHub Pages
-- Todo lo que antes hacía el servidor Next.js (service role) pasa a:
--   * funciones SQL SECURITY DEFINER que validan TODO dentro de la base de datos
--   * políticas de Storage por rol (admin) y límites de tipo/tamaño en los buckets
--   * pg_cron para expirar pedidos
--   * Edge Functions (Mercado Pago y comprobantes) -> carpeta supabase/functions
-- Ejecutar DESPUÉS de 001, 002, 004 y 005.
-- =====================================================================

create or replace function _norm(t text) returns text language sql immutable as
$$ select translate(lower(btrim(coalesce(t,''))), 'áéíóúüñ', 'aeiouun') $$;

-- ---------------------------------------------------------------------
-- Cotización del carrito (precios, stock, cupón y envío SIEMPRE desde la base)
-- ---------------------------------------------------------------------
create or replace function price_cart(p_items jsonb, p_coupon text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r record; v record; c coupons%rowtype;
  v_lines jsonb := '[]'::jsonb; v_missing jsonb := '[]'::jsonb;
  v_sub numeric := 0; v_disc numeric := 0; v_ship numeric := 0; v_flat numeric; v_free numeric;
  v_cerr text; v_capplied text;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then
    return jsonb_build_object('lines','[]'::jsonb,'missing','[]'::jsonb,'subtotal',0,'discount',0,'shipping',0,'total',0);
  end if;
  for r in select (x->>'variant_id')::uuid as vid, least(50, sum(greatest(1, (x->>'quantity')::int)))::int as qty
           from jsonb_array_elements(p_items) x group by 1 loop
    select pv.id, pv.color, pv.size, pv.stock, pv.reserved, p.name, p.slug, p.price,
           (select i.storage_path from product_images i where i.product_id = p.id order by i.is_primary desc, i.sort_order limit 1) as img
      into v
      from product_variants pv join products p on p.id = pv.product_id
     where pv.id = r.vid and pv.is_active and p.is_published;
    if not found then
      v_missing := v_missing || to_jsonb(r.vid::text);
    else
      v_lines := v_lines || jsonb_build_object('variantId', v.id, 'name', v.name, 'slug', v.slug, 'color', v.color, 'size', v.size,
        'price', v.price, 'quantity', r.qty, 'available', greatest(0, v.stock - v.reserved), 'image', v.img);
      v_sub := v_sub + v.price * r.qty;
    end if;
  end loop;

  if p_coupon is not null and btrim(p_coupon) <> '' and v_sub > 0 then
    select * into c from coupons where upper(code) = upper(btrim(p_coupon)) and is_active;
    if not found or (c.starts_at is not null and c.starts_at > now()) or (c.ends_at is not null and c.ends_at < now())
       or (c.max_uses is not null and c.uses_count >= c.max_uses) then v_cerr := 'Cupón no válido o vencido.';
    elsif v_sub < c.min_purchase then v_cerr := 'Compra mínima para este cupón: $' || to_char(c.min_purchase, 'FM999999990.00') || '.';
    else
      v_disc := case when c.percent_off is not null then round(v_sub * c.percent_off / 100, 2) else least(c.amount_off, v_sub) end;
      v_capplied := c.code;
    end if;
  end if;

  select (value #>> '{}')::numeric into v_flat from store_settings where key = 'shipping_flat_rate' and jsonb_typeof(value) = 'number';
  select (value #>> '{}')::numeric into v_free from store_settings where key = 'free_shipping_min' and jsonb_typeof(value) = 'number';
  if v_sub > 0 then
    v_ship := coalesce(v_flat, 0);
    if v_free is not null and (v_sub - v_disc) >= v_free then v_ship := 0; end if;
  end if;
  return jsonb_build_object('lines', v_lines, 'missing', v_missing, 'subtotal', v_sub, 'discount', v_disc, 'shipping', v_ship,
                            'total', v_sub - v_disc + v_ship, 'couponError', v_cerr, 'couponApplied', v_capplied);
end $$;

-- ---------------------------------------------------------------------
-- Crear pedido desde el navegador (anónimo o con sesión). El usuario sale de auth.uid(), no de un parámetro.
-- ---------------------------------------------------------------------
create or replace function place_order(p_channel order_channel, p_method payment_method, p_customer jsonb, p_items jsonb, p_coupon text, p_idem text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid(); v_cust jsonb := coalesce(p_customer, '{}'::jsonb); v_methods jsonb; v_zones jsonb;
  v_res jsonb; v_token uuid; v_items jsonb; v_count int; v_total int; v_key text; v_prof record; k text;
  v_method payment_method;
begin
  if p_idem is null or length(p_idem) < 8 or length(p_idem) > 100 then raise exception 'BAD_CUSTOMER'; end if;
  v_key := coalesce(v_user::text, 'anon') || ':' || p_idem;

  if p_channel = 'web' then
    if p_method not in ('bank_transfer', 'mercadopago') then raise exception 'BAD_METHOD'; end if;
    select value into v_methods from store_settings where key = 'payment_methods';
    if coalesce((v_methods ->> (p_method::text))::boolean, false) = false then raise exception 'METHOD_DISABLED'; end if;
    foreach k in array array['name','email','phone','street','city','state','postal_code'] loop
      if length(btrim(coalesce(v_cust ->> k, ''))) < 2 or length(v_cust ->> k) > 200 then raise exception 'BAD_CUSTOMER'; end if;
    end loop;
    if (v_cust ->> 'email') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'BAD_CUSTOMER'; end if;
    select value into v_zones from store_settings where key = 'shipping_zones';
    if jsonb_typeof(v_zones) = 'array' and jsonb_array_length(v_zones) > 0
       and not exists (select 1 from jsonb_array_elements_text(v_zones) z where _norm(z) = _norm(v_cust ->> 'state')) then
      raise exception 'ZONE: %', (select string_agg(z, ', ') from jsonb_array_elements_text(v_zones) z);
    end if;
    v_cust := jsonb_build_object('name', btrim(v_cust ->> 'name'), 'email', btrim(v_cust ->> 'email'), 'phone', btrim(v_cust ->> 'phone'),
      'street', btrim(v_cust ->> 'street'), 'city', btrim(v_cust ->> 'city'), 'state', btrim(v_cust ->> 'state'),
      'postal_code', btrim(v_cust ->> 'postal_code'), 'notes', left(coalesce(v_cust ->> 'notes', ''), 300));
    v_method := p_method;
  else
    v_cust := jsonb_build_object('name', 'Cliente WhatsApp (por confirmar)', 'email', '', 'phone', 'por confirmar', 'street', '', 'city', '', 'state', '', 'postal_code', '', 'notes', '');
    if v_user is not null then
      select full_name, phone, email into v_prof from profiles where id = v_user;
      v_cust := jsonb_build_object('name', coalesce(v_prof.full_name, 'Cliente WhatsApp (por confirmar)'), 'email', coalesce(v_prof.email, ''),
        'phone', coalesce(v_prof.phone, 'por confirmar'), 'street', '', 'city', '', 'state', '', 'postal_code', '', 'notes', '');
    end if;
    v_method := 'whatsapp';
  end if;

  -- Límites anti-abuso (básicos): por usuario/teléfono y un corte global por hora
  select count(*) into v_total from orders where created_at > now() - interval '1 hour';
  if v_total >= 300 then raise exception 'RATE_LIMIT'; end if;
  if v_user is not null then
    select count(*) into v_count from orders where user_id = v_user and created_at > now() - interval '1 hour';
    if v_count >= 8 then raise exception 'RATE_LIMIT'; end if;
  elsif v_cust ->> 'phone' <> 'por confirmar' then
    select count(*) into v_count from orders where customer_phone = v_cust ->> 'phone' and created_at > now() - interval '1 hour';
    if v_count >= 5 then raise exception 'RATE_LIMIT'; end if;
  else
    select count(*) into v_count from orders where user_id is null and customer_phone = 'por confirmar' and created_at > now() - interval '1 hour';
    if v_count >= 40 then raise exception 'RATE_LIMIT'; end if;
  end if;

  v_res := create_order(v_user, p_channel, v_method, v_cust, p_items, p_coupon, v_key);

  select public_token into v_token from orders where id = (v_res ->> 'order_id')::uuid;
  select coalesce(jsonb_agg(jsonb_build_object('product_name', product_name, 'color', color, 'size', size, 'unit_price', unit_price, 'quantity', quantity)), '[]'::jsonb)
    into v_items from order_items where order_id = (v_res ->> 'order_id')::uuid;
  return v_res || jsonb_build_object('token', v_token, 'items', v_items);
end $$;

-- Estado público de un pedido (solo con su token secreto)
create or replace function get_order_public(p_number text, p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('payment_method', payment_method, 'payment_status', payment_status, 'status', status)
  from orders where order_number = p_number and public_token = p_token;
$$;

-- Cancelar un pedido propio aún sin pagar (con token): libera el stock
create or replace function cancel_order_public(p_number text, p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare o orders%rowtype;
begin
  select * into o from orders where order_number = p_number and public_token = p_token for update;
  if not found or o.channel <> 'web' or o.status <> 'pending' or o.payment_status not in ('unpaid', 'failed') then return false; end if;
  perform _set_order_status(o.id, 'cancelled', null, null);
  update orders set idempotency_key = null where id = o.id;
  return true;
end $$;

revoke all on function price_cart(jsonb, text), place_order(order_channel, payment_method, jsonb, jsonb, text, text),
  get_order_public(text, uuid), cancel_order_public(text, uuid) from public;
grant execute on function price_cart(jsonb, text), place_order(order_channel, payment_method, jsonb, jsonb, text, text),
  get_order_public(text, uuid), cancel_order_public(text, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Storage: el admin sube desde el navegador; la base impone tipo y tamaño
-- ---------------------------------------------------------------------
update storage.buckets set file_size_limit = 4194304, allowed_mime_types = array['image/jpeg','image/png','image/webp'] where id in ('product-images','branding');
update storage.buckets set file_size_limit = 4194304, allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'] where id = 'receipts';

drop policy if exists "admin inserta imagenes" on storage.objects;
drop policy if exists "admin actualiza imagenes" on storage.objects;
drop policy if exists "admin borra imagenes" on storage.objects;
drop policy if exists "admin lee comprobantes" on storage.objects;
create policy "admin inserta imagenes"  on storage.objects for insert to authenticated with check (bucket_id in ('product-images','branding') and public.is_admin());
create policy "admin actualiza imagenes" on storage.objects for update to authenticated using (bucket_id in ('product-images','branding') and public.is_admin());
create policy "admin borra imagenes"    on storage.objects for delete to authenticated using (bucket_id in ('product-images','branding') and public.is_admin());
create policy "admin lee comprobantes"  on storage.objects for select to authenticated using (bucket_id = 'receipts' and public.is_admin());
-- Los comprobantes de los clientes los sube la Edge Function "upload-receipt" (service role).

-- ---------------------------------------------------------------------
-- Expiración automática de pedidos sin pago (reemplaza al cron de Vercel)
-- ---------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron;
  begin perform cron.unschedule('expire-unpaid-orders'); exception when others then null; end;
  perform cron.schedule('expire-unpaid-orders', '15 * * * *', 'select public.expire_unpaid_orders(72, 24)');
exception when others then
  raise notice 'pg_cron no disponible: actívalo en Database > Extensions y vuelve a ejecutar este bloque. (%)', sqlerrm;
end $$;
