import {lazy,Suspense,useState} from 'react'
const TablasAnalisis=lazy(()=>import('./TablasAnalisis'))
import FiltrosEvolutivo, {useEvolutivoFiltrado} from './FiltrosEvolutivo'
import {GRUPOS,formatear,esNumero} from './Evolutivo'
import './HistoricoEvolutivo.css'
function promedio(filas,k){const v=filas.filter(f=>esNumero(f[k])).map(f=>Number(f[k]));return v.length?v.reduce((a,b)=>a+b,0)/v.length:null}
export default function HistoricoEvolutivo({onVolver}) {
  const estado=useEvolutivoFiltrado()
  const [mostrarAnalisis,setMostrarAnalisis]=useState(false)
  const {cargando,error,actualizar}=estado
  const filas=[...estado.filas].sort((a,b)=>a.fecha.localeCompare(b.fecha))
  const variosAnios=new Set(filas.map(f=>f.fecha.slice(0,4))).size>1
  return <div className="hist-evo-contenedor"><div className="hist-evo-encabezado"><div><h1>Histórico Evolutivo</h1><p>Consulta los resultados guardados por fecha y filtros.</p></div><button className="hist-evo-boton" onClick={onVolver}>Volver al Evolutivo</button></div>
    <FiltrosEvolutivo {...estado}/>
    {cargando&&<div className="hist-evo-mensaje" role="status">Consultando histórico…</div>}
    {error&&<div className="hist-evo-mensaje hist-evo-error" role="alert">{error} <button className="hist-evo-boton" onClick={()=>actualizar()}>Reintentar</button></div>}
    {!cargando&&!error&&!filas.length&&<div className="hist-evo-mensaje">No hay fechas guardadas para estos filtros.</div>}
    {!cargando&&!error&&filas.length>0&&<div className="hist-evo-tabla-contenedor"><table className="hist-evo-tabla"><thead><tr><th className="hist-evo-indicador">Fecha</th>{filas.map(f=><th key={f.fecha} className="hist-evo-fecha" title={f.fecha}>{f.fecha.slice(8,10)}/{f.fecha.slice(5,7)}{variosAnios?`/${f.fecha.slice(0,4)}`:''}</th>)}<th className="hist-evo-promedio">Promedio</th></tr></thead>{GRUPOS.filter(g=>g.id!=='coordenadas').map((g,i)=><tbody key={g.id}>{i>0&&<tr className="hist-evo-separador"><td colSpan={filas.length+2}/></tr>}{g.indicadores.map(([k,n,f])=><tr key={k}><th scope="row" className="hist-evo-indicador">{n}</th>{filas.map(d=><td key={d.fecha}>{formatear(d[k],f)}</td>)}<td className="hist-evo-promedio">{formatear(promedio(filas,k),f)}</td></tr>)}</tbody>)}</table></div>}
    {!cargando&&!error&&<section style={{marginTop:24}}><button className="hist-evo-boton" onClick={()=>setMostrarAnalisis(v=>!v)}>{mostrarAnalisis?'Ocultar tablas de análisis':'Ver tablas de análisis'}</button>{mostrarAnalisis&&<Suspense fallback={<p>Cargando módulo de análisis…</p>}><TablasAnalisis filas={filas}/></Suspense>}</section>}
  </div>
}
