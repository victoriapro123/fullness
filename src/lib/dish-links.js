import {publicAllergens} from './mix-commerce.js';
export const DISH_LINK_ORIGIN='https://www.fullnesslab.com';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function dishSlug(kind,id) {
  return typeof id==='string'&&uuid.test(id) ? (kind==='family'?'familiar-':'mealprep-biblioteca-')+id.toLowerCase() : '';
}
export function dishLink(kind,id) {
  const slug=dishSlug(kind,id);
  return slug ? `${DISH_LINK_ORIGIN}/producto/${slug}` : '';
}
export function isDishSlug(slug) {
  return ['familiar-','mealprep-biblioteca-'].some(prefix=>slug.startsWith(prefix)&&uuid.test(slug.slice(prefix.length)));
}
export function indexDishProducts(products,letter) {
  const index=new Map();
  for(const product of products){
    index.set(product.slug||product.id,product);
    if(product.productType==='family'){
      const qrSlug=dishSlug('family',product.id);
      if(qrSlug)index.set(qrSlug,product);
    }
  }
  if(letter?.enabled)for(const item of letter.items||[]){
    const slug=dishSlug('mix',item.libraryMealId);
    if(!slug||item.availableForPlans!==true||item.commercialReady===false||!(item.priceClp>0))continue;
    const product={...item,id:item.menuItemId||item.libraryMealId,slug,
      productType:'mealprep',name:item.name||item.title,price:item.priceClp,image:item.photoUrl,
      allergens:publicAllergens(item.allergens),isActive:true};
    index.set(slug,product);
    if(item.slug&&!index.has(item.slug))index.set(item.slug,product);
  }
  return index;
}
export function dishExportRows(meals,families,mealAvailable,familyAvailable){
  return [['Plato','Tipo','Disponibilidad','Slug','Enlace para QR'],...
    [[meals,'mix','Arma tu Mix',mealAvailable],[families,'family','Familiar',familyAvailable]]
      .flatMap(([items,kind,label,available])=>items.flatMap(item=>{
        const slug=dishSlug(kind,item.id);
        if(!slug)throw Error('Hay un plato sin identificador permanente. Recarga el catálogo y vuelve a intentar.');
        return [[item.name,label,available(item)?'Disponible':'No disponible',slug,dishLink(kind,item.id)]];
      }))];
}
export function dishCsv(rows){
  const field=value=>{
    const s=String(value??'');
    const safe=/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s)?"'"+s:s;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+rows.map(row=>row.map(field).join(',')).join('\r\n')+'\r\n';
}
