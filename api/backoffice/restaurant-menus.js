import {assertOwnerBackofficeRequest} from '../../server/backoffice-access.mjs';
import {readJsonBody} from '../../server/mercadopago-checkout.mjs';
import {listRestaurantMenus,saveRestaurantMenu} from '../../server/restaurant-menus.mjs';
import {saleAuthorityEnabled} from '../../server/mealprep-sale-capacity.mjs';

export default async function handler(req,res) {
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  if (!['GET','POST','PUT'].includes(req.method)) {
    res.setHeader('Allow','GET, POST, PUT');
    res.statusCode=405;
    return res.end(JSON.stringify({error:'Método no permitido.'}));
  }
  try {
    const {supabase}=await assertOwnerBackofficeRequest(req);
    const input=req.method==='GET'?null:await readJsonBody(req);
    if (input?.online===true && !await saleAuthorityEnabled(supabase)) {
      res.statusCode=409;
      return res.end(JSON.stringify({error:'La compra online no está disponible en este momento.'}));
    }
    const data=req.method==='GET' ? await listRestaurantMenus(supabase,{admin:true})
      : await saveRestaurantMenu(supabase,input,{editing:req.method==='PUT'});
    res.statusCode=req.method==='POST'?201:200;
    res.end(JSON.stringify({data}));
  } catch(error) {
    res.statusCode=error.statusCode||503;
    res.end(JSON.stringify({error:error.statusCode?error.message:'No pudimos administrar los menús.'}));
  }
}
