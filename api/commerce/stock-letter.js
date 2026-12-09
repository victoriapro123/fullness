import {getSupabaseAdmin} from '../../server/backoffice-access.mjs';
import {readStockLetter} from '../../server/custom-plans.mjs';
import {listRestaurantMenus} from '../../server/restaurant-menus.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='GET'){res.setHeader('Allow','GET');res.statusCode=405;res.end(JSON.stringify({error:'Método no permitido.'}));return;}
 try{const supabase=getSupabaseAdmin();
  const [data,menus]=await Promise.all([
    readStockLetter({supabase}),
    listRestaurantMenus(supabase).catch(()=>[])
  ]);
  // Double gate: an additive SQL migration must not switch the live sales model.
  data.enabled=data.enabled&&(data.stockAuthority==='fullness_sale_capacity_v1'||process.env.FULLNESS_CUSTOM_PLANS_ENABLED==='true');
  data.restaurantMenus=menus.map(menu=>({...menu,online:menu.online&&data.stockAuthority==='fullness_sale_capacity_v1'}));
  res.statusCode=200;res.end(JSON.stringify({data}));
 }catch(error){res.statusCode=error.statusCode||503;res.end(JSON.stringify({error:error.message}));}
}
