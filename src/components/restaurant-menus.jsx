import {useEffect,useState} from 'react';
import {backofficeRequest} from '../lib/backoffice-request.js';
import {uploadMenuPhoto} from '../lib/menu-items.js';
import {CARTA_IMAGE_MAX_BYTES,CARTA_IMAGE_TYPES} from '../lib/local-menu-images.js';
import {RESTAURANT_MENU_FOLDER,RESTAURANT_MENU_MAX_PRICE} from '../lib/restaurant-menus.js';
import {moneyClp} from '../lib/local-menu.js';
import './restaurant-menus.css';

const path='/api/backoffice/restaurant-menus';
const empty={name:'',description:'',price:0,photo:'',hoverPhoto:'',isActive:false,online:false};

export function MenuCard({menu,onBuy,preview=false}) {
  return <article className="restaurant-menu-card">
    {menu.photo&&<div className="restaurant-menu-art">
      <img src={menu.photo} alt={menu.name} loading="lazy" decoding="async"/>
      {menu.hoverPhoto&&<img className="restaurant-menu-hover" src={menu.hoverPhoto} alt="" aria-hidden="true" loading="lazy" decoding="async"/>}
    </div>}
    <div className="restaurant-menu-card-copy">
      <h3>{menu.name||'Nombre del menú'}</h3>
      {menu.price>0&&<strong>{moneyClp(menu.price)}</strong>}
      <p>{menu.description}</p>
      {menu.online ? (onBuy||preview)&&<button className="local-menu-button" type="button" disabled={preview} onClick={()=>onBuy(menu)}>Agregar al carrito</button>
        : <small>Disponible solo en el local</small>}
    </div>
  </article>;
}

export function RestaurantMenuAdmin({request=backofficeRequest,upload=uploadMenuPhoto,draftKey}) {
  const [menus,setMenus]=useState(null);
  const [form,setForm]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(draftKey)||'null');}catch{return null;}});
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  const [failed,setFailed]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [loadVersion,refresh]=useState(0);
  const [discard,setDiscard]=useState(false);
  const unchanged=JSON.stringify(form)===JSON.stringify((menus||[]).find(row=>row.id===form?.id)||empty);
  useEffect(()=>{
    let active=true;
    request(path,'GET').then(data=>{if(active)setMenus(data);})
      .catch(error=>{if(active){setFeedback(error.message);setFailed(true);}});
    return ()=>{active=false;};
  },[request,loadVersion]);

  function edit(next) {
    setForm(next);
    setDiscard(false);
    setConfirm(false);
    try { if(next) sessionStorage.setItem(draftKey,JSON.stringify(next)); else sessionStorage.removeItem(draftKey); } catch {}
  }
  function change(patch){edit({...form,...patch});}
  async function choose(field,event) {
    const file=event.currentTarget.files?.[0];
    event.currentTarget.value='';
    if(!file||busy)return;
    setFailed(false);
    if(!CARTA_IMAGE_TYPES.includes(file.type)||file.size>CARTA_IMAGE_MAX_BYTES||!file.size){
      setFailed(true);setFeedback('Elige una imagen JPG, PNG, WebP o AVIF de hasta 3 MB.');return;
    }
    setBusy(true);setFeedback('Subiendo foto…');
    try {
      const result=await upload(file,RESTAURANT_MENU_FOLDER);
      if(!result.data?.photoUrl||result.error)throw Error('No pudimos subir la foto. Intenta nuevamente.');
      change({[field]:result.data.photoUrl});
      setFeedback('Foto lista. Guarda el menú para aplicar el cambio.');
    }catch(error){setFailed(true);setFeedback(error.message);}
    finally{setBusy(false);}
  }
  async function save(event) {
    event.preventDefault();
    if(busy)return;
    if(form.isActive&&!confirm){setConfirm(true);return;}
    setBusy(true);setFailed(false);setFeedback('');
    try {
      const saved=await request(path,form.id?'PUT':'POST',{...form,price:Number(form.price)});
      setMenus(rows=>rows.some(row=>row.id===saved.id)?rows.map(row=>row.id===saved.id?saved:row):[...rows,saved]);
      edit(null);
      setFeedback(saved.isActive?'Menú especial actualizado.':'Menú guardado como oculto.');
    }catch(error){
      setFailed(true);
      if(error.statusCode===409){
        refresh(i=>i+1);
        setFeedback('Hay una versión más reciente. Tu borrador se conserva; copia lo que necesites y vuelve a abrir el menú desde el listado.');
      }else setFeedback(error.message);
    }
    finally{setBusy(false);}
  }
  return <section className="local-menu-admin restaurant-menu-admin task-workspace" aria-labelledby="specials-admin-title">
    <header className="task-heading">
      <div><p className="eyebrow">Catálogo y ventas</p><h2 id="specials-admin-title">Menús especiales</h2>
        <p>Crea cada menú con su foto, lo que incluye y su precio.</p></div>
      <p>Los menús se guardan como borradores en esta etapa.</p>
    </header>
    {!menus ? failed?<button type="button" className="local-menu-button" onClick={()=>{setFailed(false);setFeedback('');refresh(i=>i+1);}}>Volver a intentar</button>:<p role="status">Cargando menús…</p> : <>
      {!form&&<div className="task-list-heading"><h3>Tus menús <small>({menus.length})</small></h3>
        <button className="local-menu-button" type="button" onClick={()=>{setFeedback('');edit({...empty});}}>Crear menú</button></div>}
      {!form&&!menus.length&&<p>Aún no tienes menús especiales. El primero quedará oculto hasta que decidas mostrarlo.</p>}
      {form ? <form onSubmit={save}>
        <fieldset disabled={busy}>
          <legend>{form.id?'Editar menú':'Nuevo menú'}</legend>
          <div className="local-menu-admin-grid">
            <label>Nombre<input required maxLength={120} value={form.name} onChange={e=>change({name:e.target.value})}/></label>
            <label>Precio (CLP)<input type="number" min={form.isActive?1:0} max={RESTAURANT_MENU_MAX_PRICE} step="1" value={form.price} onChange={e=>change({price:e.target.value})}/></label>
          </div>
          <label>Qué incluye<textarea rows={4} maxLength={2400} required={form.isActive} value={form.description} onChange={e=>change({description:e.target.value})}/></label>
          <div className="local-menu-admin-grid restaurant-menu-photos">
            {[['photo','Foto de portada'],['hoverPhoto','Foto al pasar el cursor (opcional)']].map(([field,label])=><div key={field}>
              {form[field]&&<img className="carta-image-thumbnail" src={form[field]} alt={label}/>}
              <label>{label}<input type="file" accept={CARTA_IMAGE_TYPES.join(',')} onChange={e=>choose(field,e)}/></label>
              {form[field]&&<button type="button" onClick={()=>change({[field]:''})}>Quitar foto</button>}
            </div>)}
          </div>
          <fieldset className="task-sale-options"><legend>¿Dónde estará disponible?</legend>
            {[
              ['hidden','Oculto','Solo lo ves en el backoffice.'],
              ['local','Solo en el local','No habilitado en este despliegue.'],
              ['online','Compra online','No habilitado en este despliegue.']
            ].map(([mode,label,hint])=><label key={mode}><input type="radio" name="special-menu-availability" disabled={mode!=='hidden'}
              checked={(!form.isActive?'hidden':form.online?'online':'local')===mode}
              onChange={()=>change({isActive:mode!=='hidden',online:mode==='online'})}/><span><strong>{label}</strong><small>{hint}</small></span></label>)}
          </fieldset>
          {confirm&&<p role="status">Al confirmar, esta versión quedará visible en Menús especiales{form.online?' y se podrá comprar online':''}.</p>}
          <div className="local-menu-actions">
            <button type="submit" className="local-menu-button">{confirm?'Confirmar publicación':form.isActive?'Guardar y publicar':'Guardar oculto'}</button>
            <button type="button" onClick={()=>{if(confirm)setConfirm(false);else if(unchanged)edit(null);else setDiscard(true);}}>{confirm?'Volver a editar':'Volver al listado'}</button>
            {discard&&<div className="local-menu-confirm"><p>¿Salir sin guardar los cambios de este menú?</p><div className="local-menu-actions">
              <button type="button" onClick={()=>edit(null)}>Salir sin guardar</button><button type="button" onClick={()=>setDiscard(false)}>Seguir editando</button></div></div>}
          </div>
        </fieldset>
        <details><summary>Ver vista previa</summary><MenuCard menu={form} preview/></details>
      </form> : <ul className="restaurant-menu-records">
        {menus.map(menu=><li key={menu.id}>
          {menu.photo&&<img width="64" height="48" src={menu.photo} alt="" loading="lazy"/>}
          <div><strong>{menu.name}</strong><small>{menu.isActive?(menu.online?'Compra online':'Solo en el local'):'Oculto'}{menu.price>0?` · ${moneyClp(menu.price)}`:''}</small></div>
          <button type="button" onClick={()=>edit({...menu})}>Editar<span className="visually-hidden"> {menu.name}</span></button>
        </li>)}
      </ul>}
    </>}
    {feedback&&<p role={failed?'alert':'status'}>{feedback}</p>}
  </section>;
}
