const sections = [
  ['En el local', ['local-menu']],
  ['Catálogo y ventas', ['restaurant-menus','meal-library-recipes','family-products','orders','subscriptions']],
  ['Administración', ['web-content','parameters','operations']]
];

export function BackofficeNavigation({items,legacy,current,onSelect}) {
  const groups = sections.map(([name,ids])=>[name,ids.map(id=>items.find(item=>item.id===id)).filter(Boolean)]).filter(([,list])=>list.length);
  const previous = legacy.find(item=>item.id===current);
  function button({id,label,Icon}) {
    return <button key={id} type="button" aria-current={current===id?'page':undefined}
      className={'backoffice-module-button'+(current===id?' is-active':'')} onClick={()=>onSelect(id)}>
      <Icon size={18} aria-hidden="true"/><span><strong>{label}</strong></span>
    </button>;
  }
  return <nav className="backoffice-module-nav task-nav" aria-label="Secciones del backoffice">
    <label className="task-nav-picker">Ir a sección
      <select value={current} onChange={e=>onSelect(e.target.value)}>
        {previous&&<option value={current} disabled>{previous.label}</option>}
        {groups.map(([name,list])=><optgroup key={name} label={name}>{list.map(({id,label})=><option key={id} value={id}>{label}</option>)}</optgroup>)}
      </select>
    </label>
    <div className="task-nav-desktop">
      {groups.map(([name,list])=><div key={name} className="task-nav-group" role="group" aria-label={name}>
        <p aria-hidden="true">{name}</p>{list.map(button)}
      </div>)}
    </div>
    {legacy.length>0&&<details className="backoffice-legacy-modules" open={Boolean(previous)}>
      <summary>Paneles anteriores</summary><div className="task-nav-group">{legacy.map(button)}</div>
    </details>}
  </nav>;
}

export function BackofficeAppearance({value,onChange}) {
  return <details className="task-appearance"><summary>Probar apariencia del panel</summary>
    <p>La vista previa solo cambia tu panel, no el sitio público.</p>
    <label>Acento<select value={value.accent} onChange={e=>onChange({...value,accent:e.target.value})}>
      <option value="default">Original</option><option value="plum">Ciruela</option></select></label>
    <label>Tipografía<select value={value.font} onChange={e=>onChange({...value,font:e.target.value})}>
      <option value="default">Original</option><option value="system">Sistema</option></select></label>
    <button type="button" onClick={()=>onChange({accent:'default',font:'default'})}>Restaurar apariencia original</button>
  </details>;
}
