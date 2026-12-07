begin;
set local lock_timeout = '5s';

-- NULL keeps existing cover/hover and plain-text descriptions intact.
alter table public.menu_items
  add column restaurant_menu_photos text[],
  add column restaurant_menu_description_blocks jsonb,
  add constraint restaurant_menu_photo_limit check (
    restaurant_menu_photos is null or (
      product_type = 'menu' and cardinality(restaurant_menu_photos) <= 10
      and array_position(restaurant_menu_photos, null) is null
    )
  ),
  add constraint restaurant_menu_description_blocks_shape check (
    restaurant_menu_description_blocks is null or case
      when product_type = 'menu' and jsonb_typeof(restaurant_menu_description_blocks) = 'array'
      then jsonb_array_length(restaurant_menu_description_blocks) <= 16
      else false
    end
  );

notify pgrst, 'reload schema';
commit;
