import {randomUUID} from 'node:crypto';
import {statusError} from './backoffice-access.mjs';
import {RESTAURANT_MENU_MAX_PRICE,RESTAURANT_MENU_PHOTO_LIMIT,MENU_DESCRIPTION_LIMIT,MENU_BLOCK_LIMIT,MENU_BLOCK_FONTS,MENU_BLOCK_SIZES,MENU_BLOCK_TYPES,canOrderRestaurantMenu,validRestaurantMenuPhoto} from '../src/lib/restaurant-menus.js';

const columns = 'id,slug,name,description,photo_url,secondary_photo_url,price_clp,is_active,online_order_enabled,restaurant_menu_revision,restaurant_menu_photos,restaurant_menu_description_blocks';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function toClient(row, admin) {
  return {id:row.id,slug:row.slug,name:row.name,description:row.description,price:Number(row.price_clp),
    photo:row.photo_url||'',hoverPhoto:row.secondary_photo_url||'',productType:'menu',
    photos:row.restaurant_menu_photos,descriptionBlocks:row.restaurant_menu_description_blocks,
    isActive:row.is_active,online:canOrderRestaurantMenu({...row,product_type:'menu'}),
    ...(admin?{revision:row.restaurant_menu_revision}:{})};
}

export async function listRestaurantMenus(supabase, {admin=false}={}) {
  let query = supabase.from('menu_items').select(columns).eq('product_type','menu');
  if (!admin) query = query.eq('is_active',true);
  const {data,error} = await query.order('created_at').order('id');
  if (error) throw statusError(503,'No pudimos cargar los menús. Intenta nuevamente.',error);
  return data.map(row=>toClient(row,admin));
}

export function normalizeRestaurantMenu(input) {
  const name = typeof input?.name==='string' ? input.name.trim() : '';
  let description = typeof input?.description==='string' ? input.description.trim() : '';
  const price = input?.price;
  let photo = input?.photo || '';
  let hoverPhoto = input?.hoverPhoto || '';
  const {photos,descriptionBlocks}=input||{};
  let blocks;
  if (photos!==undefined) {
    if(!Array.isArray(photos)||photos.length>RESTAURANT_MENU_PHOTO_LIMIT||new Set(photos).size!==photos.length||!photos.every(validRestaurantMenuPhoto)){
      throw statusError(422,'Agrega hasta 10 fotos distintas desde la ficha del menú.');
    }
    [photo='',hoverPhoto='']=photos;
  }
  if (descriptionBlocks!==undefined) {
    if(!Array.isArray(descriptionBlocks)||descriptionBlocks.length>MENU_BLOCK_LIMIT)throw statusError(422,'Revisa los bloques de la descripción.');
    blocks=descriptionBlocks.map(block=>{
      if(typeof block?.text!=='string'||!Object.hasOwn(MENU_BLOCK_FONTS,block.font)||!Object.hasOwn(MENU_BLOCK_SIZES,block.size)
        ||!Object.hasOwn(MENU_BLOCK_TYPES,block.type)||typeof block.bold!=='boolean'||typeof block.italic!=='boolean'){
        throw statusError(422,'Revisa el formato de la descripción.');
      }
      return {text:block.text,type:block.type,font:block.font,size:block.size,bold:block.bold,italic:block.italic};
    });
    description=blocks.map(block=>block.text).join('\n\n').trim();
    if(blocks.reduce((count,block)=>count+block.text.length,0)>MENU_DESCRIPTION_LIMIT)throw statusError(422,'La descripción admite hasta 2.400 caracteres.');
  }
  if (!name || name.length>120 || description.length>MENU_DESCRIPTION_LIMIT) throw statusError(422,'Indica un nombre (hasta 120 caracteres) y revisa la descripción.');
  if (!Number.isSafeInteger(price) || price<0 || price>RESTAURANT_MENU_MAX_PRICE) throw statusError(422,'Ingresa un precio válido en pesos chilenos, sin decimales.');
  if ((photo && !validRestaurantMenuPhoto(photo)) || (hoverPhoto && !validRestaurantMenuPhoto(hoverPhoto))) throw statusError(422,'Sube las fotos desde la ficha del menú.');
  if (typeof input?.isActive!=='boolean' || typeof input?.online!=='boolean' || (input.online&&!input.isActive)) throw statusError(422,'Para vender un menú online primero debe estar visible.');
  if (input.isActive && (!description || !photo || price===0)) throw statusError(422,'Para mostrar el menú agrega portada, precio y lo que incluye.');
  return {name,description,price_clp:price,currency:'CLP',photo_url:photo||null,secondary_photo_url:hoverPhoto||null,
    is_active:input.isActive,online_order_enabled:input.online,
    ...(photos!==undefined?{restaurant_menu_photos:photos}:{}),
    ...(blocks!==undefined?{restaurant_menu_description_blocks:blocks}:{})};
}

export async function saveRestaurantMenu(supabase, input, {editing=false}={}) {
  const values = normalizeRestaurantMenu(input);
  if (editing && (!uuid.test(input.id||'') || !Number.isSafeInteger(input.revision) || input.revision<1)) throw statusError(422,'No encontramos esa versión del menú.');
  const id = editing?input.id:randomUUID();
  const table = supabase.from('menu_items');
  const query = editing
    ? table.update({...values,restaurant_menu_revision:input.revision+1}).eq('id',id).eq('product_type','menu').eq('restaurant_menu_revision',input.revision)
    : table.insert({...values,id,slug:`menu-${id}`,product_type:'menu',plan_frequency:null});
  const {data,error} = await query.select(columns).maybeSingle();
  if (error) throw statusError(503,'No pudimos guardar el menú. Intenta nuevamente.',error);
  if (!data) throw statusError(409,'Alguien guardó una versión más reciente. Recarga el listado antes de editarla.');
  return toClient(data,true);
}
