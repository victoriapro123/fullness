import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import references from './approved-shop-reference.json';
import './approved-shop-host.css';
import shopDetailCss from './approved-shop-detail.css?inline';
import {MIX_CATEGORIES,mixCategory,mixPhotos,publicAllergens,MIX_DELIVERY_NOTICE} from '../lib/mix-commerce.js';
import {menuPhotos,RESTAURANT_MENU_MAX_QUANTITY} from '../lib/restaurant-menus.js';
import {RestaurantMenuDescription} from './restaurant-menus.jsx';
import restaurantMenuCss from './restaurant-menus-shop.css?inline';
import box from '../assets/ecommerce/fullness-hero-box-curated-cutout-v1.png';
import botanical from '../assets/coliflor-hero-planes.png';
import {buildAnalyticsItem,trackEvent} from '../lib/analytics.js';
const money=n=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
const assetHtml=s=>s.replaceAll('/src/assets/ecommerce/fullness-hero-box-curated-cutout-v1.png',box).replaceAll('/src/assets/coliflor-hero-planes.png',botanical);
const intrinsicSizingCss=':host{color-scheme:light}.close{color:var(--text)}.lines,.line-card,.line-copy{min-width:0}.line-card>img{min-width:0;max-width:100%}.gallery>p{font-size:11px;margin-top:12px;color:#756b62}.cart-image-placeholder{width:70px;height:70px;display:grid;place-items:center;background:#e4dfd6;color:var(--plum);font-size:8px;text-align:center}@media(max-width:860px){.lines{grid-template-columns:minmax(0,1fr)}.filter-trigger{font-size:13px;line-height:1.5}.cart-image-placeholder{width:50px;height:50px}}';
const bridgeCss=`:host{display:block;color:#292623;background:#f2ede6;font:400 16px/1.6 "Avenir Next",Avenir,"Helvetica Neue",Arial,sans-serif}.approved-page{margin:0;width:100%;max-width:none;box-shadow:none;background:var(--cream);color:var(--text);font:inherit}.header{position:sticky;top:0;z-index:30}.header-inner{margin:auto}.approved-page main{display:block}.approved-page [id]{scroll-margin-top:140px}.approved-page dialog{color:var(--text);background:#faf7f1}dialog::backdrop{background:#15151599}.product-info .nutrition-facts-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.nutrition-facts-grid>span{border:1px solid var(--line);padding:8px;min-width:0;overflow-wrap:anywhere}.nutrition-facts-grid small{display:block;font-size:12px}.nutrition-facts-grid strong{font-size:14px}.product-info .preparation{white-space:pre-line}.gallery img{width:100%;height:auto;aspect-ratio:4/3;object-fit:cover}.card-photo img{object-fit:cover}.cart-fields{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:24px}.cart-fields label{display:grid;gap:6px;font-size:13px}.cart-fields input,.cart-fields textarea{width:100%;min-height:44px;padding:10px;border:1px solid var(--line);background:#fffdf8;color:var(--text);border-radius:0}.cart-fields .wide{grid-column:1/-1}.checkout-error{padding:12px;border:1px solid var(--rose);margin-top:16px}.cart-pay:disabled{opacity:.55;cursor:wait}.gallery-buttons{display:flex;flex-wrap:wrap}.gallery-buttons button{min-height:44px}.sr-only{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)}.card-copy h3{text-transform:uppercase;overflow-wrap:break-word}.qty button:focus-visible,.filter:focus-visible,a:focus-visible,button:focus-visible{outline:2px solid var(--plum);outline-offset:3px}.empty{padding:24px;border:1px solid var(--line)}.toast{pointer-events:none}.selection-bar{z-index:25}.reward-progress button{background:none;border:0;text-decoration:underline;cursor:pointer;color:inherit}.photo-placeholder{display:grid;place-items:center;aspect-ratio:4/3;background:#e4dfd6;color:var(--plum);font-size:12px;letter-spacing:.15em}.allergens{overflow-wrap:anywhere}.close{flex-shrink:0}.approved-page a{cursor:pointer}@media(max-width:860px){.approved-page [id]{scroll-margin-top:80px}.approved-page dialog{width:100%;max-height:90dvh}.header-inner{height:64px}.product-info h3{overflow-wrap:break-word}.cart-fields{grid-template-columns:1fr}.cart-fields .wide{grid-column:auto}.mobile-dock{width:100%;left:0;transform:none}.catalog-tools{top:64px}.catalog-mode .card-link{position:static;width:auto;height:auto;clip-path:none;overflow:visible;text-align:left;font-size:11px;min-height:44px}.catalog-mode .card-photo{height:122px}.catalog-mode .card-copy{min-width:0}.product-detail{display:block}.gallery-buttons button{flex:1}.dialog-body{padding-bottom:28px}.card-copy h3{text-transform:none}.filters{display:none!important}.filter-trigger{display:flex;width:100%;align-items:center;justify-content:space-between;min-height:44px;background:#faf7f1;border:1px solid var(--line);padding:9px 14px;margin:0 0 14px;color:var(--text)}}@media(min-width:861px){.filter-trigger{display:none}}`;

export function ApprovedShop({data,families=[],cart,onQuantity,onCart,onMember,onHome,onCommunity,onAbout,cartOpen,onCloseCart,checkout}){
 const [host,setHost]=useState(null),[surface,setSurface]=useState(null),[mobile,setMobile]=useState(()=>matchMedia('(max-width:860px)').matches);
 const root=surface?.shadow;
 const callbacks=useRef({onCart,onMember,onCommunity,onAbout});callbacks.current={onCart,onMember,onCommunity,onAbout};
 const [filter,setFilter]=useState('Todos'),[detail,setDetail]=useState(null),[photo,setPhoto]=useState(0),[filtersOpen,setFiltersOpen]=useState(false),[menuOpen,setMenuOpen]=useState(false);
 const [activeDock,setActiveDock]=useState(()=>['#mix','#familiares'].includes(location.hash)?'mix':'inicio');
 const filterRef=useRef(null),menuRef=useRef(null),cartRef=useRef(null),lastFocus=useRef(null),swipeStart=useRef(null),productReturn=useRef(null),returnTarget=useRef(null);
 const items=(data?.items||[]).map(item=>({...item,name:item.title,kind:'mealprep',productType:'mealprep',price:item.priceClp,category:mixCategory(item)}));
 const products=[...items,...families.map(i=>({...i,kind:'family',category:'Familiar'}))];
 const selected=id=>cart.find(i=>i.id===id)?.qty||0;
 useEffect(()=>{const mq=matchMedia('(max-width:860px)'),sync=()=>setMobile(mq.matches);mq.addEventListener('change',sync);return()=>mq.removeEventListener('change',sync);},[]);
 useLayoutEffect(()=>{
  if(!host)return;
  const shadow=host.shadowRoot||host.attachShadow({mode:'open'}),ref=references[mobile?1:0];
  shadow.innerHTML=`<style>${ref.css}\n${bridgeCss}\n${intrinsicSizingCss}
${shopDetailCss}\n${restaurantMenuCss}</style><div class="approved-page"><div id="shop-header-slot">${assetHtml(ref.header)}</div><main id="inicio"><div id="approved-hero"></div><div id="approved-sections"><div id="approved-restaurant-menus"></div>${assetHtml(ref.sections)}</div><div id="approved-product-detail" hidden></div></main>${assetHtml(ref.footer)}<div id="approved-overlays"></div><div id="approved-selection"></div></div>`;
  const hero=shadow.getElementById('approved-hero');
  if(mobile)hero.innerHTML=assetHtml(ref.hero);else hero.attachShadow({mode:'open'}).innerHTML=`<style>${ref.heroCss}</style><div class="route-shop"><div class="shop-page-shell"><section class="meal-prep-shop shop-commerce-page">${assetHtml(ref.hero)}</section></div></div>`;
  const page=shadow.querySelector('.approved-page');
  shadow.querySelector('.reward-card:nth-child(2)>p').textContent='Acumula al menos seis meal preps individuales por semana durante cuatro semanas del mismo mes y recibe un 35% de descuento sobre los platos elegibles del pedido que completa tu cuarta semana.';
  shadow.querySelector('#condiciones li').textContent='Para el 35%, acumula al menos seis meal preps individuales en cada una de cuatro semanas diferentes del mismo mes. Puedes sumarlos en varios pedidos durante la semana.';
  const conditions=shadow.querySelector('#condiciones li:nth-child(3)');if(conditions)conditions.textContent='El 35% se aplica a los platos elegibles del pedido que completa las seis unidades de la cuarta semana. No modifica las compras anteriores.';
  const reveal=e=>{const a=e.composedPath().find(n=>n?.tagName==='A');if(!a)return;const href=a.getAttribute('href');
   if(a.hasAttribute('data-member')){e.preventDefault();setMenuOpen(false);callbacks.current.onMember();return;}
   if(href?.includes('/comunidad')){e.preventDefault();callbacks.current.onCommunity(e);return;}
   if(href?.includes('/quienes-somos')){e.preventDefault();callbacks.current.onAbout(e);return;}
   if(href?.startsWith('#')){const target=shadow.getElementById(href.slice(1));if(target){
    e.preventDefault();
    if(href==='#inicio')setActiveDock('inicio');
    if(['#mix','#familiares'].includes(href))setActiveDock('mix');
    if(a.hasAttribute('data-conditions'))target.open=true;
    if(!shadow.getElementById('approved-product-detail').hidden){returnTarget.current=href.slice(1);setDetail(null);}
    else target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
    setMenuOpen(false);
   }}
  };
  const click=e=>{const b=e.composedPath().find(n=>n?.tagName==='BUTTON');if(b?.hasAttribute('data-cart'))callbacks.current.onCart();if(b?.classList.contains('menu-toggle')){lastFocus.current=b;setMenuOpen(true);}if(b?.id==='category-trigger'){lastFocus.current=b;setFiltersOpen(true);}};
  shadow.addEventListener('click',reveal);shadow.addEventListener('click',click);setSurface({shadow,mobile});
  return()=>{shadow.removeEventListener('click',reveal);shadow.removeEventListener('click',click);};
 },[host,mobile]);
 useEffect(()=>{if(!root)return;root.querySelector('#badge').textContent=cart.reduce((n,i)=>n+i.qty,0);const covers=[root.querySelector('#individual-cover'),root.querySelector('#family-cover')];for(const [i,img]of covers.entries()){const product=i?(products.find(p=>p.kind==='family'&&/estofado/i.test(p.name))||products.find(p=>p.kind==='family')):items[0];if(img&&product)img.src=mixPhotos(product)[0]||'';}},[surface,cart,data,families]);
 function modal(ref,open){if(!ref.current)return;if(open&&!ref.current.open)ref.current.showModal();else if(!open&&ref.current.open)ref.current.close();}
useEffect(()=>modal(filterRef,filtersOpen),[filtersOpen,surface]);useEffect(()=>modal(menuRef,menuOpen),[menuOpen,surface]);useEffect(()=>modal(cartRef,cartOpen),[cartOpen,surface]);
 useEffect(()=>{const label=root?.querySelector('#category-trigger strong');if(label)label.textContent=`${filter} ▾`;},[filter,surface]);
 const specials=(data?.restaurantMenus||[]).filter(menu=>menu.isActive===true);
 const hasSpecials=specials.length>0;
 useEffect(()=>{if(!root)return;const hash=location.hash.slice(1);if(['mix','familiares','como-funciona'].includes(hash)||(hash==='menus-especiales'&&hasSpecials))root.getElementById(hash)?.scrollIntoView();},[root,hasSpecials]);
 useLayoutEffect(()=>{
  if(!root)return;
  const section=root.getElementById('approved-product-detail');
  root.getElementById('approved-hero').hidden=Boolean(detail);
  root.getElementById('approved-sections').hidden=Boolean(detail);
  section.hidden=!detail;
  if(detail){
    section.scrollIntoView({behavior:'instant',block:'start'});
    section.querySelector('h1')?.focus({preventScroll:true});
  }else if(productReturn.current){
    const {trigger,y}=productReturn.current;
    productReturn.current=null;
    if(returnTarget.current){
      root.getElementById(returnTarget.current)?.scrollIntoView({behavior:'instant',block:'start'});
      returnTarget.current=null;
    }else{
      window.scrollTo({top:y,left:0,behavior:'instant'});
      if(trigger?.isConnected)trigger.focus({preventScroll:true});
      else root.querySelector('.card-link')?.focus({preventScroll:true});
    }
  }
 },[surface,detail]);
 function showProduct(item,trigger){
  if(detail?.id!==item.id){const analyticsItem=buildAnalyticsItem(item);trackEvent('view_item',{currency:'CLP',value:analyticsItem.price,items:[analyticsItem]});}
  productReturn.current={trigger,y:window.scrollY};setPhoto(0);setDetail(item);
 }
 function closeDetail(){setDetail(null);}
 function quantity(item){const qty=selected(item.id),max=item.kind==='menu'?RESTAURANT_MENU_MAX_QUANTITY:1000;return <div className="qty"><button type="button" disabled={!qty||checkout.submitting} aria-label={`Quitar ${item.name}`} onClick={()=>onQuantity(item,Math.max(0,qty-1))}>−</button><output aria-label={`Cantidad de ${item.name}`}>{qty}</output><button type="button" disabled={checkout.submitting||qty>=max} aria-label={`Agregar ${item.name}`} onClick={()=>onQuantity(item,qty+1)}>+</button></div>;}
 function card(item){const photos=mixPhotos(item);return <article className="card" key={item.id}><button type="button" className="card-photo" onClick={event=>showProduct(item,event.currentTarget)} aria-label={`Ver fotos de ${item.name}`}>{photos[0]?<img src={photos[0]} alt={`${item.name}, plato montado`} width="640" height="480" loading="lazy"/>:<span className="photo-placeholder">FULLNESS LAB</span>}{photos[1]&&<img className="second" src={photos[1]} alt="" aria-hidden="true" width="640" height="480" loading="lazy"/>}<span className="photo-caption">VER LAS DOS FOTOS ↗</span></button><div className="card-copy"><span className="category">{item.kind==='family'?(item.servingLabel||'Para compartir'):`${item.category} · Individual`}</span><h3>{item.name}</h3><p className="price">{money(item.price)}</p><button type="button" className="card-link" onClick={event=>showProduct(item,event.currentTarget)}>Ver el plato</button>{quantity(item)}</div></article>;}
 const closeButton=(label,fn)=><button className="close" type="button" onClick={fn} aria-label={label}>×</button>;
 const nav=<nav className="menu-links" aria-label="Menú móvil"><a href="#mix">ARMA TU MIX</a><a href="/comunidad">COMUNIDAD</a><a href="/quienes-somos">NOSOTROS</a><a href="#contacto">CONTACTO</a><a href="#" data-member>ACCESO MIEMBROS</a></nav>;
 const photos=detail?mixPhotos(detail):[];
 return <><div ref={setHost} data-testid="approved-shop"/>{root&&<>
  {hasSpecials&&createPortal(<section className="shop-special-menus" id="menus-especiales" aria-labelledby="shop-special-menus-heading">
    <p className="eyebrow">Para celebrar</p>
    <h2 id="shop-special-menus-heading">Menús especiales</h2>
    {specials.map(menu=>{
      const [cover,...otherPhotos]=menuPhotos(menu);
      const product={...menu,kind:'menu',image:cover};
      const qty=selected(menu.id);
      return <article className="shop-special-menu" key={menu.id}>
        {cover&&<img className="shop-special-cover" src={cover} alt={`Afiche de ${menu.name}`} />}
        <div className="shop-special-info">
          <h3>{menu.name}</h3>
          <strong className="shop-special-price">{money(menu.price)}</strong>
          {menu.online===true ? <button className="button shop-special-buy" type="button" disabled={checkout.submitting||qty>=RESTAURANT_MENU_MAX_QUANTITY}
            onClick={()=>{onQuantity(product,qty+1);onCart();}}>Agregar al carrito<span className="sr-only">: {menu.name}</span></button>
            : <p className="shop-special-status">Disponible para consulta · Sin compra online</p>}
          <h4>Qué incluye</h4>
          <div className="shop-special-description"><RestaurantMenuDescription menu={menu}/></div>
          {otherPhotos.length>0&&<details className="shop-special-gallery">
            <summary>Ver más fotos ({otherPhotos.length})</summary>
            <div>{otherPhotos.map((url,i)=><img key={url} src={url} alt={`${menu.name}, foto ${i+2}`} loading="lazy"/>)}</div>
          </details>}
        </div>
      </article>;
    })}
  </section>,root.getElementById('approved-restaurant-menus'))}
  {createPortal(<>{MIX_CATEGORIES.map(c=><button type="button" className="filter" key={c} aria-pressed={filter===c} onClick={()=>setFilter(c)}>{c.toUpperCase()}</button>)}</>,root.querySelector('.filters'))}
  {createPortal(<>{items.filter(i=>filter==='Todos'||i.category===filter).map(card)}{(!items.length||data.error)&&<p className="empty" role="status">{data.loading?'Cargando nuestras preparaciones…':data.error||'Pronto tendremos nuevas preparaciones disponibles.'}</p>}{items.length>0&&filter!=='Todos'&&!items.some(i=>i.category===filter)&&<p className="empty" role="status">Por ahora no tenemos platos disponibles en esta categoría.</p>}</>,root.getElementById('products'))}
  {createPortal(<>{products.filter(i=>i.kind==='family').map(card)}{!families.length&&<p className="empty">Pronto tendremos nuevas preparaciones para compartir.</p>}</>,root.getElementById('families'))}
  {detail&&createPortal(<article className="shop-dish-detail" aria-labelledby="mix-product-title">
    <button className="shop-dish-back" type="button" onClick={closeDetail}><span aria-hidden="true">←</span> Volver al catálogo</button>
    <header className="shop-dish-title">
      <p className="eyebrow">{detail.kind==='family'?'PARA COMPARTIR':'ARMA TU MIX · MEALPREP INDIVIDUAL'}</p>
      <h1 id="mix-product-title" tabIndex={-1}>{detail.name}</h1>
    </header>
    <div className="shop-dish-columns">
      <div className="gallery">
        {photos.length>0?<img src={photos[photo]||photos[0]} alt={detail.name} width="640" height="480"
          onPointerDown={e=>{swipeStart.current=e.clientX;}} onPointerCancel={()=>{swipeStart.current=null;}}
          onPointerUp={e=>{if(photos.length>1&&swipeStart.current!==null&&Math.abs(e.clientX-swipeStart.current)>35)setPhoto(p=>1-p);swipeStart.current=null;}}/>
          :<span className="photo-placeholder">FULLNESS LAB</span>}
        {photos.length>1&&<div className="gallery-buttons" role="group" aria-label="Fotos del plato">
          <button type="button" aria-pressed={photo===0} onClick={()=>setPhoto(0)}>Plato montado</button>
          <button type="button" aria-pressed={photo===1} onClick={()=>setPhoto(1)}>Envasado al vacío</button>
        </div>}
      </div>
      <div className="product-info">
        {detail.description&&<p>{detail.description}</p>}
        <p className="price">{money(detail.price)}</p>
        <button className="button shop-dish-add" type="button" onClick={()=>onQuantity(detail,selected(detail.id)+1)} disabled={checkout.submitting||selected(detail.id)>=1000}>Agregar a mi selección</button>
        <p className="shop-dish-selection" role="status">{selected(detail.id)>0?`${selected(detail.id)} en tu selección`:''}</p>
        <section className="shop-dish-section">
          <h2>Ingredientes y alérgenos</h2>
          {detail.ingredients?.length>0&&<p><b>Ingredientes: </b>{detail.ingredients.join(', ')}.</p>}
          <p>{publicAllergens(detail.allergens).length?`Alérgenos: ${publicAllergens(detail.allergens).join(', ')}.`:'Consulta al equipo si tienes alguna restricción alimentaria.'} Posible contaminación cruzada con gluten.</p>
        </section>
        <section className="shop-dish-section">
          <h2>Información nutricional</h2>
          {detail.nutritionDescription&&<p>{detail.nutritionDescription}</p>}
          {checkout.renderNutrition?.(detail)}
        </section>
        {detail.rethermalizationInstructions&&<section className="shop-dish-section">
          <h2>Cómo prepararlo</h2><p className="preparation">{detail.rethermalizationInstructions}</p>
        </section>}
      </div>
    </div>
  </article>,root.getElementById('approved-product-detail'))}
  {createPortal(<>
   <dialog ref={menuRef} onClose={()=>{setMenuOpen(false);lastFocus.current?.focus?.();}}><div className="dialog-header"><h2>FULLNESS LAB</h2>{closeButton('Cerrar menú',()=>setMenuOpen(false))}</div>{nav}</dialog>
   <dialog ref={filterRef} id="mobile-filters" aria-labelledby="mix-filter-title" onClose={()=>{setFiltersOpen(false);lastFocus.current?.focus?.();}}><div className="dialog-header"><h2 id="mix-filter-title">FILTRAR POR CATEGORÍA</h2>{closeButton('Cerrar filtros',()=>setFiltersOpen(false))}</div><div className="dialog-body">{MIX_CATEGORIES.map(c=><button type="button" data-choose key={c} aria-pressed={filter===c} onClick={()=>{setFilter(c);setFiltersOpen(false);}}>{c}<span>{filter===c?'✓':''}</span></button>)}</div></dialog>
   <dialog ref={cartRef} id="cart" aria-labelledby="mix-cart-title" onCancel={e=>{if(checkout.submitting)e.preventDefault();}} onClose={onCloseCart}><div className="dialog-header"><h2 id="mix-cart-title">TU SELECCIÓN</h2>{closeButton('Cerrar carrito',()=>{if(!checkout.submitting)onCloseCart();})}</div><div className="dialog-body"><ShopCheckout cart={cart} quantity={quantity} onQuantity={onQuantity} onMember={onMember} checkout={checkout}/></div></dialog>
  </>,root.getElementById('approved-overlays'))}
  {createPortal(mobile?<nav className="mobile-dock" aria-label="Navegación de la tienda"><a href="#inicio" aria-current={activeDock==='inicio'?'page':undefined}><DockIcon type="home"/><span>Tienda</span></a><a href="#mix" aria-current={activeDock==='mix'?'page':undefined}><DockIcon type="menu"/><span>Carta</span></a><button type="button" onClick={onCart}><DockIcon type="cart"/><span>Mi selección <b className="count-pill">{cart.reduce((n,i)=>n+i.qty,0)||''}</b></span></button></nav>:cart.length>0?<aside className="selection-bar"><div><p>{cart.reduce((n,i)=>n+i.qty,0)} preparaciones · {money(checkout.total)}</p><small>Retiro sin costo · Despacho por separado</small></div><button className="button" type="button" onClick={onCart}>VER MI SELECCIÓN ↗</button></aside>:null,root.getElementById('approved-selection'))}
 </>}</>;
}

function DockIcon({type}){
 const paths={home:'M3 10l9-7 9 7v11h-6v-7H9v7H3z',menu:'M3 16h18M5 15a7 7 0 0 1 14 0M12 6V4M4 20h16',cart:'M4 7h16l-1 14H5L4 7Zm4 0V5a4 4 0 0 1 8 0v2'};
 return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[type]}/></svg>;
}

function ShopCheckout({cart,quantity,onQuantity,onMember,checkout}){
 const {form,onChange,onSubmit,submitting,message,total,subtotal,discount,units,rewards,quoteBusy,quoteError}=checkout;
 if(!cart.length)return <div className="empty"><p>Tu selección comienza con un plato.</p></div>;
 return <form onSubmit={onSubmit}><p className="cart-note">{cart.some(p=>p.kind==='menu')?'Revisa tu selección y cómo prefieres recibirla.':'Combina meal preps y familiares. Tú eliges las cantidades.'}</p><fieldset disabled={submitting} style={{border:0,padding:0,margin:0}}>{cart.map(p=><article className="cart-row" key={p.id}>{mixPhotos(p)[0]?<img src={mixPhotos(p)[0]} alt={p.name}/>:<span className="cart-image-placeholder" aria-label={p.name}>FULLNESS LAB</span>}<div><h3>{p.name}</h3><small>{p.kind==='menu'?'Menú especial':p.kind==='mealprep'?'Individual':'Familiar'} · {money(p.price)} por unidad</small>{quantity(p)}</div><div><span className="price">{money(p.price*p.qty)}</span><button className="cart-remove" type="button" onClick={()=>onQuantity(p,0)}>Eliminar</button></div></article>)}
 <div className="totals" aria-live="polite"><p><span>Subtotal productos</span><span>{money(subtotal)}</span></p><p className="discount"><span>Descuento Fullness Rewards{discount?` · ${rewards?.rate||10}%`:''}</span><span>{discount?'−':''}{money(discount)}</span></p><p className="grand"><span>TOTAL PRODUCTOS</span><strong>{money(total)}</strong></p></div>
 {(!cart.every(p=>p.kind==='menu'))&&<div className="reward-progress">{discount?rewards?.rate===35?'¡Tu constancia tiene recompensa! Aplicamos un 35% a tus platos elegibles.':'¡Tu mix tiene recompensa! Aplicamos un 10% a tus meal preps individuales.':`Agrega ${Math.max(0,24-units)} platos individuales más y accede a un 10% de descuento sobre los platos elegibles. Puedes comprar tu selección actual sin mínimo.`}{rewards?.message&&<p>{rewards.message}</p>}<button type="button" onClick={onMember}>Accede a tu cuenta para seguir tus beneficios</button></div>}
 <fieldset className="delivery-options"><legend>¿CÓMO QUIERES RECIBIR TU PEDIDO?</legend><label><input type="radio" name="mode" value="pickup" checked={form.mode==='pickup'} onChange={onChange}/>Retiro en tienda — sin costo</label><label><input type="radio" name="mode" value="delivery" checked={form.mode==='delivery'} onChange={onChange}/>Despacho a domicilio — costo adicional</label><p className="shipping-copy">{form.mode==='pickup'?'Av. La Dehesa 1844, Local 204. Te contactaremos para coordinar el retiro de tu pedido.':'Te informaremos el valor del despacho para tu aprobación antes de coordinar el envío.'}</p></fieldset>
 <div className="cart-fields"><label>Nombre<input required name="name" value={form.name} onChange={onChange} autoComplete="name"/></label><label>Teléfono<input required type="tel" name="phone" value={form.phone} onChange={onChange} autoComplete="tel" minLength={8}/></label><label className="wide">Correo<input required type="email" name="email" value={form.email} onChange={onChange} autoComplete="email"/></label>{form.mode==='delivery'&&<><label className="wide">Dirección de despacho<input required name="address" value={form.address} onChange={onChange} autoComplete="street-address" minLength={5}/></label><label className="wide">Comuna<input required name="comuna" value={form.comuna} onChange={onChange} autoComplete="address-level2" minLength={2}/></label></>}<label className="wide">Notas<textarea name="instructions" value={form.instructions} onChange={onChange} rows="2"/></label></div>
 <p className="shipping-copy">{MIX_DELIVERY_NOTICE}</p>
 {quoteError&&<div role="alert" className="checkout-error"><p>{quoteError}</p><button type="button" onClick={checkout.onRetryQuote}>Volver a intentar</button></div>}{message&&<p role="status" className="checkout-error">{message}</p>}
 <button className="button cart-pay" type="submit" disabled={submitting||quoteBusy||Boolean(quoteError)}>{submitting?'ABRIENDO MERCADO PAGO…':quoteBusy?'ACTUALIZANDO TU SELECCIÓN…':'CONTINUAR AL PAGO'}</button>
 </fieldset></form>;
}
