import { useRef, useState } from 'react'
import { analizarPorFiltros } from './analisis'
import { guardarAnalisis, subirDetalle } from './api'
import { leerExcel } from './leerExcel'
import { limpiarCacheEvolutivo } from './evolutivo/FiltrosEvolutivo'
import { limpiarCacheDetalle } from './evolutivo/DetalleIndicador'
import './CargarExcel.css'

function hoy() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
export default function CargarExcel() {
  const entrada = useRef(null)
  const [archivo,setArchivo] = useState(null)
  const [fecha,setFecha] = useState(hoy)
  const [conDetalle,setConDetalle] = useState(true)
  const [fase,setFase] = useState('reposo')
  const [mensaje,setMensaje] = useState('')
  const [progreso,setProgreso] = useState(null)
  const [arrastrando,setArrastrando] = useState(false)
  const trabajando = fase === 'trabajando'
  function seleccionarArchivo(file) {
    if (!file || trabajando) return
    setArchivo(null); setProgreso(null); setMensaje('')
    if (!file.name.toLowerCase().endsWith('.xlsx')) {setFase('error');setMensaje('Selecciona un archivo .xlsx');return}
    setArchivo(file);setFase('reposo')
  }
  async function procesar() {
    if (!archivo || !fecha || trabajando) return
    setFase('trabajando');setProgreso(null)
    let detalleGuardado = false
    try {
      setMensaje('Leyendo el Excel…')
      const matriz = await leerExcel(archivo)
      setMensaje('Calculando todas las regiones y tipos de trabajo…')
      const {metricas, filasArchivo, combinaciones} = analizarPorFiltros(matriz)
      if (conDetalle) {
        if(matriz.length * matriz[0].length > 9000000) throw new Error('El archivo es demasiado grande. Desmarca Guardar el detalle.')
        setMensaje('Subiendo el detalle…');setProgreso(0)
        await subirDetalle(matriz,(hecho,total)=>setProgreso(Math.round(100*hecho/total)))
        detalleGuardado = true
        limpiarCacheDetalle()
      }
      setProgreso(null);setMensaje('Guardando el histórico segmentado…')
      await guardarAnalisis(fecha,combinaciones)
      limpiarCacheEvolutivo()
      setFase('listo');setMensaje(`Archivo procesado correctamente. ${metricas.filasAnalizadas} de ${filasArchivo} filas analizadas; ${combinaciones.length} combinaciones guardadas.`)
    } catch(e) {setFase('error');setProgreso(null);setMensaje((detalleGuardado?'El detalle se guardó, pero no el histórico: ':'')+e.message)}
  }
  return <div className="excel-contenedor">
    <div className="excel-encabezado"><h2>Cargar archivo Excel</h2><p>Selecciona el archivo Excel para realizar el análisis de asignaciones.</p></div>
    <div className="excel-panel">
      <div className={`excel-zona ${arrastrando?'excel-arrastrando':''}`} onDragOver={e=>{e.preventDefault();if(!trabajando)setArrastrando(true)}} onDragLeave={()=>setArrastrando(false)} onDrop={e=>{e.preventDefault();setArrastrando(false);seleccionarArchivo(e.dataTransfer.files?.[0])}}>
        <div className="excel-icono-carga"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 16.2a4.5 4.5 0 0 0-1.5-8.7A6.5 6.5 0 0 0 6 10a4 4 0 0 0 0 8h2"/><path d="M12 21V11m-4 4 4-4 4 4"/></svg></div>
        <h3>Arrastra y suelta tu archivo aquí</h3><p>o selecciona un archivo desde tu dispositivo</p>
        <input ref={entrada} type="file" accept=".xlsx" hidden disabled={trabajando} onChange={e=>{seleccionarArchivo(e.target.files?.[0]);e.target.value=''}}/>
        <button type="button" className="excel-boton-seleccionar" disabled={trabajando} onClick={()=>entrada.current?.click()}>Seleccionar archivo</button><span className="excel-formato">Formato permitido: .xlsx</span>
      </div>
      {archivo && <div className="excel-archivo"><div className="excel-icono-archivo">XLSX</div><div className="excel-archivo-info"><strong>{archivo.name}</strong><span>{(archivo.size/1048576).toFixed(2)} MB</span></div><button type="button" className="excel-eliminar" disabled={trabajando} aria-label="Eliminar archivo" onClick={()=>{setArchivo(null);setFase('reposo');setMensaje('');setProgreso(null)}}>×</button></div>}
      <div className="excel-configuracion"><div className="excel-campo"><label htmlFor="fecha">Fecha del análisis</label><input id="fecha" type="date" value={fecha} disabled={trabajando} onChange={e=>setFecha(e.target.value)}/><p className="excel-ayuda">Si esa fecha ya existe en el nuevo histórico, se reemplaza.</p></div>
      <div className="excel-campo"><label className="excel-casilla"><input type="checkbox" checked={conDetalle} disabled={trabajando} onChange={e=>setConDetalle(e.target.checked)}/>Guardar el detalle de filas en la hoja</label><p className="excel-ayuda">{conDetalle?'La pestaña Detalle se reemplaza completa.':'Solo se guardan las métricas segmentadas.'}</p></div>
      <button type="button" className="excel-boton-procesar" onClick={procesar} disabled={!archivo||!fecha||trabajando}>{trabajando?'Procesando archivo…':'Procesar y guardar'}</button></div>
      {(mensaje||progreso!==null)&&<div className={`excel-estado excel-${fase}`} role={fase==='error'?'alert':'status'}><p>{mensaje}</p>{progreso!==null&&<div className="excel-progreso"><progress max="100" value={progreso}/><span>{progreso}%</span></div>}</div>}
    </div>
  </div>
}