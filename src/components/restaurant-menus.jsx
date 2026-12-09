import {useEffect,useState} from 'react';
import {backofficeRequest} from '../lib/backoffice-request.js';
import {uploadMenuPhoto} from '../lib/menu-items.js';
import {CARTA_IMAGE_MAX_BYTES,CARTA_IMAGE_TYPES} from '../lib/local-menu-images.js';
import {RESTAURANT_MENU_FOLDER,RESTAURANT_MENU_MAX_PRICE,RESTAURANT_MENU_PHOTO_LIMIT,MENU_DESCRIPTION_LIMIT,MENU_BLOCK_LIMIT,MENU_BLOCK_FONTS,MENU_BLOCK_SIZES,MENU_BLOCK_TYPES,menuBlock,menuPhotos,menuBlocks} from '../lib/restaurant-menus.js';
import {moneyClp} from '../lib/local-menu.js';
import './restaurant-menus.css';

const path='/api/backoffice/restaurant-menus';
const empty={name:'',description:'',price:0,photo:'',hoverPhoto:'',isActive:false,online:false};

function blockClass(block){return `menu-rich-text font-${block.font} size-${block.size}${block.bold?' is-bold':''}${block.italic?' is-italic':''}`;}
export function RestaurantMenuDescription({menu}){
  return menuBlocks(menu).map((block,index)=>{
    if(!block.text.trim())return null;
    const className=blockClass(block);
    if(block.type==='heading')return <h4 key={index} className={className}>{block.text}</h4>;
    if(block.type==='list')return <ul key={index} className={className}>{block.text.split(/\r?\n/).filter(line=>line.trim()).map((line,i)=><li key={i}>{line}</li>)}</ul>;
    return <p key={index} className={className}>{block.text}</p>;
  });
}
function MenuCard({menu}){
  const photos=menuPhotos(menu);
  return <article className="restaurant-menu-card">
    {photos.length>0&&<div className="restaurant-menu-preview-photos">{photos.map((photo,index)=>
      <img key={photo} src={photo} alt={index===0?'Portada del menú':`Foto ${index+1}`} width="360" height="270" loading="lazy"/>
    )}</div>}
    <div className="restaurant-menu-card-copy">
      <h3>{menu.name||'Nombre del menú'}</h3>
      {menu.price>0&&<strong>{moneyClp(menu.price)}</strong>}
      <RestaurantMenuDescription menu={menu}/>
    </div>
  </article>;
}

function MenuDescriptionEditor({blocks,onChange}){
  const used=blocks.map(block=>block.text).join('\n\n').length;
  function patch(index,changes){onChange(blocks.map((block,i)=>i===index?{...block,...changes}:block));}
  return <fieldset className="restaurant-menu-description">
    <legend>Qué incluye</legend>
    <p>Usa bloques para combinar títulos, listas y estilos de texto.</p>
    {blocks.map((block,index)=><fieldset key={index} className="restaurant-menu-block">
      <legend>Bloque {index+1}</legend>
      <div className="menu-block-toolbar">
        {[
          ['type','Formato',MENU_BLOCK_TYPES],['font','Fuente',MENU_BLOCK_FONTS],['size','Tamaño',MENU_BLOCK_SIZES]
        ].map(([key,label,options])=><label key={key}>{label}
          <select aria-label={label} value={block[key]} onChange={e=>patch(index,{[key]:e.target.value})}>
            {Object.entries(options).map(([value,text])=><option key={value} value={value}>{text}</option>)}
          </select>
        </label>)}
        <div className="menu-block-marks">
          <button type="button" aria-label="Negrita" aria-pressed={block.bold} onClick={()=>patch(index,{bold:!block.bold})}><b>B</b></button>
          <button type="button" aria-label="Cursiva" aria-pressed={block.italic} onClick={()=>patch(index,{italic:!block.italic})}><i>I</i></button>
        </div>
      </div>
      <label>Texto del bloque {index+1}<textarea rows={3} className={blockClass(block)}
        maxLength={Math.max(block.text.length,MENU_DESCRIPTION_LIMIT-used+block.text.length)}
        value={block.text} onChange={e=>patch(index,{text:e.target.value})}/></label>
      {block.type==='list'&&<small>Escribe un elemento en cada línea.</small>}
      {blocks.length>1&&<button type="button" onClick={()=>onChange(blocks.filter((_,i)=>i!==index))}>Quitar bloque {index+1}</button>}
    </fieldset>)}
    <div className="menu-editor-toolbar">
      <button type="button" className="google-button" disabled={blocks.length>=MENU_BLOCK_LIMIT||used+2>=MENU_DESCRIPTION_LIMIT} onClick={()=>onChange([...blocks,menuBlock()])}>Agregar bloque</button>
      <small>{used} / {MENU_DESCRIPTION_LIMIT} caracteres</small>
    </div>
  </fieldset>;
}

export function RestaurantMenuAdmin({request=backofficeRequest,upload=uploadMenuPhoto,draftKey}) {
  const [menus,setMenus]=useState(null);
  const [form,setForm]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(draftKey)||'null');}catch{return null;}});
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  const [failed,setFailed]=useState(false);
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
    try { if(next) sessionStorage.setItem(draftKey,JSON.stringify(next)); else sessionStorage.removeItem(draftKey); } catch {}
  }
  function change(patch){edit({...form,...patch});}
  const photos=menuPhotos(form),blocks=menuBlocks(form);
  const visibility=!form?.isActive?'draft':form.online?'online':'visible';
  function movePhoto(index,offset){
    const next=[...photos];
    [next[index],next[index+offset]]=[next[index+offset],next[index]];
    change({photos:next});
  }
  async function choose(event) {
    const files=Array.from(event.currentTarget.files||[]);
    event.currentTarget.value='';
    if(!files.length||busy)return;
    setFailed(false);
    if(files.length+photos.length>RESTAURANT_MENU_PHOTO_LIMIT){
      setFailed(true);setFeedback('Puedes guardar hasta 10 fotos por menú.');return;
    }
    if(files.some(file=>!CARTA_IMAGE_TYPES.includes(file.type)||file.size>CARTA_IMAGE_MAX_BYTES||!file.size)){
      setFailed(true);setFeedback('Elige imágenes JPG, PNG, WebP o AVIF de hasta 3 MB cada una.');return;
    }
    setBusy(true);setFeedback('Subiendo fotos…');
    const next=[...photos];
    try {
      for(const file of files){
        const result=await upload(file,RESTAURANT_MENU_FOLDER);
        if(!result.data?.photoUrl||result.error)throw Error('Una foto no se pudo subir. Se conservaron las que ya estaban listas.');
        next.push(result.data.photoUrl);
        change({photos:[...next]});
      }
      setFeedback('Fotos listas. Guarda el borrador para conservarlas.');
    }catch(error){setFailed(true);setFeedback(error.message);}
    finally{setBusy(false);}
  }
  async function save(event) {
    event.preventDefault();
    if(busy)return;
    setBusy(true);setFailed(false);setFeedback('');
    try {
      const saved=await request(path,form.id?'PUT':'POST',{...form,photos,descriptionBlocks:blocks,price:Number(form.price)});
      setMenus(rows=>rows.some(row=>row.id===saved.id)?rows.map(row=>row.id===saved.id?saved:row):[...rows,saved]);
      edit(null);
      setFeedback(saved.isActive?(saved.online?'Menú publicado y habilitado para compra online.':'Menú publicado sin compra online.'):'Borrador guardado. El menú está oculto.');
      window.dispatchEvent(new Event('fullness:restaurant-menus-updated'));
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
        <p>Prepara la galería, la descripción y el precio de cada menú.</p></div>
      <p>Estos menús se muestran en la tienda. La carta del local se gestiona por separado.</p>
    </header>
    {!menus ? failed?<button type="button" className="local-menu-button" onClick={()=>{setFailed(false);setFeedback('');refresh(i=>i+1);}}>Volver a intentar</button>:<p role="status">Cargando menús…</p> : <>
      {!form&&<div className="task-list-heading"><h3>Tus menús <small>({menus.length})</small></h3>
        <button className="local-menu-button" type="button" onClick={()=>{setFeedback('');edit({...empty});}}>Crear menú</button></div>}
      {!form&&!menus.length&&<p>Aún no tienes menús especiales. Puedes preparar el primero como borrador.</p>}
      {form ? <form onSubmit={save}>
        <fieldset disabled={busy}>
          <legend>{form.id?'Editar menú':'Nuevo menú'}</legend>
          <div className="local-menu-admin-grid">
            <label>Nombre<input required maxLength={120} value={form.name} onChange={e=>change({name:e.target.value})}/></label>
            <label>Precio (CLP)<input type="number" min={form.isActive?1:0} max={RESTAURANT_MENU_MAX_PRICE} step="1" value={form.price} onChange={e=>change({price:e.target.value})}/></label>
          </div>
          <MenuDescriptionEditor blocks={blocks} onChange={descriptionBlocks=>change({descriptionBlocks})}/>
          <fieldset className="restaurant-menu-gallery">
            <legend>Galería · {photos.length} de {RESTAURANT_MENU_PHOTO_LIMIT} fotos</legend>
            <p>La primera es la portada. Puedes cambiar el orden con las flechas.</p>
            <label>Añadir fotos (hasta 3 MB cada una)
              <input type="file" multiple accept={CARTA_IMAGE_TYPES.join(',')} disabled={photos.length>=RESTAURANT_MENU_PHOTO_LIMIT} onChange={choose}/>
            </label>
            {photos.length>0&&<ol>{photos.map((photo,index)=><li key={photo}>
              <img src={photo} alt="" width="96" height="72" loading="lazy"/>
              <strong>{index===0?'Portada':index===1?'Vista alternativa':`Foto ${index+1}`}</strong>
              <div className="menu-photo-actions">
                <button type="button" aria-label={`Subir foto ${index+1}`} disabled={index===0} onClick={()=>movePhoto(index,-1)}>↑</button>
                <button type="button" aria-label={`Bajar foto ${index+1}`} disabled={index===photos.length-1} onClick={()=>movePhoto(index,1)}>↓</button>
                <button type="button" aria-label={`Quitar foto ${index+1}`} onClick={()=>change({photos:photos.filter((_,i)=>i!==index)})}>Quitar</button>
              </div>
            </li>)}</ol>}
          </fieldset>
          <fieldset className="restaurant-menu-publication">
            <legend>Publicación y venta</legend>
            {[
              ['draft','Oculto (borrador)','Sólo lo puedes ver en el backoffice.'],
              ['visible','Visible sin compra online','Se muestra en la tienda para consulta.'],
              ['online','Visible con compra online','Se muestra en la tienda y se puede agregar al carrito.'],
            ].map(([mode,label,help])=><label key={mode} className="restaurant-menu-publication-option">
              <input type="radio" name="restaurant-menu-visibility" value={mode} checked={visibility===mode}
                onChange={()=>change({isActive:mode!=='draft',online:mode==='online'})}/>
              <span><strong>{label}</strong><small>{help}</small></span>
            </label>)}
            <small>Para publicar agrega portada, descripción y un precio mayor a cero.</small>
          </fieldset>
          <div className="local-menu-actions">
            <button type="submit" className="local-menu-button">{visibility==='draft'?'Guardar borrador':visibility==='online'?'Publicar y habilitar compra':'Publicar sin compra'}</button>
            <button type="button" onClick={()=>{if(unchanged)edit(null);else setDiscard(true);}}>Volver al listado</button>
            {discard&&<div className="local-menu-confirm"><p>¿Salir sin guardar los cambios de este menú?</p><div className="local-menu-actions">
              <button type="button" onClick={()=>edit(null)}>Salir sin guardar</button><button type="button" onClick={()=>setDiscard(false)}>Seguir editando</button></div></div>}
          </div>
        </fieldset>
        <details><summary>Ver vista previa</summary><MenuCard menu={form}/></details>
      </form> : <ul className="restaurant-menu-records">
        {menus.map(menu=><li key={menu.id}>
          {menu.photo&&<img width="64" height="48" src={menu.photo} alt="" loading="lazy"/>}
          <div><strong>{menu.name}</strong><small>{menu.isActive?(menu.online?'Visible · Compra online':'Visible · Sin compra online'):'Oculto'}{menu.price>0?` · ${moneyClp(menu.price)}`:''}</small></div>
          <button type="button" onClick={()=>edit({...menu})}>Editar<span className="visually-hidden"> {menu.name}</span></button>
        </li>)}
      </ul>}
    </>}
    {feedback&&<p role={failed?'alert':'status'}>{feedback}</p>}
  </section>;
}
