export const RESTAURANT_MENU_FOLDER = 'images/restaurant-menus';
export const RESTAURANT_MENU_MAX_PRICE = 9_999_999;

export function validRestaurantMenuPhoto(value) {
  if (typeof value !== 'string' || !value.startsWith('/api/media?key=')) return false;
  try {
    const key = decodeURIComponent(value.slice('/api/media?key='.length));
    return /^images\/restaurant-menus\/\d{4}-\d{2}\/[a-z0-9-]+\.(?:avif|jpg|jpeg|webp|png)$/.test(key);
  } catch { return false; }
}

export function canOrderRestaurantMenu(row) {
  return row?.product_type === 'menu' && row.is_active === true && row.online_order_enabled === true
    && Number.isSafeInteger(Number(row.price_clp)) && Number(row.price_clp) > 0;
}
