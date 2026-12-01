import {useEffect, useRef, useState} from 'react';
import {BookOpenText,ChevronLeft,ChevronRight,Maximize2,X,ZoomIn} from 'lucide-react';
import {CARTA_IMAGE_FOLDER,CARTA_IMAGE_LIMIT,CARTA_IMAGE_MAX_BYTES,CARTA_IMAGE_TYPES,moveCartaImage} from '../lib/local-menu-images.js';
import {uploadMenuPhoto} from '../lib/menu-items.js';

export function CartaImageGallery({images,large=false}) {
  const [selection,setSelection] = useState({id:null,direction:null});
  const [expanded,setExpanded] = useState(false);
  const dialog=useRef(null), fullscreen=useRef(null), startTouch=useRef(null);
  const openButton=useRef(null), transcript=useRef(null);
  const page = Math.max(0, images.findIndex(image => image.id === selection.id));
  const image = images[page];
  useEffect(()=>{
    if(!large||!image)return;
    const key=e=>{if(e.target===document.body||e.target===document.documentElement)arrows(e);};
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[large,images,page]);
  if (!image) return null;

  function turn(offset) {
    const next = images[page + offset];
    if (next) setSelection({id:next.id,direction:offset > 0 ? 'forward' : 'backward'});
  }

  function openGallery() {
    const element=dialog.current;
    if (!element || element.open) return;
    element.showModal();
    setExpanded(true);
    try { fullscreen.current?.requestFullscreen?.()?.catch(()=>{}); } catch { /* Full viewport dialog is the fallback. */ }
  }
  function closeGallery() {
    if(document.fullscreenElement===fullscreen.current)void document.exitFullscreen().catch(()=>{});
    dialog.current?.close();
  }
  function arrows(event) {
    if (transcript.current?.open||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey) return;
    if (event.key==='ArrowLeft'||event.key==='ArrowRight') {
      event.preventDefault();
      turn(event.key==='ArrowLeft'?-1:1);
    }
  }
  const touch = {
    onTouchStart:event=>{
      const t=event.touches[0];
      startTouch.current=event.touches.length===1&&(window.visualViewport?.scale??1)<=1?{x:t.clientX,y:t.clientY}:null;
    },
    onTouchMove:event=>{if(event.touches.length>1)startTouch.current=null;},
    onTouchCancel:()=>{startTouch.current=null;},
    onTouchEnd:event=>{
      const start=startTouch.current;
      startTouch.current=null;
      if(!start||event.touches.length||event.changedTouches.length!==1)return;
      const t=event.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;
      if(Math.abs(dx)>=50&&Math.abs(dx)>Math.abs(dy)*1.4)turn(dx<0?1:-1);
    }
  };
  const direction=selection.id===image.id ? selection.direction : undefined;
  const controls=(inDialog=false)=>large ? <div className="carta-reader-tools" role="group" aria-label="Lectura de la carta">
    {images.length>1&&<>
      <button type="button" aria-label="Página anterior" aria-disabled={page===0} onClick={()=>turn(-1)}><ChevronLeft aria-hidden="true"/></button>
      <span className="carta-reader-count" role="status" aria-atomic="true"><span aria-hidden="true">{page+1} / {images.length}</span><span className="visually-hidden">Página {page+1} de {images.length}</span></span>
      <button type="button" aria-label="Página siguiente" aria-disabled={page===images.length-1} onClick={()=>turn(1)}><ChevronRight aria-hidden="true"/></button>
    </>}
    {inDialog?<button type="button" aria-label="Cerrar pantalla completa" autoFocus onClick={closeGallery}><X aria-hidden="true"/></button>:<>
      {image.transcript&&<button type="button" title="Leer como texto" aria-label="Leer como texto" onClick={()=>transcript.current?.showModal()}><BookOpenText aria-hidden="true"/></button>}
      <a href={image.url} target="_blank" rel="noopener noreferrer" title="Ampliar imagen" aria-label="Ampliar imagen en una pestaña nueva"><ZoomIn aria-hidden="true"/></a>
      <button ref={openButton} type="button" title="Pantalla completa" aria-label="Pantalla completa" onClick={openGallery}><Maximize2 aria-hidden="true"/></button>
    </>}
  </div> : <div className="carta-pagination" role="group" aria-label="Páginas de la carta">
      {images.length > 1 && <button type="button" aria-disabled={page === 0} onClick={() => turn(-1)}>
        <span aria-hidden="true">←</span> Anterior
      </button>}
      <span className="carta-page-number" role="status">Página {page+1} de {images.length}</span>
      {images.length > 1 && <button type="button" aria-disabled={page === images.length-1} onClick={() => turn(1)}>
        Siguiente <span aria-hidden="true">→</span>
      </button>}
    </div>;
  return <div className={`carta-image-gallery${large?' carta-image-gallery--large':''}`} onKeyDown={expanded?undefined:arrows}>
    {!large&&controls()}
    <section className="carta-image-sheet" key={image.id} data-turn={direction}>
      <h2 className={large?'visually-hidden':undefined}>{image.title}</h2>
      {large ? <div className="carta-image-page carta-carousel-stage" {...touch}>
        <img src={image.url} alt={image.alt} decoding="async" draggable="false"/>
      </div> : <a className="carta-image-page" href={image.url} target="_blank" rel="noopener noreferrer" aria-label={`Ampliar ${image.title} en una pestaña nueva`}>
        <img src={image.url} alt={image.alt} decoding="async"/>
      </a>}
      {!large&&<a className="carta-image-zoom" href={image.url} target="_blank" rel="noopener noreferrer">Ampliar imagen ↗</a>}
      {!large && image.transcript && <details className="carta-image-transcription">
        <summary>Ver {image.title} en texto</summary>
        {image.transcript.split(/\r?\n/).filter(Boolean).map((line,index) => <p key={index}>{line}</p>)}
      </details>}
    </section>
    {large&&controls()}
    {large&&image.transcript&&<dialog className="carta-reader-text" ref={transcript} aria-labelledby="carta-text-heading">
      <header><h2 id="carta-text-heading">{image.title}</h2><button type="button" autoFocus onClick={()=>transcript.current?.close()} aria-label="Cerrar lectura"><X aria-hidden="true"/></button></header>
      {image.transcript.split(/\r?\n/).filter(Boolean).map((line,i)=><p key={i}>{line}</p>)}
    </dialog>}
    {large && <dialog className="carta-fullscreen" ref={dialog} aria-label="Carta del local a pantalla completa" onKeyDown={arrows}
      onClose={()=>{if(document.fullscreenElement===fullscreen.current)void document.exitFullscreen().catch(()=>{});setExpanded(false);openButton.current?.focus();}}>
      <div className="carta-fullscreen-content" ref={fullscreen}>
        {expanded&&<>
          <div className="carta-image-sheet carta-fullscreen-sheet" key={image.id} data-turn={direction}>
            <div className="carta-image-page carta-carousel-stage" {...touch}>
              <img src={image.url} alt={image.alt} decoding="async" draggable="false"/>
            </div>
          </div>
          {controls(true)}
        </>}
      </div>
    </dialog>}
  </div>;
}

export function CartaImageEditor({images, disabled, onChange, onUploading, upload=uploadMenuPhoto}) {
  const [message,setMessage] = useState('');
  const [mobile,setMobile] = useState(false);
  const [preview,setPreview] = useState(false);
  const [editing,setEditing] = useState(null), [removing,setRemoving] = useState(null);
  const uploading = useRef(false);

  async function choose(event, id) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || disabled || uploading.current) return;
    if (!CARTA_IMAGE_TYPES.includes(file.type) || !file.size || file.size>CARTA_IMAGE_MAX_BYTES) {
      setMessage('Elige una imagen JPG, PNG, WebP o AVIF de hasta 3 MB.'); return;
    }
    if (!id && images.length >= CARTA_IMAGE_LIMIT) return;
    uploading.current = true;
    onUploading(true);
    setMessage('Subiendo imagen…');
    try {
      const result = await upload(file,CARTA_IMAGE_FOLDER);
      if (!result.data?.photoUrl || result.error) throw Error(result.error?.message || 'No pudimos subir la imagen.');
      if (id) {
        onChange(images.map(image => image.id === id ? {...image,url:result.data.photoUrl,transcript:''} : image));
      } else {
        const title = file.name.replace(/\.[^.]+$/,'').trim().slice(0,120) || 'Nueva lámina';
        onChange([...images,{id:crypto.randomUUID(),title,alt:`Carta de Fullness Lab: ${title}`,url:result.data.photoUrl,transcript:''}]);
      }
      setMessage(id ? 'Imagen cambiada en el borrador. Revisa el texto alternativo y actualiza la transcripción.' : 'Imagen añadida al borrador. La carta pública no cambió.');
    } catch (error) { setMessage(error.message); }
    finally { uploading.current=false; onUploading(false); }
  }

  const update = (id,patch) => onChange(images.map(image => image.id === id ? {...image,...patch} : image));
  return <section className="carta-image-editor" aria-labelledby="qr-pages-heading">
    <div className="task-list-heading"><h3 id="qr-pages-heading">Páginas de la carta <small>({images.length})</small></h3>
      <label className="task-upload">Añadir página<input type="file" disabled={disabled||images.length>=CARTA_IMAGE_LIMIT} accept={CARTA_IMAGE_TYPES.join(',')} onChange={event=>choose(event)}/></label>
    </div>
    {!images.length&&<p>Añade una imagen para crear la primera página.</p>}
    <ol className="task-page-list">{images.map((image,index)=><li key={image.id}>
      <div className="task-page-row">
        <img src={image.url} width="80" height="54" alt="" decoding="async"/>
        <div><small>Página {index+1}</small><strong>{image.title||'Sin título'}</strong></div>
        <div className="task-row-actions">
          <button type="button" aria-label={`Subir ${image.title}`} disabled={disabled||index===0} onClick={()=>onChange(moveCartaImage(images,index,-1))}>↑</button>
          <button type="button" aria-label={`Bajar ${image.title}`} disabled={disabled||index===images.length-1} onClick={()=>onChange(moveCartaImage(images,index,1))}>↓</button>
          <button type="button" aria-expanded={editing===image.id} aria-controls={`carta-edit-${image.id}`} onClick={()=>{setEditing(editing===image.id?null:image.id);setRemoving(null);}}>{editing===image.id?'Cerrar':'Editar'}<span className="visually-hidden"> {image.title}</span></button>
        </div>
      </div>
      {editing===image.id&&<fieldset id={`carta-edit-${image.id}`} disabled={disabled}>
        <legend>Editar página {index+1}</legend>
        <label>Nombre de la página<input maxLength={120} value={image.title} onChange={e=>update(image.id,{title:e.target.value})}/></label>
        <label>Reemplazar imagen<input type="file" accept={CARTA_IMAGE_TYPES.join(',')} onChange={event=>choose(event,image.id)}/></label>
        <label>Descripción de la imagen<input maxLength={240} value={image.alt} onChange={e=>update(image.id,{alt:e.target.value})}/></label>
        <label>Carta en texto (opcional)<textarea rows={4} maxLength={2500} value={image.transcript} onChange={e=>update(image.id,{transcript:e.target.value})}/></label>
        {removing===image.id?<div className="local-menu-confirm"><p>¿Quitar esta página del borrador?</p><div className="local-menu-actions">
          <button type="button" onClick={()=>{onChange(images.filter(other=>other.id!==image.id));setEditing(null);setRemoving(null);setMessage('Página retirada del borrador.');}}>Sí, quitar</button>
          <button type="button" onClick={()=>setRemoving(null)}>Conservar página</button></div></div>
          :<button type="button" onClick={()=>setRemoving(image.id)}>Quitar página</button>}
      </fieldset>}
    </li>)}</ol>
    <small>JPG, PNG, WebP o AVIF · Hasta 3 MB por página · Máximo {CARTA_IMAGE_LIMIT} páginas.</small>
    <p role="status">{message}</p>
    <div className="local-menu-actions">
      <button type="button" aria-expanded={preview} onClick={()=>setPreview(!preview)}>{preview?'Cerrar vista previa':'Vista previa de la carta'}</button>
    </div>
    {preview && <div className="carta-preview">
      <div className="local-menu-actions" aria-label="Ancho de vista previa">
        <button type="button" aria-pressed={!mobile} onClick={()=>setMobile(false)}>Escritorio</button>
        <button type="button" aria-pressed={mobile} onClick={()=>setMobile(true)}>Móvil</button>
      </div>
      <div className={mobile?'carta-preview-mobile':undefined}>
        {images.length ? <CartaImageGallery images={images}/> : <p>Agrega una imagen para ver la carta.</p>}
      </div>
    </div>}
  </section>;
}
