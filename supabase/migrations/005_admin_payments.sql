-- =====================================================================
-- ETAPAS 4-5: administración, inventario, pagos, buckets
-- =====================================================================
alter table profiles add column if not exists email text;
update profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email) values (new.id, new.raw_user_meta_data->>'full_name', new.email);
  return new;
end $$;

-- Estado del inventario por pedido: none | reserved | deducted
alter table orders add column if not exists stock_state text not null default 'none' check (stock_state in ('none','reserved','deducted'));
alter table orders add column if not exists public_token uuid not null default gen_random_uuid();  -- acceso del comprador a su confirmación
create or replace function orders_init_stock_state() returns trigger language plpgsql as $$
begin new.stock_state := case when new.channel = 'web' then 'reserved' else 'none' end; return new; end $$;
drop trigger if exists trg_orders_stock_state on orders;
create trigger trg_orders_stock_state before insert on orders for each row execute function orders_init_stock_state();
update orders set stock_state = case when status = 'cancelled' then 'none' when channel = 'web' then 'reserved' else 'none' end where stock_state = 'none';
create index if not exists idx_orders_phone_created on orders(customer_phone, created_at desc);

insert into store_settings (key, value, is_public) values
  ('payment_methods', '{"mercadopago":false,"bank_transfer":true}', true),
  ('shipping_zones',  '[]', true)
on conflict (key) do nothing;

insert into storage.buckets (id, name, public) values
  ('product-images','product-images',true), ('branding','branding',true), ('receipts','receipts',false)
on conflict (id) do nothing;
-- Las subidas y los comprobantes pasan por el servidor (service role); 'receipts' es privado y no tiene políticas públicas.

-- ---------------------------------------------------------------------
-- Núcleo: cambio de estado con inventario (sin chequeo de rol; NO expuesto)
-- ---------------------------------------------------------------------
create or replace function _set_order_status(p_order uuid, p_status order_status, p_tracking text, p_actor uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o orders%rowtype; it record; v product_variants%rowtype;
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.status = 'cancelled' and p_status <> 'cancelled' then raise exception 'ORDER_CANCELLED'; end if;

  if p_status = 'cancelled' then
    for it in select oi.variant_id, oi.quantity, v2.product_id from order_items oi join product_variants v2 on v2.id = oi.variant_id
              where oi.order_id = p_order order by oi.variant_id loop
      if o.stock_state = 'reserved' then
        update product_variants set reserved = greatest(0, reserved - it.quantity) where id = it.variant_id;
        insert into inventory_movements (variant_id, type, quantity, order_id, note, created_by)
        values (it.variant_id, 'release', it.quantity, p_order, 'Cancelación ' || o.order_number, p_actor);
      elsif o.stock_state = 'deducted' then
        update product_variants set stock = stock + it.quantity where id = it.variant_id;
        update products set sales_count = greatest(0, sales_count - it.quantity) where id = it.product_id;
        insert into inventory_movements (variant_id, type, quantity, order_id, note, created_by)
        values (it.variant_id, 'adjustment', it.quantity, p_order, 'Devolución por cancelación ' || o.order_number, p_actor);
      end if;
    end loop;
    update orders set status = 'cancelled', stock_state = 'none', tracking_number = coalesce(nullif(p_tracking,''), tracking_number) where id = p_order;
    return;
  end if;

  if p_status in ('confirmed','preparing','shipped','delivered') and o.stock_state <> 'deducted' then
    for it in select oi.variant_id, oi.quantity, v2.product_id from order_items oi join product_variants v2 on v2.id = oi.variant_id
              where oi.order_id = p_order order by oi.variant_id loop
      select * into v from product_variants where id = it.variant_id for update;
      if o.stock_state = 'none' then
        if (v.stock - v.reserved) < it.quantity then raise exception 'OUT_OF_STOCK'; end if;
        update product_variants set stock = stock - it.quantity where id = it.variant_id;
      else
        update product_variants set stock = stock - it.quantity, reserved = reserved - it.quantity where id = it.variant_id;
      end if;
      update products set sales_count = sales_count + it.quantity where id = it.product_id;
      insert into inventory_movements (variant_id, type, quantity, order_id, note, created_by)
      values (it.variant_id, 'sale_out', -it.quantity, p_order, 'Venta ' || o.order_number, p_actor);
    end loop;
    update orders set stock_state = 'deducted' where id = p_order;
  end if;

  update orders set status = p_status, tracking_number = coalesce(nullif(p_tracking,''), tracking_number) where id = p_order;
end $$;
revoke all on function _set_order_status(uuid, order_status, text, uuid) from public, anon, authenticated;
grant execute on function _set_order_status(uuid, order_status, text, uuid) to service_role;

-- ---------------------------------------------------------------------
-- Funciones para el panel (verifican is_admin() con la sesión)
-- ---------------------------------------------------------------------
create or replace function admin_set_order_status(p_order uuid, p_status order_status, p_tracking text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'FORBIDDEN'; end if;
  perform _set_order_status(p_order, p_status, p_tracking, auth.uid());
end $$;

create or replace function admin_mark_payment(p_order uuid, p_status payment_status, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o orders%rowtype; v_pid uuid;
begin
  if not is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  update orders set payment_status = p_status where id = p_order;
  select id into v_pid from payments where order_id = p_order and status = 'pending_review' order by created_at desc limit 1;
  if v_pid is not null then
    update payments set status = p_status, verified_at = now(),
           raw_payload = coalesce(raw_payload,'{}'::jsonb) || jsonb_build_object('reviewed_by', auth.uid(), 'note', p_note) where id = v_pid;
  else
    insert into payments (order_id, provider, status, amount, verified_at, raw_payload)
    values (p_order, coalesce(o.payment_method,'bank_transfer'), p_status, o.total, now(), jsonb_build_object('manual', true, 'by', auth.uid(), 'note', p_note));
  end if;
  if p_status = 'paid' and o.status = 'pending' then perform _set_order_status(p_order, 'confirmed', null, auth.uid()); end if;
end $$;

create or replace function adjust_stock(p_variant uuid, p_delta int, p_type movement_type, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_type not in ('purchase_in','adjustment') or p_delta = 0 then raise exception 'BAD_MOVEMENT'; end if;
  update product_variants set stock = stock + p_delta where id = p_variant;   -- los CHECK impiden stock negativo o menor a lo reservado
  if not found then raise exception 'VARIANT_NOT_FOUND'; end if;
  insert into inventory_movements (variant_id, type, quantity, note, created_by) values (p_variant, p_type, p_delta, p_note, auth.uid());
end $$;

revoke all on function admin_set_order_status(uuid, order_status, text) from public, anon;
revoke all on function admin_mark_payment(uuid, payment_status, text) from public, anon;
revoke all on function adjust_stock(uuid, int, movement_type, text) from public, anon;
grant execute on function admin_set_order_status(uuid, order_status, text) to authenticated;
grant execute on function admin_mark_payment(uuid, payment_status, text) to authenticated;
grant execute on function adjust_stock(uuid, int, movement_type, text) to authenticated;

-- ---------------------------------------------------------------------
-- Pagos verificados (webhook, solo service_role) y limpieza de reservas
-- ---------------------------------------------------------------------
create or replace function apply_payment_result(p_order uuid, p_provider payment_method, p_payment_id text, p_status payment_status, p_amount numeric, p_payload jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare o orders%rowtype; v_status payment_status := p_status; v_result text := 'ok';
begin
  select * into o from orders where id = p_order for update;
  if not found then return 'order_not_found'; end if;
  if p_status = 'paid' and p_amount is distinct from o.total then v_status := 'pending_review'; v_result := 'amount_mismatch'; end if;

  insert into payments (order_id, provider, provider_payment_id, status, amount, raw_payload, verified_at)
  values (p_order, p_provider, p_payment_id, v_status, coalesce(p_amount, o.total), p_payload, now())
  on conflict (provider, provider_payment_id)
  do update set status = excluded.status, amount = excluded.amount, raw_payload = excluded.raw_payload, verified_at = now();

  if v_status = 'paid' then
    update orders set payment_status = 'paid' where id = p_order;
    if o.status = 'pending' then perform _set_order_status(p_order, 'confirmed', null, null); end if;
    if o.status = 'cancelled' then v_result := 'paid_on_cancelled'; end if;   -- requiere atención manual (reembolso o reactivar)
  elsif v_status = 'pending_review' then
    update orders set payment_status = 'pending_review' where id = p_order and payment_status <> 'paid';
  elsif v_status = 'failed' then
    update orders set payment_status = 'failed' where id = p_order and payment_status not in ('paid','refunded');
  elsif v_status = 'refunded' then
    update orders set payment_status = 'refunded' where id = p_order;
  end if;
  return v_result;
end $$;
revoke all on function apply_payment_result(uuid, payment_method, text, payment_status, numeric, jsonb) from public, anon, authenticated;
grant execute on function apply_payment_result(uuid, payment_method, text, payment_status, numeric, jsonb) to service_role;

create or replace function expire_unpaid_orders(p_hours_transfer int default 72, p_hours_mp int default 24)
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from orders
           where channel = 'web' and status = 'pending' and payment_status in ('unpaid','failed')
             and ((payment_method = 'bank_transfer' and created_at < now() - make_interval(hours => p_hours_transfer))
               or (payment_method = 'mercadopago'  and created_at < now() - make_interval(hours => p_hours_mp)))
  loop perform _set_order_status(r.id, 'cancelled', null, null); n := n + 1; end loop;
  return n;
end $$;
revoke all on function expire_unpaid_orders(int, int) from public, anon, authenticated;
grant execute on function expire_unpaid_orders(int, int) to service_role;
