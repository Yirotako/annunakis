-- =====================================================================
-- ETAPA 3: creación atómica de pedidos, favoritos, políticas
-- =====================================================================
create table favorites (
  user_id uuid not null references profiles(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
alter table favorites enable row level security;
create policy fav_own on favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());

insert into store_settings (key, value, is_public) values
  ('policy_privacy','""',true), ('policy_shipping','""',true)
on conflict (key) do nothing;

-- create_order: TODO ocurre en UNA transacción (si algo falla, no queda nada a medias).
-- Los precios SIEMPRE se leen de la base; nada del navegador decide montos.
-- Web: reserva inventario. WhatsApp: valida disponibilidad pero NO reserva (evita bloquear stock con pedidos sin confirmar).
create or replace function create_order(
  p_user uuid, p_channel order_channel, p_method payment_method,
  p_customer jsonb, p_items jsonb, p_coupon text, p_idem text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_existing orders%rowtype;
  v_id uuid := gen_random_uuid();
  v_number text;
  r record;
  v_var product_variants%rowtype;
  v_prod products%rowtype;
  v_coupon coupons%rowtype;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_shipping numeric(12,2) := 0;
  v_flat numeric; v_free numeric;
  v_total numeric(12,2);
begin
  if p_idem is not null then
    select * into v_existing from orders where idempotency_key = p_idem;
    if found then
      return jsonb_build_object('order_id', v_existing.id, 'order_number', v_existing.order_number, 'total', v_existing.total, 'duplicate', true);
    end if;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART';
  end if;

  insert into orders (id, user_id, channel, payment_method, customer_name, customer_email, customer_phone,
                      shipping_street, shipping_city, shipping_state, shipping_postal_code, delivery_notes,
                      subtotal, total, idempotency_key)
  values (v_id, p_user, p_channel, p_method, p_customer->>'name', nullif(p_customer->>'email',''), p_customer->>'phone',
          nullif(p_customer->>'street',''), nullif(p_customer->>'city',''), nullif(p_customer->>'state',''),
          nullif(p_customer->>'postal_code',''), nullif(p_customer->>'notes',''), 0, 0, p_idem)
  returning order_number into v_number;

  -- orden por id para evitar bloqueos cruzados entre pedidos simultáneos
  for r in
    select (x->>'variant_id')::uuid as variant_id, sum((x->>'quantity')::int)::int as qty
    from jsonb_array_elements(p_items) x group by 1 order by 1
  loop
    select * into v_var from product_variants where id = r.variant_id and is_active for update;
    if not found then raise exception 'ITEM_UNAVAILABLE'; end if;
    select * into v_prod from products where id = v_var.product_id and is_published;
    if not found then raise exception 'ITEM_UNAVAILABLE'; end if;
    if r.qty < 1 or r.qty > 50 then raise exception 'BAD_QUANTITY'; end if;
    if (v_var.stock - v_var.reserved) < r.qty then raise exception 'OUT_OF_STOCK: %', v_prod.name; end if;

    insert into order_items (order_id, variant_id, product_name, color, size, unit_price, unit_cost, quantity)
    values (v_id, v_var.id, v_prod.name, v_var.color, v_var.size, v_prod.price, v_prod.cost, r.qty);
    v_subtotal := v_subtotal + v_prod.price * r.qty;

    if p_channel = 'web' then
      update product_variants set reserved = reserved + r.qty where id = v_var.id;
      insert into inventory_movements (variant_id, type, quantity, order_id, note)
      values (v_var.id, 'reserve', r.qty, v_id, 'Reserva por pedido ' || v_number);
    end if;
  end loop;

  if p_coupon is not null and btrim(p_coupon) <> '' then
    select * into v_coupon from coupons
     where upper(code) = upper(btrim(p_coupon)) and is_active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
       and (max_uses is null or uses_count < max_uses)
     for update;
    if not found then raise exception 'COUPON_INVALID'; end if;
    if v_subtotal < v_coupon.min_purchase then raise exception 'COUPON_MIN_PURCHASE'; end if;
    v_discount := case when v_coupon.percent_off is not null
                       then round(v_subtotal * v_coupon.percent_off / 100, 2)
                       else least(v_coupon.amount_off, v_subtotal) end;
    update coupons set uses_count = uses_count + 1 where id = v_coupon.id;
    insert into coupon_redemptions (coupon_id, order_id, user_id) values (v_coupon.id, v_id, p_user);
  end if;

  select (value #>> '{}')::numeric into v_flat from store_settings where key = 'shipping_flat_rate' and jsonb_typeof(value) = 'number';
  select (value #>> '{}')::numeric into v_free from store_settings where key = 'free_shipping_min' and jsonb_typeof(value) = 'number';
  v_shipping := coalesce(v_flat, 0);
  if v_free is not null and (v_subtotal - v_discount) >= v_free then v_shipping := 0; end if;
  v_total := v_subtotal - v_discount + v_shipping;

  update orders set subtotal = v_subtotal, discount_total = v_discount, shipping_total = v_shipping,
                    total = v_total, coupon_id = v_coupon.id
   where id = v_id;

  return jsonb_build_object('order_id', v_id, 'order_number', v_number, 'total', v_total, 'duplicate', false);
end $$;
revoke all on function create_order(uuid, order_channel, payment_method, jsonb, jsonb, text, text) from public, anon, authenticated;
grant execute on function create_order(uuid, order_channel, payment_method, jsonb, jsonb, text, text) to service_role;
