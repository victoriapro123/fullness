import {useEffect,useState} from 'react';
import {MENU_SECTIONS,moneyClp} from '../lib/local-menu.js';
import {CartaImageGallery} from './local-menu-images.jsx';
import './local-menu.css';
import './carta-reader.css';

export function LocalMenuContent({data}) {
  if (data?.format === 'images') return <div id="carta-contenido"><CartaImageGallery images={data.images}/></div>;
  const {items=[],mealpreps=[]}=data||{};
  return <>
    <nav className="local-menu-nav" aria-label="Secciones de la carta">{MENU_SECTIONS.map(([id,title])=><a href={`#carta-${id}`} key={id}>{title}</a>)}</nav>
    <div className="local-menu-sections" id="carta-contenido">
      {MENU_SECTIONS.map(([id,title])=>{
        const rows=id==='lunch'?items.filter(r=>r.lunchSlot).sort((a,b)=>a.lunchSlot-b.lunchSlot):id==='mealpreps'?mealpreps:items.filter(r=>r.section===id);
        return <section className="local-menu-section" id={`carta-${id}`} key={id} aria-labelledby={`carta-title-${id}`}>
          <div className="local-menu-section-heading"><p className="eyebrow">{id==='lunch'?'SELECCIÓN DEL LOCAL':id==='mealpreps'?'PARA TU SEMANA':'PREPARADO CON CUIDADO'}</p><h2 id={`carta-title-${id}`}>{title}</h2><span className="local-menu-rule" aria-hidden="true"/></div>
          {id==='lunch'&&rows.length>0&&<div className="local-menu-lunch"><strong>{moneyClp(data.lunchPrice)}</strong><p>{data.lunchDescription}</p><small>El precio corresponde al menú completo, no a cada plato para llevar.</small></div>}
          {id==='individuales'&&rows.length>0&&<p className="local-menu-note">Preparaciones para llevar del local. Sus precios no corresponden al menú completo Fullness Lunch.</p>}
          {id==='mealpreps'&&<p className="local-menu-note">Los mealpreps normales se eligen dentro de un plan; no se compran individualmente. Los familiares se venden aparte. La disponibilidad y el precio online se verifican en la tienda.</p>}
          {rows.length?<div className="local-menu-products">{rows.map(row=><article className="local-menu-product" key={row.id}>
            <div>{id==='lunch'&&<span className="local-menu-position">OPCIÓN {row.lunchSlot}</span>}<h3>{row.name}</h3>{row.description&&<p>{row.description}</p>}</div>
            {id!=='lunch'&&id!=='mealpreps'&&<strong className="local-menu-price">{moneyClp(row.price)}</strong>}
          </article>)}</div>:<p className="local-menu-empty">No hay productos con disponibilidad confirmada en esta sección. Consulta al equipo del local.</p>}
          {id==='mealpreps'&&<a className="local-menu-button" href="/tienda">VER PLANES Y FAMILIARES <span aria-hidden="true">↗</span></a>}
        </section>;
      })}
    </div>
  </>;
}

function CartaSections({data}) {
  const {items=[],mealpreps=[]}=data;
  return <div className="carta-type-menu">{MENU_SECTIONS.map(([id,title])=>{
    const rows=id==='lunch'?items.filter(r=>r.lunchSlot).sort((a,b)=>a.lunchSlot-b.lunchSlot):id==='mealpreps'?mealpreps:items.filter(r=>r.section===id);
    if(!rows.length)return null;
    return <section key={id}><h2>{title}</h2>
      {id==='lunch'&&<p><strong>{moneyClp(data.lunchPrice)}</strong> · {data.lunchDescription}</p>}
      {rows.map(row=><article key={row.id}>
        <h3>{row.name}</h3>{id!=='lunch'&&id!=='mealpreps'&&row.price>0&&<strong>{moneyClp(row.price)}</strong>}
        {row.description&&<p>{row.description}</p>}
      </article>)}
    </section>;
  })}</div>;
}

export function LocalMenuPage({loadMenu=fetchLocalMenu}) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{
    const theme=document.querySelector('meta[name="theme-color"]'),before=theme?.content;
    if(theme)theme.content=getComputedStyle(document.documentElement).getPropertyValue('--fullness-dark').trim();
    return ()=>{if(theme)theme.content=before;};
  },[]);
  useEffect(()=>{const controller=new AbortController();let alive=true,sequence=0;const refresh=()=>{const current=++sequence;loadMenu(controller.signal).then(d=>{if(alive&&current===sequence){setData(d);setError('');}}).catch(e=>{if(alive&&current===sequence&&e.name!=='AbortError')setError(e.message);});};const visible=()=>{if(document.visibilityState==='visible')refresh();};setError('');refresh();const timer=window.setInterval(visible,45000);document.addEventListener('visibilitychange',visible);return()=>{alive=false;controller.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',visible);};},[loadMenu,retry]);
  const hasImages=data?.format==='images';
  const available=data?.published && (hasImages?data.images?.length:(data.items?.length||data.mealpreps?.length));
  return <main className="carta-reader" aria-labelledby="carta-title">
    <h1 id="carta-title" className="visually-hidden">Carta del local · Fullness Lab</h1>
    {error&&!data?<div className="carta-reader-state" role="alert"><p>No pudimos abrir la carta.</p><button type="button" onClick={()=>setRetry(n=>n+1)}>Volver a intentar</button></div>
      :!data?<p className="carta-reader-state" role="status">Cargando la carta…</p>
      :!available?<p className="carta-reader-state">Por ahora no hay una carta publicada.</p>
      :hasImages?<CartaImageGallery images={data.images} large/>
      :<CartaSections data={data}/>}
  </main>;
}
async function fetchLocalMenu(signal) {const response=await fetch('/api/commerce/local-menu',{cache:'no-store',signal});const payload=await response.json();if(!response.ok)throw Error(payload.error||'No pudimos cargar la carta.');return payload.data;}
