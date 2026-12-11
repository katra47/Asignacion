import {useEffect,useRef,useState} from 'react'
import {leerFiltros,guardarFiltros,leerHistoricoFiltrado} from '../api'
import './FiltrosEvolutivo.css'
let cache=null
export function limpiarCacheEvolutivo(){cache=null}
const lista=v=>Array.isArray(v)?v:v?[v]:[]
export function useEvolutivoFiltrado(){
 const [config,setConfig]=useState(cache?.config??null),[filas,setFilas]=useState(cache?.filas??[]),[ultimaFecha,setUltimaFecha]=useState(cache?.ultimaFecha??null),[cargando,setCargando]=useState(!cache),[error,setError]=useState(''),[aviso,setAviso]=useState(cache?.aviso??'')
 const peticion=useRef(0)
 async function actualizar(cambio,silencioso=false){
  const id=++peticion.current
  if(!silencioso)setCargando(true)
  setError('')
  try{
   const r=cambio?await guardarFiltros(cambio):await leerFiltros()
   const regiones=r.regiones.filter(x=>x.valor.startsWith('id:'))
   const nueva={...r,regiones,filtros:{region:lista(r.filtros.region).filter(v=>regiones.some(x=>x.valor===v)),tipoTrabajo:lista(r.filtros.tipoTrabajo)}}
   const respuesta=await leerHistoricoFiltrado(nueva.filtros)
   if(id!==peticion.current)return
   const nota=respuesta.fechasSinBase?.length?'Para combinar filtros, reprocesa las fechas anteriores: '+respuesta.fechasSinBase.join(', '):''
   cache={config:nueva,filas:respuesta.filas,ultimaFecha:respuesta.ultimaFecha,aviso:nota}
   setConfig(nueva);setFilas(respuesta.filas);setUltimaFecha(respuesta.ultimaFecha);setAviso(nota)
  }catch(e){if(id===peticion.current)setError(e.message)}finally{if(id===peticion.current)setCargando(false)}
 }
 useEffect(()=>{actualizar(undefined,Boolean(cache))},[])
 return {config,filas,ultimaFecha,cargando,error,aviso,actualizar}
}
function Multi({titulo,opciones,valor,onChange,disabled,todos}){
 const seleccion=lista(valor)
 return <div className="evo-multi"><strong>{titulo}</strong><details><summary>{seleccion.length?opciones.filter(o=>seleccion.includes(o.valor)).map(o=>o.nombre).join(', '):todos}</summary><div className="evo-multi-list"><label><input type="checkbox" disabled={disabled} checked={!seleccion.length} onChange={()=>onChange([])}/>{todos}</label>{opciones.map(o=><label key={o.valor}><input type="checkbox" disabled={disabled} checked={seleccion.includes(o.valor)} onChange={e=>onChange(e.target.checked?[...seleccion,o.valor]:seleccion.filter(v=>v!==o.valor))}/>{o.nombre}</label>)}</div></details></div>
}
export default function FiltrosEvolutivo({config,cargando,actualizar,aviso}){
 const [draft,setDraft]=useState(null)
 useEffect(()=>{setDraft(null)},[config])
 if(!config)return null
 const f=draft||config.filtros
 return <div className="evo-filtros">
 <Multi titulo="ID de región" opciones={config.regiones} valor={f.region} todos="Todas las regiones" disabled={cargando} onChange={v=>setDraft({...f,region:v})}/>
 <Multi titulo="Tipo de trabajo" opciones={config.tipos} valor={f.tipoTrabajo} todos="Todos los tipos de trabajo" disabled={cargando} onChange={v=>setDraft({...f,tipoTrabajo:v})}/>
 <button type="button" disabled={cargando} onClick={()=>actualizar(draft||undefined)}>Actualizar filtros</button>
 <small>Selecciona varias opciones y pulsa Actualizar filtros. Sin selección se incluyen todas. Configuración compartida entre usuarios.</small>
 {aviso&&<small role="status" className="evo-filtro-aviso">{aviso}</small>}
 </div>
}
