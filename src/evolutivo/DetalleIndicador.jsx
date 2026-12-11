import { useEffect, useMemo, useState } from 'react'
import { leerDetalle } from '../api'
import { normalizar, ordenesPorIndicador } from '../analisis'
import './DetalleIndicador.css'

const POR_PAGINA = 100
const BLOQUE = 5000

// El detalle se guarda en memoria para no volver a pedirlo al cambiar de indicador.
let cache = null

export function limpiarCacheDetalle() {
  cache = null
}

async function cargarDetalle(alProgreso) {
  const primera = await leerDetalle(0, BLOQUE)
  const total = primera.total
  if (!total) {
    throw new Error(
      'No hay detalle guardado. Carga un Excel con la casilla "Guardar el detalle de filas en la hoja" marcada.',
    )
  }
  const filas = [...primera.filas]
  alProgreso(filas.length, total)
  while (filas.length < total) {
    const siguiente = await leerDetalle(filas.length, BLOQUE)
    if (!siguiente.filas.length) break
    for (const fila of siguiente.filas) filas.push(fila)
    alProgreso(filas.length, total)
  }
  if (filas.length < total) {
    throw new Error(`El detalle llegó incompleto (${filas.length} de ${total} filas). Intenta de nuevo.`)
  }
  return [primera.encabezados, ...filas]
}

function descargarCSV(encabezados, filas, nombre) {
  const esc = (v) => {
    const s = String(v ?? '')
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [encabezados, ...filas].map((f) => f.map(esc).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}

const num = (n) => Number(n).toLocaleString('en-US')

export default function DetalleIndicador({ indicador, onVolver }) {
  const { clave, nombre, valor, filtros, region, tipo } = indicador
  const [matriz, setMatriz] = useState(cache)
  const [progreso, setProgreso] = useState(null)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(0)

  async function cargar() {
    setError('')
    setMatriz(null)
    cache = null
    setProgreso({ hecho: 0, total: 0 })
    try {
      const datos = await cargarDetalle((hecho, total) => setProgreso({ hecho, total }))
      cache = datos
      setMatriz(datos)
    } catch (e) {
      setError(e.message)
    } finally {
      setProgreso(null)
    }
  }

  useEffect(() => {
    if (!cache) cargar()
  }, [])

  const resultado = useMemo(() => {
    if (!matriz) return null
    try {
      return ordenesPorIndicador(matriz, clave, filtros)
    } catch (e) {
      return { error: e.message }
    }
  }, [matriz, clave, filtros.region, filtros.tipoTrabajo])

  const textos = useMemo(
    () => (resultado?.filas ? resultado.filas.map((f) => normalizar(f.join(' '))) : []),
    [resultado],
  )

  const visibles = useMemo(() => {
    if (!resultado?.filas) return []
    const q = normalizar(busqueda)
    if (!q) return resultado.filas
    return resultado.filas.filter((_, i) => textos[i].includes(q))
  }, [resultado, textos, busqueda])

  useEffect(() => setPagina(0), [busqueda, clave])

  const paginas = Math.max(1, Math.ceil(visibles.length / POR_PAGINA))
  const desde = pagina * POR_PAGINA
  const pagActual = visibles.slice(desde, desde + POR_PAGINA)

  const verificable = resultado && resultado.encontrados !== null && valor !== undefined
  const coincide = verificable && resultado.encontrados === Number(valor)
  const unidad = { ordenes: 'órdenes', localidades: 'localidades', ut: 'UT' }[resultado?.cuenta]

  return (
    <div className="det-contenedor">
      <div className="det-encabezado">
        <div>
          <h1>{nombre}</h1>
          <p>
            Órdenes que componen este indicador · {region} · {tipo}
          </p>
        </div>
        <button className="det-boton" onClick={onVolver}>
          Volver al Evolutivo
        </button>
      </div>

      {progreso && (
        <div className="det-mensaje" role="status">
          Cargando el detalle de la hoja…{' '}
          {progreso.total > 0 && `${num(progreso.hecho)} de ${num(progreso.total)} filas`}
        </div>
      )}

      {error && (
        <div className="det-mensaje det-error" role="alert">
          {error}{' '}
          <button className="det-boton" onClick={cargar}>
            Reintentar
          </button>
        </div>
      )}

      {resultado?.error && (
        <div className="det-mensaje det-error" role="alert">
          {resultado.error}
        </div>
      )}

      {resultado?.filas && (
        <>
          <div className="det-resumen">
            <div className="det-dato">
              <strong>{num(resultado.filas.length)}</strong>
              <span>órdenes</span>
            </div>
            <div className="det-dato">
              <strong>{num(resultado.localidades)}</strong>
              <span>localidades</span>
            </div>
            <div className={`det-verificacion ${verificable ? (coincide ? 'det-ok' : 'det-alerta') : ''}`}>
              {!verificable && 'Este indicador es un promedio o porcentaje: se muestran las órdenes que lo calculan.'}
              {verificable && coincide && `Coincide con el Evolutivo: ${num(valor)} ${unidad}.`}
              {verificable &&
                !coincide &&
                `No coincide: el Evolutivo indica ${num(valor)} ${unidad} y el detalle guardado da ${num(resultado.encontrados)}. Es posible que la hoja Detalle sea de otra carga.`}
            </div>
          </div>

          <div className="det-barra">
            <input
              type="search"
              className="det-buscar"
              placeholder="Buscar por orden, NIS, localidad, municipio, UT…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-label="Buscar en las órdenes"
            />
            <button
              className="det-boton"
              disabled={!visibles.length}
              onClick={() => descargarCSV(resultado.encabezados, visibles, `${clave}.csv`)}
            >
              Descargar CSV ({num(visibles.length)})
            </button>
          </div>

          {visibles.length === 0 ? (
            <div className="det-mensaje">Ninguna orden coincide con la búsqueda.</div>
          ) : (
            <>
              <div className="det-tabla-contenedor">
                <table className="det-tabla">
                  <thead>
                    <tr>
                      {resultado.encabezados.map((h, i) => (
                        <th key={i}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pagActual.map((fila, i) => (
                      <tr key={desde + i}>
                        {fila.map((celda, c) => (
                          <td key={c}>{celda}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="det-paginacion">
                <button className="det-boton" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>
                  Anterior
                </button>
                <span>
                  Página {pagina + 1} de {paginas} · filas {num(desde + 1)}–{num(desde + pagActual.length)} de{' '}
                  {num(visibles.length)}
                </span>
                <button
                  className="det-boton"
                  disabled={pagina >= paginas - 1}
                  onClick={() => setPagina(pagina + 1)}
                >
                  Siguiente
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}