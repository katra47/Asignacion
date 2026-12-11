import FiltrosEvolutivo, { useEvolutivoFiltrado } from './FiltrosEvolutivo'
import './Evolutivo.css'

export const GRUPOS = [
  {id:'localidades', indicadores:[['locSinAsignacion','Localidades Registradas 100% Sin Asignación'],['clientesSinAsignacion','Clientes Registrados 100% Sin Asignación'],['locParciales','Localidades Registradas Asignadas Parciales'],['registradosParciales','Clientes Registrados Parciales'],['asignadosParciales','Clientes Asignados Parciales'],['porcentajeParcial','% de Asignación Parcial','porcentaje'],['locCompletas','Localidades Asignadas 100%'],['asignadosCompletos','Clientes Asignados 100%']]},
  {id:'totales', indicadores:[['totalAsignados','Total Clientes Asignados'],['totalRegistrados','Total Clientes Registrados'],['totalOperar','Total Clientes a Operar'],['porcentajeAsignacion','% de Asignación','porcentaje']]},
  {id:'coordenadas', indicadores:[['asignadasSinCoordenadasValidas','Órdenes Asignadas Sin Coordenadas Válidas'],['asignadasConCoordenadasValidas','Órdenes Asignadas Con Coordenadas Válidas'],['registradasSinCoordenadasValidas','Órdenes Registradas Sin Coordenadas Válidas'],['registradasConCoordenadasValidas','Órdenes Registradas Con Coordenadas Válidas'],['totalPrimerosCortesSinCoordenadasValidas','Total Órdenes Sin Coordenadas Válidas'],['totalPrimerosCortesConCoordenadasValidas','Total Órdenes Con Coordenadas Válidas']]},
  {id:'promedios', indicadores:[['promedioCompleta','Clientes por Localidad Asignadas 100%','decimal'],['promedioAsignadoParcial','Promedio Clientes Asignados Parciales','decimal'],['promedioRegistradoParcial','Promedio Clientes Registrados Parciales','decimal'],['promedioSinAsignacion','Promedio Clientes Localidades Sin Asignación','decimal'],['locSinAsignacion10','Localidades Sin Asignación ≥ 10 Clientes'],['clientesSinAsignacion10','Clientes Registrados Sin Asignación ≥ 10'],['locBajaAsignacion','Localidades con Asignación menor al 50%'],['registradosBaja','Clientes Registrados Baja Asignación'],['asignadosBaja','Clientes Asignados Baja Asignación'],['totalUT','Total UT'],['utConAsignacion','UT Con Asignación'],['utSinAsignacion','UT Sin Asignación'],['totalAsignadoUT','Total Asignado UT'],['ordenesAsignadasPorUT','Órdenes Asignadas por UT','decimal']]}
]
export const esNumero = v => v!==null && v!==undefined && String(v).trim()!=='' && Number.isFinite(Number(v))
export function formatear(v,f='entero') {
  if(!esNumero(v)) return '—'
  const n=Number(v)
  if(f==='porcentaje') return `${(n*100).toFixed(2)}%`
  return n.toLocaleString('en-US',{minimumFractionDigits:f==='decimal'?2:0,maximumFractionDigits:2})
}
function Grafico({titulo,datos,formato='entero'}) {
  const max=Math.max(0,...datos.map(d=>esNumero(d[1])?Number(d[1]):0))
  const escala=max>0?10**Math.floor(Math.log10(max)):1
  const limite=formato==='porcentaje'?1:Math.max(escala,Math.ceil(max/escala)*escala)
  return <article className="evo-grafico"><h3>{titulo}</h3><svg className="evo-grafico-svg" viewBox="0 0 320 220" role="img" aria-label={titulo}>
    {[0,1,2,3,4].map(i=><g key={i}><line x1="50" x2="310" y1={175-i*37.5} y2={175-i*37.5} stroke="#d5dde3" strokeDasharray="4 3"/><text x="44" y={179-i*37.5} textAnchor="end" fontSize="10" fill="#64748b">{formato==='porcentaje'?`${i*25}%`:Number((limite*i/4).toFixed(2))}</text></g>)}
    {datos.map(([nombre,v,color],i)=>{const x=50+(i+.5)*260/datos.length;const h=esNumero(v)?Math.max(0,Number(v)*150/limite):0;return <g key={nombre}>{esNumero(v)&&<rect x={x-36} y={175-h} width="72" height={h} rx="4" fill={color}/>}<text x={x} y={168-h} textAnchor="middle" fontSize="11" fill="#334155">{formatear(v,formato)}</text><text x={x} y="193" textAnchor="middle" fontSize="10" fill="#64748b">{nombre}</text></g>})}
  </svg></article>
}
function Graficos({datos:d}) {
  const a='#163f54',b='#0086bc',r='#e4474f',v='#399768'
  return <div className="evo-graficos"><h2>Resumen gráfico</h2><div className="evo-graficos-grid">
    <Grafico titulo="Porcentajes de asignación" formato="porcentaje" datos={[["Parcial",d.porcentajeParcial,a],["General",d.porcentajeAsignacion,b]]}/>
    <Grafico titulo="Clientes asignados y total asignado UT" datos={[["Asignados",d.totalAsignados,a],["Total UT",d.totalAsignadoUT,b]]}/>
    <Grafico titulo="Clientes por localidad asignada 100%" formato="decimal" datos={[["Clientes",d.promedioCompleta,a]]}/>
    <Grafico titulo="Órdenes asignadas · Coordenadas" datos={[["Sin GPS",d.asignadasSinCoordenadasValidas,r],["Con GPS",d.asignadasConCoordenadasValidas,v]]}/>
    <Grafico titulo="Órdenes registradas · Coordenadas" datos={[["Sin GPS",d.registradasSinCoordenadasValidas,r],["Con GPS",d.registradasConCoordenadasValidas,v]]}/>
    <Grafico titulo="Total órdenes · Coordenadas" datos={[["Sin GPS",d.totalPrimerosCortesSinCoordenadasValidas,r],["Con GPS",d.totalPrimerosCortesConCoordenadasValidas,v]]}/>
  </div></div>
}
export default function Evolutivo({onVerHistorico,onVerDetalle}) {
  const estado=useEvolutivoFiltrado(true)
  const {config,filas,ultimaFecha,cargando,error,actualizar}=estado
  const datos=filas.find(f=>f.fecha===ultimaFecha)
  const region=config?.regiones.filter(r=>config.filtros.region.includes(r.valor)).map(r=>r.nombre).join(', ')||'General'
  const tipo=config?.tipos.filter(t=>config.filtros.tipoTrabajo.includes(t.valor)).map(t=>t.nombre).join(', ')||'Todos los tipos de trabajo'
  const abrir=(clave,nombre)=>onVerDetalle?.({clave,nombre,valor:datos[clave],filtros:config.filtros,region,tipo})
  return <div className="evo-contenedor"><div className="evo-encabezado"><div><h1>Evolutivo</h1><p>Resultados del último análisis procesado · {region} · {tipo}</p>{datos&&<span className="evo-actualizacion">Última actualización: {new Date(datos.actualizadoEn).toLocaleString('es-GT',{timeZone:'America/Guatemala'})}</span>}<span className="evo-pista">Haz clic en un indicador para ver las órdenes que lo componen.</span></div><button className="evo-boton" onClick={onVerHistorico}>Ver histórico</button></div>
    <FiltrosEvolutivo {...estado}/>
    {cargando&&<div className="evo-mensaje" role="status">Consultando resultados…</div>}
    {error&&<div className="evo-mensaje evo-error" role="alert">{error} <button className="evo-boton" onClick={()=>actualizar()}>Reintentar</button></div>}
    {!cargando&&!error&&!datos&&<div className="evo-mensaje">No hay datos para esta combinación en el último análisis. Cambia los filtros o procesa un Excel.</div>}
    {!cargando&&!error&&datos&&<div className="evo-contenido"><div className="evo-tabla-contenedor"><table className="evo-tabla"><thead><tr><th>Indicador</th><th>Valor</th></tr></thead>{GRUPOS.map((g,i)=><tbody key={g.id}>{i>0&&<tr className="evo-separador"><td colSpan="2"/></tr>}{g.indicadores.map(([k,n,f])=><tr key={k} className={`evo-fila-click ${g.id==='totales'?'evo-total':''}`} tabIndex={0} title="Ver las órdenes de este indicador" onClick={()=>abrir(k,n)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();abrir(k,n)}}}><td>{n}</td><td>{formatear(datos[k],f)}</td></tr>)}</tbody>)}</table></div><Graficos datos={datos}/></div>}
  </div>
}