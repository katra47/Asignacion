import { useEffect, useRef, useState } from 'react'
import { leerFiltros, guardarFiltros, leerHistoricoFiltrado } from '../api'
import './FiltrosEvolutivo.css'

// Último resultado consultado. Al volver a esta pantalla se muestra al instante
// y se refresca en segundo plano, sin pantalla de carga.
let cache = null

export function limpiarCacheEvolutivo() { cache = null }

export function useEvolutivoFiltrado() {
  const [config, setConfig] = useState(cache?.config ?? null)
  const [filas, setFilas] = useState(cache?.filas ?? [])
  const [ultimaFecha, setUltimaFecha] = useState(cache?.ultimaFecha ?? null)
  const [cargando, setCargando] = useState(!cache)
  const [error, setError] = useState('')
  const ultimaPeticion = useRef(0)
  async function actualizar(cambio, silencioso = false) {
    const peticion = ++ultimaPeticion.current
    if (!silencioso) setCargando(true)
    setError('')
    try {
      const respuestaConfig = cambio ? await guardarFiltros(cambio) : await leerFiltros()
      const regiones = respuestaConfig.regiones.filter(r => r.valor.startsWith('id:'))
      const nueva = {...respuestaConfig, regiones, filtros:{...respuestaConfig.filtros, region:regiones.some(r=>r.valor===respuestaConfig.filtros.region)?respuestaConfig.filtros.region:''}}
      const respuesta = await leerHistoricoFiltrado(nueva.filtros)
      if (peticion !== ultimaPeticion.current) return // llegó una consulta más nueva
      cache = { config: nueva, filas: respuesta.filas, ultimaFecha: respuesta.ultimaFecha }
      setConfig(nueva)
      setFilas(respuesta.filas)
      setUltimaFecha(respuesta.ultimaFecha)
    } catch (e) {
      if (!silencioso && peticion === ultimaPeticion.current) setError(e.message)
    } finally {
      if (peticion === ultimaPeticion.current) setCargando(false)
    }
  }
  useEffect(() => { actualizar(undefined, Boolean(cache)) }, [])
  return { config, filas, ultimaFecha, cargando, error, actualizar }
}

export default function FiltrosEvolutivo({ config, cargando, actualizar }) {
  if (!config) return null
  return <div className="evo-filtros">
    <label>ID de región<select disabled={cargando} value={config.filtros.region} onChange={e => actualizar({...config.filtros, region:e.target.value})}>
      <option value="">Todas las regiones</option>
      {config.regiones.map(r => <option key={r.valor} value={r.valor}>{r.nombre}</option>)}
    </select></label>
    <label>Tipo de trabajo<select disabled={cargando} value={config.filtros.tipoTrabajo} onChange={e => actualizar({...config.filtros, tipoTrabajo:e.target.value})}>
      <option value="">Todos los tipos de trabajo</option>
      {config.tipos.map(t => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
    </select></label>
    <button type="button" disabled={cargando} onClick={() => actualizar()}>Actualizar filtros</button>
    <small>Configuración compartida entre usuarios. Las regiones se obtienen de la columna ID Región del Excel.</small>
  </div>
}