begin;
set local lock_timeout='5s';

alter table public.menu_items
  add column online_order_enabled boolean not null default false,
  add column restaurant_menu_revision integer not null default 1 check (restaurant_menu_revision > 0),
  drop constraint menu_items_product_type_allowed,
  drop constraint menu_items_product_type_frequency_consistency;

alter table public.menu_items
  add constraint menu_items_product_type_allowed
    check (product_type in ('plan','family','mealprep','menu')),
  add constraint menu_items_product_type_frequency_consistency
    check ((product_type in ('family','mealprep','menu') and plan_frequency is null)
      or (product_type='plan' and plan_frequency in ('weekly','monthly'))),
  add constraint restaurant_menu_online_requires_visibility
    check (not online_order_enabled or (product_type='menu' and is_active)),
  add constraint restaurant_menu_visibility_requires_details
    check (product_type <> 'menu' or not is_active or
      (btrim(name) <> '' and btrim(description) <> '' and price_clp > 0 and currency='CLP'
        and nullif(btrim(photo_url),'') is not null));

-- Preserve the existing transaction and Rewards logic; menus do not earn Rewards.
-- Incompatible installed checkout definitions abort the entire migration.
do $migration$
declare
  definition text;
  price_guard text := $old$m.product_type not in ('mealprep','family') or m.price_clp<=0$old$;
  mix_guard text := $old$kind not in ('mealprep','family') or kind is null$old$;
  legacy_guard text := $old$kind is distinct from 'family' and exists$old$;
begin
  definition := pg_get_functiondef('public.prepare_mealprep_sale_checkout(uuid,text,jsonb,jsonb)'::regprocedure);
  if cardinality(string_to_array(definition,price_guard)) <> 2 then
    raise exception 'Revisar la versión instalada del checkout Fullness antes de migrar';
  end if;
  execute replace(definition,price_guard,
    $new$m.product_type not in ('mealprep','family','menu') or (m.product_type='menu' and not m.online_order_enabled) or m.price_clp<=0$new$);

  definition := pg_get_functiondef('public.capture_custom_plan()'::regprocedure);
  if cardinality(string_to_array(definition,mix_guard)) <> 2
     or cardinality(string_to_array(definition,legacy_guard)) <> 2 then
    raise exception 'Revisar la versión instalada de la validación de pedidos antes de migrar';
  end if;
  execute replace(replace(definition,mix_guard,
    $new$kind not in ('mealprep','family','menu') or kind is null$new$),legacy_guard,
    $new$kind is distinct from 'family' and kind is distinct from 'menu' and exists$new$);
end $migration$;

-- Recheck under row lock for every menu order line, including legacy paths.
create function public.guard_restaurant_menu_order_item() returns trigger
language plpgsql security invoker set search_path='' as $$
declare menu public.menu_items;
begin
  select * into menu from public.menu_items
    where id=new.product_id and product_type='menu' for share;
  if menu.id is not null and (
    not menu.is_active or not menu.online_order_enabled
    or new.product_snapshot->>'productType' is distinct from 'menu'
    or new.unit_price_clp is distinct from menu.price_clp
    or new.total_clp is distinct from menu.price_clp * new.quantity
    or new.quantity is null or new.quantity not between 1 and 20
  ) then
    raise exception 'El precio o la disponibilidad de un menú cambió' using errcode='40001';
  end if;
  return new;
end $$;
revoke all on function public.guard_restaurant_menu_order_item() from public,anon,authenticated;
create trigger guard_restaurant_menu_order_item
  before insert on public.order_items
  for each row execute function public.guard_restaurant_menu_order_item();

comment on column public.menu_items.online_order_enabled is
  'El menú del local visible admite compra online; no se aplica a los demás productos.';
notify pgrst,'reload schema';
commit;
