import {useState} from 'react';
import {ArrowUpRight,Copy,Download,QrCode} from 'lucide-react';
import {dishCsv,dishLink,dishSlug} from '../lib/dish-links.js';
import './dish-link-controls.css';
export function DishLink({kind,id,available}){
  const [feedback,setFeedback]=useState('');
  const url=dishLink(kind,id);
  if(!url)return <p>Guarda el plato para obtener su enlace permanente.</p>;
  async function copy(){
    try{await navigator.clipboard.writeText(url);setFeedback('Enlace copiado.');}
    catch{setFeedback('No se pudo copiar. Abre el enlace y copia la dirección desde el navegador.');}
  }
  return <section className="dish-qr-link" aria-label="Enlace para QR">
    <div className="dish-qr-heading"><QrCode size={18} aria-hidden="true"/><strong>Enlace para QR</strong></div>
    <p>Usa este enlace permanente para crear el QR del plato.</p>
    <div className="dish-qr-actions">
      <button type="button" onClick={copy}><Copy size={16} aria-hidden="true"/> Copiar enlace</button>
      <a href={url} target="_blank" rel="noopener noreferrer">Abrir ficha pública <ArrowUpRight size={16} aria-hidden="true"/></a>
    </div>
    {available===false&&<small>El plato todavía no está disponible en la tienda.</small>}
    <details className="dish-qr-details">
      <summary>Ver dirección y slug</summary>
      <div><small>Dirección</small><code>{url}</code><small>Slug</small><code>{dishSlug(kind,id)}</code></div>
    </details>
    <span role="status">{feedback}</span>
  </section>;
}
export function DishLinkDownloads({loadRows}){
  const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState('');
  async function download(format){
    setBusy(true);setFeedback('');
    try{
      const rows=await loadRows();
      const data=format==='xlsx'?(await import('../lib/dish-link-workbook.js')).dishWorkbook(rows):dishCsv(rows);
      const mime=format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv;charset=utf-8';
      const objectUrl=URL.createObjectURL(new Blob([data],{type:mime}));
      const anchor=document.createElement('a');anchor.href=objectUrl;anchor.download=`fullness-enlaces-platos.${format}`;
      document.body.append(anchor);anchor.click();anchor.remove();
      setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
      setFeedback(`Descarga lista: ${rows.length-1} platos.`);
    }catch(error){setFeedback(error.message||'No pudimos descargar los enlaces. Intenta nuevamente.');}
    finally{setBusy(false);}
  }
  return <details className="dish-qr-downloads"><summary><Download size={17} aria-hidden="true"/> Descargar enlaces</summary>
    <p>Incluye Arma tu Mix y familiares, sin aplicar los filtros del listado.</p>
    <div><button type="button" className="google-button" disabled={busy} onClick={()=>download('xlsx')}>Excel (.xlsx)</button>
      <button type="button" className="google-button" disabled={busy} onClick={()=>download('csv')}>CSV</button></div>
    <span role="status">{busy?'Preparando descarga…':feedback}</span>
  </details>;
}
