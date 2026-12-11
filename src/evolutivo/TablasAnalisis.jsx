import {useEffect,useState} from 'react'
import * as XLSX from 'xlsx'
import {GRUPOS,esNumero,formatear} from './Evolutivo'
import {leerTablasAnalisis,guardarTablaAnalisis,eliminarTablaAnalisis} from '../api'
import './TablasAnalisis.css'

const indicadores=GRUPOS.filter(g=>g.id!=='coordenadas').flatMap(g=>g.indicadores)
const catalogo=Object.fromEntries(indicadores.map(i=>[i[0],i]))
const inicial=()=>({id:crypto.randomUUID(),nombre:'Comparativo de asignaciones',claves:['totalAsignados','totalRegistrados','totalOperar','porcentajeAsignacion'],periodo:'all',desde:'',hasta:'',orientacion:'columns',promedio:true,variacion:false,grafico:'line',calculos:[]})
const storage='asignacion.tablasAnalisis.v1'
const local=()=>{try{return JSON.parse(localStorage.getItem(storage)||'[]')}catch{return []}}
const fecha=f=>f.slice(8,10)+'/'+f.slice(5,7)+'/'+f.slice(0,4)
const promedio=vs=>{const n=vs.filter(esNumero).map(Number);return n.length?n.reduce((a,b)=>a+b,0)/n.length:null}
function fechas(filas,t){
 if(t.periodo==='custom')return filas.filter(f=>(!t.desde||f.fecha>=t.desde)&&(!t.hasta||f.fecha<=t.hasta))
 if(t.periodo==='all'||!filas.length)return filas
 const d=new Date(filas.at(-1).fecha+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-Number(t.periodo)+1)
 return filas.filter(f=>f.fecha>=d.toISOString().slice(0,10))
}
function calcular(f,c){
 if(!esNumero(f[c.a])||!esNumero(f[c.b]))return null
 const a=Number(f[c.a]),b=Number(f[c.b])
 return c.op==='+'?a+b:c.op==='-'?a-b:b===0?null:a/b
}
function series(t,fs){
 return [...t.claves.filter(k=>catalogo[k]).map(k=>({id:k,nombre:catalogo[k][1],formato:catalogo[k][2],valores:fs.map(f=>f[k])})),...(t.calculos||[]).map(c=>({id:c.id,nombre:c.nombre,formato:c.op==='%'?'porcentaje':'decimal',valores:fs.map(f=>calcular(f,c))}))]
}
function matriz(t,fs,ss){
 const filas=ss.map(s=>{const vals=s.valores.map(v=>esNumero(v)?Number(v):null);const out=[s.nombre,...vals.map(v=>s.formato==='porcentaje'&&v!==null?v*100:v)];if(t.promedio){const p=promedio(vals);out.push(p===null?null:s.formato==='porcentaje'?p*100:p)}if(t.variacion){const a=vals[0],b=vals.at(-1);out.push(a===null||b===null||a===undefined||b===undefined?null:(b-a)*(s.formato==='porcentaje'?100:1))}return out})
 const m=[['Indicador',...fs.map(f=>fecha(f.fecha)),...(t.promedio?['Promedio']:[]),...(t.variacion?['Variación']:[])],...filas.map((r,i)=>[r[0]+(ss[i].formato==='porcentaje'?' (%)':''),...r.slice(1)])]
 return t.orientacion==='rows'?m[0].map((_,i)=>m.map(r=>r[i])):m
}
function Grafico({s,fs,tipo}){
 const vs=s.valores.map(v=>esNumero(v)?Number(v):null);const nums=vs.filter(v=>v!==null);if(!nums.length)return null
 const min=Math.min(0,...nums),max=Math.max(0,...nums),span=max-min||1,w=Math.max(320,fs.length*52+60),x=i=>45+(i+.5)*(w-60)/fs.length,y=v=>15+(max-v)/span*120
 return <div className="ta-chart"><strong>{s.nombre}</strong><div className="ta-scroll"><svg width={w} height="175" viewBox={'0 0 '+w+' 175'} role="img" aria-label={s.nombre}><line x1="40" x2={w-10} y1={y(0)} y2={y(0)} stroke="#94a3b8"/>{vs.map((v,i)=><g key={fs[i].fecha}>{v!==null&&(tipo==='bar'?<rect x={x(i)-12} y={Math.min(y(v),y(0))} width="24" height={Math.abs(y(v)-y(0))} fill="#0086bc"><title>{formatear(v,s.formato)}</title></rect>:<>{i>0&&vs[i-1]!==null&&<line x1={x(i-1)} y1={y(vs[i-1])} x2={x(i)} y2={y(v)} stroke="#0086bc" strokeWidth="2"/>}<circle cx={x(i)} cy={y(v)} r="4" fill="#0086bc"><title>{formatear(v,s.formato)}</title></circle></>)}<text x={x(i)} y="154" fontSize="10" textAnchor="middle">{fs[i].fecha.slice(8,10)}/{fs[i].fecha.slice(5,7)}</text></g>)}<text x="2" y="13" fontSize="10">{formatear(max,s.formato)}</text><text x="2" y="143" fontSize="10">{formatear(min,s.formato)}</text></svg></div></div>
}
export default function TablasAnalisis({filas}){
 const [tablas,setTablas]=useState(local),[modo,setModo]=useState('cargando'),[activo,setActivo]=useState(''),[draft,setDraft]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{let vivo=true;leerTablasAnalisis().then(r=>{if(vivo){setTablas(r.tablas||[]);setModo('shared')}}).catch(e=>{if(vivo){setModo(e.message.includes('Acción desconocida')?'local':'error');setError(e.message.includes('Acción desconocida')?'Configuración local hasta actualizar Apps Script.':e.message)}});return()=>{vivo=false}},[])
 const t=tablas.find(x=>x.id===activo)||tablas[0],fs=t?fechas(filas,t):[],ss=t?series(t,fs):[]
 async function guardar(n){setBusy(true);setError('');try{if(modo==='shared'){const r=await guardarTablaAnalisis(n);setTablas(r.tablas)}else if(modo==='local'){const next=[...tablas.filter(x=>x.id!==n.id),n];localStorage.setItem(storage,JSON.stringify(next));setTablas(next)}setActivo(n.id);setDraft(null)}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function borrar(){if(!t||!window.confirm('¿Eliminar esta tabla de análisis?'))return;setBusy(true);try{if(modo==='shared'){const r=await eliminarTablaAnalisis(t.id);setTablas(r.tablas)}else{const next=tablas.filter(x=>x.id!==t.id);localStorage.setItem(storage,JSON.stringify(next));setTablas(next)}setActivo('')}catch(e){setError(e.message)}finally{setBusy(false)}}
 const cambiar=(k,v)=>setDraft(d=>({...d,[k]:v}))
 const editable=!busy&&(modo==='shared'||modo==='local')
 const exportar=()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(matriz(t,fs,ss)),'Análisis');XLSX.writeFile(wb,(t.nombre.replace(/[^\p{L}\p{N} _-]/gu,'')||'Analisis')+'.xlsx')}
 const celdas=s=>{const v=s.valores;const delta=v.length&&esNumero(v[0])&&esNumero(v.at(-1))?Number(v.at(-1))-Number(v[0]):null;return [...v.map(x=>formatear(x,s.formato)),...(t.promedio?[formatear(promedio(v),s.formato)]:[]),...(t.variacion?[s.formato==='porcentaje'&&delta!==null?(delta*100).toFixed(2)+' pp':formatear(delta,s.formato)]:[])]}
 const encabezados=[...fs.map(f=>fecha(f.fecha)),...(t?.promedio?['Promedio']:[]),...(t?.variacion?['Variación']:[])]
 return <section className="ta-panel"><div className="ta-top"><div><h2>Tablas de análisis</h2><p>Indicadores vinculados al histórico y sus filtros. {modo==='shared'?'Configuración compartida.':modo==='local'?'Configuración en este navegador.':''}</p></div><button className="ta-primary" disabled={!editable} onClick={()=>setDraft(inicial())}>+ Nueva tabla</button></div>
 {error&&<p role="status" className="ta-alert">{error}</p>}{modo==='cargando'&&<p>Cargando configuraciones…</p>}
 <div className="ta-tabs">{tablas.map(x=><button key={x.id} className={t?.id===x.id?'ta-active':''} onClick={()=>{setActivo(x.id);setDraft(null)}}>{x.nombre}</button>)}</div>
 {draft&&<form className="ta-editor" onSubmit={e=>{e.preventDefault();guardar({...draft,nombre:draft.nombre.trim()})}}><h3>Configurar tabla</h3><label>Nombre<input required maxLength="100" value={draft.nombre} onChange={e=>cambiar('nombre',e.target.value)}/></label><div className="ta-options"><label>Periodo<select value={draft.periodo} onChange={e=>cambiar('periodo',e.target.value)}>{[['all','Todas las fechas'],['7','Últimos 7 días'],['15','Últimos 15 días'],['30','Últimos 30 días'],['custom','Rango personalizado']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label>Distribución<select value={draft.orientacion} onChange={e=>cambiar('orientacion',e.target.value)}><option value="columns">Fechas en columnas</option><option value="rows">Fechas en filas</option></select></label><label>Gráfico<select value={draft.grafico} onChange={e=>cambiar('grafico',e.target.value)}><option value="none">Sin gráfico</option><option value="line">Líneas</option><option value="bar">Barras</option></select></label></div>
 {draft.periodo==='custom'&&<div className="ta-options"><label>Desde<input type="date" value={draft.desde} onChange={e=>cambiar('desde',e.target.value)}/></label><label>Hasta<input type="date" min={draft.desde} value={draft.hasta} onChange={e=>cambiar('hasta',e.target.value)}/></label></div>}
 <h4>Indicadores</h4><div className="ta-checks">{indicadores.map(([k,n])=><label key={k}><input type="checkbox" checked={draft.claves.includes(k)} onChange={e=>cambiar('claves',e.target.checked?[...draft.claves,k]:draft.claves.filter(v=>v!==k))}/>{n}</label>)}</div>
 <div className="ta-order">{draft.claves.map((k,i)=><div key={k}>{catalogo[k]?.[1]} <button type="button" disabled={i===0} onClick={()=>{const a=[...draft.claves];[a[i-1],a[i]]=[a[i],a[i-1]];cambiar('claves',a)}}>↑</button><button type="button" disabled={i===draft.claves.length-1} onClick={()=>{const a=[...draft.claves];[a[i+1],a[i]]=[a[i],a[i+1]];cambiar('claves',a)}}>↓</button></div>)}</div>
 <h4>Cálculos personalizados</h4>{(draft.calculos||[]).map((c,i)=><div key={c.id} className="ta-options"><input aria-label="Nombre del cálculo" required value={c.nombre} onChange={e=>cambiar('calculos',draft.calculos.map((x,j)=>j===i?{...x,nombre:e.target.value}:x))}/>{['a','op','b'].map(k=><select key={k} aria-label={k==='op'?'Operación':'Indicador '+k} value={c[k]} onChange={e=>cambiar('calculos',draft.calculos.map((x,j)=>j===i?{...x,[k]:e.target.value}:x))}>{(k==='op'?[['+','Suma'],['-','Resta'],['%','Porcentaje A/B']]:indicadores).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>)}<button type="button" onClick={()=>cambiar('calculos',draft.calculos.filter(x=>x.id!==c.id))}>Quitar</button></div>)}<button type="button" onClick={()=>cambiar('calculos',[...(draft.calculos||[]),{id:crypto.randomUUID(),nombre:'Nuevo cálculo',a:'totalAsignados',b:'totalOperar',op:'%'}])}>+ Agregar cálculo</button>
 <div className="ta-options"><label><input type="checkbox" checked={draft.promedio} onChange={e=>cambiar('promedio',e.target.checked)}/> Mostrar promedio</label><label><input type="checkbox" checked={draft.variacion} onChange={e=>cambiar('variacion',e.target.checked)}/> Variación primera a última fecha</label></div><div className="ta-actions"><button type="submit" className="ta-primary" disabled={!editable||!draft.nombre.trim()||(!draft.claves.length&&!draft.calculos?.length)}>Guardar tabla</button><button type="button" onClick={()=>setDraft(null)}>Cancelar</button></div></form>}
 {!t&&!draft&&<p>Crea una tabla para comenzar a analizar el histórico.</p>}
 {t&&<><div className="ta-top"><h3>{t.nombre}</h3><div className="ta-actions"><button disabled={!editable} onClick={()=>setDraft(structuredClone(t))}>Editar tabla</button><button disabled={!editable} onClick={()=>setDraft({...structuredClone(t),id:crypto.randomUUID(),nombre:t.nombre+' (copia)'})}>Duplicar</button><button disabled={!fs.length} onClick={exportar}>Descargar Excel</button><button disabled={!editable} onClick={borrar} className="ta-danger">Eliminar</button></div></div>{!fs.length?<p>No hay fechas en el periodo seleccionado.</p>:<><div className="ta-scroll"><table><thead><tr><th>{t.orientacion==='rows'?'Fecha':'Indicador'}</th>{(t.orientacion==='rows'?ss.map(s=>s.nombre):encabezados).map((n,i)=><th key={i}>{n}</th>)}</tr></thead><tbody>{(t.orientacion==='rows'?encabezados.map((n,i)=>[n,...ss.map(s=>celdas(s)[i])]):ss.map(s=>[s.nombre,...celdas(s)])).map((r,i)=><tr key={i}><th scope="row">{r[0]}</th>{r.slice(1).map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>{t.grafico!=='none'&&<div className="ta-charts">{ss.map(s=><Grafico key={s.id} s={s} fs={fs} tipo={t.grafico}/>)}</div>}</>}</>}
 </section>
}
