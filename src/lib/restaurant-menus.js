export const RESTAURANT_MENU_FOLDER = 'images/restaurant-menus';
export const RESTAURANT_MENU_MAX_PRICE = 9_999_999;
export const RESTAURANT_MENU_MAX_QUANTITY = 20;
export const RESTAURANT_MENU_PHOTO_LIMIT = 10;
export const MENU_DESCRIPTION_LIMIT = 2400;
export const MENU_BLOCK_LIMIT = 16;
export const MENU_BLOCK_FONTS = {brand:'Fullness',editorial:'Editorial',classic:'Clásica'};
export const MENU_BLOCK_SIZES = {small:'Pequeño',normal:'Normal',large:'Grande'};
export const MENU_BLOCK_TYPES = {paragraph:'Párrafo',heading:'Título',list:'Lista'};

export const menuBlock = (text='') => ({text,type:'paragraph',font:'brand',size:'normal',bold:false,italic:false});
export const menuPhotos = menu => Array.isArray(menu?.photos)
  ? menu.photos : [...new Set([menu?.photo,menu?.hoverPhoto].filter(Boolean))];
export const menuBlocks = menu => Array.isArray(menu?.descriptionBlocks)
  ? menu.descriptionBlocks : [menuBlock(menu?.description || '')];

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
