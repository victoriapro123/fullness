import {useEffect,useState} from 'react';
import {backofficeRequest} from '../lib/backoffice-request.js';
import {AVAILABILITY_STATES,EMPTY_LOCAL_MENU,availabilityStatus} from '../lib/local-menu.js';
import {CartaImageEditor} from './local-menu-images.jsx';
import {normalizeCartaImages} from '../lib/local-menu-images.js';
import './local-menu.css';
const request=(path,method,body)=>backofficeRequest(path,method,body);

export function MealprepAvailabilityAdmin({requestImpl=request,draftKey='fullness_availability_draft'}) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[query,setQuery]=useState('');
  const load=()=>requestImpl('/api/backoffice/mealprep-availability','GET').then(setData).catch(e=>setError(e.message));
  useEffect(()=>{let alive=true;requestImpl('/api/backoffice/mealprep-availability','GET').then(d=>alive&&setData(d)).catch(e=>alive&&setError(e.message));return()=>{alive=false;};},[requestImpl]);
  return <section className="local-menu-admin local-availability"><p className="eyebrow">PUBLICACIÓN Y FECHAS</p><h2>DISPONIBILIDAD DE MEALPREPS</h2><p>Elige qué platos mostrar y en qué fechas están disponibles.</p>
    <label>Buscar preparación<input type="search" value={query} onChange={e=>setQuery(e.target.value)} /></label>
    {error&&<p role="alert">{error}</p>}{!data&&!error&&<p role="status">Cargando preparaciones reales…</p>}
    {data?.library.filter(m=>m.name.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es'))).map(meal=><AvailabilityEditor key={meal.id} draftKey={`${draftKey}_${meal.id}`} meal={meal} current={data.availability.find(a=>a.libraryMealId===meal.id)} requestImpl={requestImpl} onSaved={saved=>setData(d=>({...d,availability:[...d.availability.filter(a=>a.libraryMealId!==saved.libraryMealId),saved]}))} onConflict={load}/>)}
  </section>;
}
function AvailabilityEditor({meal,current,requestImpl,onConflict,draftKey,onSaved}) {
  const initial=current||{libraryMealId:meal.id,revision:0,state:'unconfirmed',startsOn:'',endsOn:''};
  const [form,setForm]=useState(()=>{try{return JSON.parse(localStorage.getItem(draftKey)||'null')||initial;}catch{return initial;}}),[dirty,setDirty]=useState(()=>{try{return !!localStorage.getItem(draftKey);}catch{return false;}}),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{if(!dirty)return;const warn=e=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty]);
  useEffect(()=>{if(!dirty)setForm(current||initial);},[current]);
  async function save(){setBusy(true);setMessage('');try{const saved=await requestImpl('/api/backoffice/mealprep-availability','PUT',form);setForm(saved);setDirty(false);localStorage.removeItem(draftKey);onSaved(saved);setMessage('Disponibilidad guardada para todos.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  const change=patch=>{const next={...form,...patch};setForm(next);setDirty(true);try{localStorage.setItem(draftKey,JSON.stringify(next));setMessage('Borrador protegido en este dispositivo; pendiente de guardar.');}catch{setMessage('Borrador en memoria; el navegador no permitió guardar una copia.');}};
  return <details className="local-menu-edit-card"><summary>{meal.name}<span>{availabilityStatus(form).label}{dirty?' · Sin guardar':''}</span></summary><fieldset disabled={busy}>
    <legend>Disponibilidad de {meal.name}</legend><label>Estado<select value={form.state} onChange={e=>change({state:e.target.value})}>{AVAILABILITY_STATES.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <div className="local-menu-admin-grid"><label>Desde (opcional)<input type="date" value={form.startsOn} onChange={e=>change({startsOn:e.target.value})}/></label><label>Hasta, inclusive (opcional)<input type="date" value={form.endsOn} min={form.startsOn||undefined} onChange={e=>change({endsOn:e.target.value})}/></label></div>
    <div className="local-menu-actions"><button type="button" className="local-menu-button" disabled={!dirty} onClick={save}>GUARDAR DISPONIBILIDAD</button><button type="button" onClick={async()=>{await onConflict();setMessage('Datos consultados. Si hubo conflicto, conserva tus cambios y revisa la versión guardada antes de reemplazarlos.');}}>CONSULTAR VERSIÓN ACTUAL</button></div>
  </fieldset>{current&&form.revision!==current.revision&&<div className="local-menu-confirm"><p>Hay cambios guardados más recientes. Tu borrador se conserva.</p><button type="button" onClick={()=>{setForm(current);setDirty(false);localStorage.removeItem(draftKey);setMessage('Versión guardada cargada.');}}>DESCARTAR CAMBIOS Y CARGAR VERSIÓN GUARDADA</button></div>}<p role="status">{message}</p></details>;
}

export function LocalMenuAdmin({draftKey,requestImpl=request}) {
  const [data,setData]=useState(null),[form,setForm]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[confirm,setConfirm]=useState(false);
  const [uploading,setUploading]=useState(false);
  useEffect(()=>{let alive=true;requestImpl('/api/backoffice/local-menu','GET').then(d=>{if(!alive)return;setData(d);let draft;try{draft=JSON.parse(localStorage.getItem(draftKey)||'null');}catch{}setForm(draft||{revision:d.revision,document:d.document||EMPTY_LOCAL_MENU});setDirty(Boolean(draft));}).catch(e=>alive&&setMessage(e.message));return()=>{alive=false;};},[draftKey,requestImpl]);
  useEffect(()=>{if(!dirty)return;const warn=e=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty]);
  function change(document){const next={...form,document};setForm(next);setDirty(true);setConfirm(false);try{localStorage.setItem(draftKey,JSON.stringify(next));}catch{setMessage('Borrador en memoria: el navegador no permitió guardar una copia local.');}}

  async function save(publish){
    if (busy||uploading||form.revision!==data.revision) return;
    setBusy(true);setMessage('');
    try {
      if(form.document.format==='images') {
        const images=normalizeCartaImages(form.document.images);
        if(publish&&!images.length) throw Error('Agrega al menos una lámina para publicar.');
      }
      const saved=await requestImpl('/api/backoffice/local-menu','PUT',{...form,publish});
      setForm(f=>({...f,revision:saved.revision}));
      setData(d=>({...d,revision:saved.revision,document:form.document,publishedAt:saved.publishedAt}));
      setDirty(false);setConfirm(false);
      try{localStorage.removeItem(draftKey);}catch{/* El guardado remoto ya se confirmó. */}
      setMessage(publish?'Carta publicada en /carta. El QR no cambió.':'Borrador guardado. La carta pública no cambió.');
      try{const latest=await requestImpl('/api/backoffice/local-menu','GET');setData(latest);}catch{setMessage('Guardado confirmado. No pudimos actualizar el historial; consúltalo nuevamente sin repetir el guardado.');}
    }catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  async function refresh(){setBusy(true);try{const d=await requestImpl('/api/backoffice/local-menu','GET');setData(d);setMessage('Versión guardada consultada; tu borrador no se reemplazó. Puedes cargarla o volver a editar tu borrador.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  if(!form)return <section className="local-menu-admin"><h2>CARTA DEL LOCAL</h2><p role="status">{message||'Cargando la carta…'}</p></section>;
  const document=form.document;

  const images=document.format==='images'?(document.images||[]):[];
  const actionsDisabled=busy||uploading||form.revision!==data.revision;
  return <section className="local-menu-admin task-workspace" aria-labelledby="carta-admin-title">
    <header className="task-heading">
      <div><p className="eyebrow">QR de las mesas</p><h2 id="carta-admin-title">Carta del local</h2>
        <p>Ordena las páginas que ven tus clientes al escanear el QR.</p></div>
      <a href="/carta" target="_blank" rel="noreferrer">Ver carta pública ↗</a>
    </header>
    <CartaImageEditor images={images} disabled={busy||uploading} onUploading={setUploading} onChange={next=>change({...document,format:'images',images:next})}/>
    <div className="task-publish">
      <h3>Publicación</h3>
      <p>{dirty?'Tienes cambios sin guardar.':'No hay cambios sin guardar.'} El QR sigue mostrando la carta actual hasta que publiques.</p>
      {!confirm&&<div className="local-menu-actions"><button type="button" disabled={actionsDisabled||!dirty} onClick={()=>save(false)}>Guardar borrador</button>
        <button className="local-menu-button" type="button" disabled={actionsDisabled||!images.length} onClick={()=>setConfirm(true)}>Publicar carta</button></div>}
      {confirm&&<div className="local-menu-confirm" role="group" aria-label="Confirmar publicación de la carta"><p>¿Publicar {images.length===1?'esta página':`estas ${images.length} páginas`} en el QR de las mesas?</p>
        <div className="local-menu-actions"><button className="local-menu-button" type="button" disabled={actionsDisabled} onClick={()=>save(true)}>Confirmar publicación</button><button type="button" disabled={busy} onClick={()=>setConfirm(false)}>Volver a editar</button></div></div>}
    </div>
    <p role="status">{message}</p>
    {form.revision!==data.revision&&<div className="local-menu-confirm"><p>Hay una versión más reciente. Tu borrador sigue aquí.</p><button type="button" disabled={busy||uploading} onClick={()=>{setForm({revision:data.revision,document:data.document});setDirty(false);try{localStorage.removeItem(draftKey);}catch{}setConfirm(false);}}>Descartar mi borrador y cargar esa versión</button></div>}
    <details className="task-history"><summary>Historial de la carta</summary>
      <p>Recuperar una versión la copia al borrador. No la publica.</p>
      <button type="button" disabled={busy||uploading} onClick={refresh}>Actualizar historial</button>
      {(data.versions||[]).length?<ul>{data.versions.map(v=><li key={v.revision}>Versión {v.revision} · {v.action==='publish'?'Publicada':'Borrador'} · {new Intl.DateTimeFormat('es-CL',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Santiago'}).format(new Date(v.created_at))}<button type="button" disabled={busy||uploading} onClick={()=>{if(dirty){setMessage('Guarda tu borrador antes de recuperar otra versión.');return;}change(v.snapshot);setMessage('Versión recuperada como borrador.');}}>Usar como borrador</button></li>)}</ul>:<p>Aún no hay versiones guardadas.</p>}
    </details>
  </section>;
}
