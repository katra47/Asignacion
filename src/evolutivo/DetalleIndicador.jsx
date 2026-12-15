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

const EXPLICACIONES = {
  locSinAsignacion: ['Cuenta las localidades donde no existe ninguna orden asignada y sí hay órdenes registradas.', 'Estado y localidad; la localidad se identifica por Id Localidad. Si falta, se usa Id Región + nombre de localidad.', 'Se agrupan las órdenes por localidad. Una localidad es “sin asignación” cuando asignados = 0 y registrados > 0.', 'Cantidad de localidades que cumplen la condición.'],
  clientesSinAsignacion: ['Cuenta las órdenes registradas pertenecientes a localidades sin ninguna orden asignada.', 'Estado y localidad.', 'Primero se clasifican las localidades; después se cuentan sus órdenes registradas.', 'Cantidad de órdenes registradas en localidades con asignados = 0.'],
  locParciales: ['Cuenta las localidades que tienen al menos una orden asignada y al menos una registrada.', 'Estado y localidad.', 'Se agrupa por localidad. Es parcial cuando asignados > 0 y registrados > 0.', 'Cantidad de localidades parciales.'],
  registradosParciales: ['Cuenta las órdenes registradas dentro de localidades parciales.', 'Estado y localidad.', 'Se seleccionan localidades con asignados > 0 y registrados > 0; dentro de ellas se cuentan las órdenes con estado Registrada.', 'Cantidad de órdenes registradas en localidades parciales.'],
  asignadosParciales: ['Cuenta las órdenes asignadas dentro de localidades parciales.', 'Estado y localidad.', 'Se seleccionan localidades con asignados > 0 y registrados > 0; dentro de ellas se cuentan las órdenes con estado Asignada.', 'Cantidad de órdenes asignadas en localidades parciales.'],
  porcentajeParcial: ['Mide qué proporción de clientes de las localidades parciales ya está asignada.', 'Estado y localidad.', 'Se consideran únicamente localidades con asignados > 0 y registrados > 0.', 'Asignados parciales ÷ (asignados parciales + registrados parciales) × 100.'],
  locCompletas: ['Cuenta las localidades donde todas las órdenes consideradas están asignadas.', 'Estado y localidad.', 'Una localidad es completa cuando asignados > 0 y registrados = 0.', 'Cantidad de localidades completas.'],
  asignadosCompletos: ['Cuenta las órdenes asignadas que pertenecen a localidades completas.', 'Estado y localidad.', 'Se identifican localidades con asignados > 0 y registrados = 0; se cuentan sus órdenes asignadas.', 'Cantidad de órdenes asignadas en localidades completas.'],
  totalAsignados: ['Cuenta todas las órdenes con estado Asignada dentro de los filtros activos.', 'Estado de la orden.', 'Se filtran los registros por región y tipo de trabajo y se cuentan los de estado Asignada.', 'Cantidad de órdenes Asignadas.'],
  totalRegistrados: ['Cuenta todas las órdenes con estado Registrada dentro de los filtros activos.', 'Estado de la orden.', 'Se filtran los registros por región y tipo de trabajo y se cuentan los de estado Registrada.', 'Cantidad de órdenes Registradas.'],
  totalOperar: ['Cuenta el total de órdenes consideradas por el análisis.', 'Estado de la orden.', 'Incluye los registros con estado Asignada o Registrada.', 'Total de órdenes = asignadas + registradas.'],
  porcentajeAsignacion: ['Mide qué proporción del total de órdenes consideradas ya está asignada.', 'Estado de la orden.', 'Se consideran las órdenes Asignadas y Registradas.', 'Total asignados ÷ (total asignados + total registrados) × 100.'],
  asignadasSinCoordenadasValidas: ['Cuenta las órdenes asignadas que no tienen ningún par de coordenadas válido.', 'Estado y pares de coordenadas disponibles en el Excel.', 'Una orden se considera válida si al menos uno de los pares X/Y disponibles tiene valores numéricos, distintos de cero y dentro de rangos geográficos válidos.', 'Cantidad de órdenes Asignadas sin coordenadas válidas.'],
  asignadasConCoordenadasValidas: ['Cuenta las órdenes asignadas que tienen al menos un par de coordenadas válido.', 'Estado y pares de coordenadas disponibles en el Excel.', 'Se considera válida si al menos un par X/Y tiene valores numéricos, distintos de cero y dentro de rangos geográficos válidos.', 'Cantidad de órdenes Asignadas con coordenadas válidas.'],
  registradasSinCoordenadasValidas: ['Cuenta las órdenes registradas que no tienen ningún par de coordenadas válido.', 'Estado y pares de coordenadas disponibles en el Excel.', 'Se considera sin coordenadas válidas cuando ninguno de los pares X/Y disponibles cumple la validación.', 'Cantidad de órdenes Registradas sin coordenadas válidas.'],
  registradasConCoordenadasValidas: ['Cuenta las órdenes registradas que tienen al menos un par de coordenadas válido.', 'Estado y pares de coordenadas disponibles en el Excel.', 'Se considera válida si al menos un par X/Y cumple la validación geográfica.', 'Cantidad de órdenes Registradas con coordenadas válidas.'],
  totalPrimerosCortesSinCoordenadasValidas: ['Cuenta todas las órdenes consideradas sin coordenadas válidas, sin separar por estado.', 'Pares de coordenadas disponibles en el Excel.', 'Se suman las órdenes asignadas y registradas que no tienen un par X/Y válido.', 'Asignadas sin coordenadas válidas + Registradas sin coordenadas válidas.'],
  totalPrimerosCortesConCoordenadasValidas: ['Cuenta todas las órdenes consideradas con coordenadas válidas, sin separar por estado.', 'Pares de coordenadas disponibles en el Excel.', 'Se suman las órdenes asignadas y registradas que tienen al menos un par X/Y válido.', 'Asignadas con coordenadas válidas + Registradas con coordenadas válidas.'],
  promedioCompleta: ['Calcula cuántas órdenes asignadas hay en promedio por localidad completamente asignada.', 'Estado y localidad.', 'Se suman las órdenes asignadas de localidades completas y se divide entre la cantidad de esas localidades.', 'Órdenes asignadas en localidades completas ÷ localidades completas.'],
  promedioAsignadoParcial: ['Calcula cuántas órdenes asignadas hay en promedio por localidad parcial.', 'Estado y localidad.', 'Se cuentan las órdenes Asignadas que pertenecen a localidades parciales y se divide entre la cantidad de localidades parciales.', 'Órdenes asignadas en localidades parciales ÷ localidades parciales.'],
  promedioRegistradoParcial: ['Calcula cuántas órdenes registradas hay en promedio por localidad parcial.', 'Estado y localidad.', 'Se cuentan las órdenes Registradas que pertenecen a localidades parciales y se divide entre la cantidad de localidades parciales.', 'Órdenes registradas en localidades parciales ÷ localidades parciales.'],
  promedioSinAsignacion: ['Calcula cuántas órdenes registradas hay en promedio por localidad sin asignación.', 'Estado y localidad.', 'Se suman las órdenes registradas de localidades sin asignación y se divide entre la cantidad de esas localidades.', 'Órdenes registradas en localidades sin asignación ÷ localidades sin asignación.'],
  locSinAsignacion10: ['Cuenta las localidades sin asignación que tienen 10 o más órdenes registradas.', 'Estado y localidad.', 'Se clasifican las localidades sin asignación y se conservan las que tienen registrados ≥ 10.', 'Cantidad de localidades sin asignación con 10 o más órdenes.'],
  clientesSinAsignacion10: ['Cuenta las órdenes registradas en localidades sin asignación que tienen 10 o más órdenes.', 'Estado y localidad.', 'Se identifican localidades sin asignación con registrados ≥ 10 y se suman sus órdenes registradas.', 'Suma de órdenes registradas en esas localidades.'],
  locBajaAsignacion: ['Cuenta las localidades parciales cuyo porcentaje de asignación es menor al 50%.', 'Estado y localidad.', 'Para cada localidad se calcula asignados ÷ (asignados + registrados). Se consideran parciales con resultado < 0.50.', 'Cantidad de localidades parciales con asignación menor al 50%.'],
  registradosBaja: ['Cuenta las órdenes registradas en localidades parciales con asignación menor al 50%.', 'Estado y localidad.', 'Se filtran localidades parciales con asignados ÷ total de órdenes < 0.50 y se cuentan sus órdenes Registradas.', 'Cantidad de órdenes Registradas en localidades con asignación < 50%.'],
  asignadosBaja: ['Cuenta las órdenes asignadas en localidades parciales con asignación menor al 50%.', 'Estado y localidad.', 'Se filtran localidades parciales con asignados ÷ total de órdenes < 0.50 y se cuentan sus órdenes Asignadas.', 'Cantidad de órdenes Asignadas en localidades con asignación < 50%.'],
  totalUT: ['Cuenta las unidades de trabajo distintas identificadas en los registros.', 'Unidad Operativa o Unidad de trabajo; si no está disponible, columna UT.', 'Se extrae el identificador UT y se cuentan las unidades distintas no vacías.', 'Cantidad de UT distintas.'],
  utConAsignacion: ['Cuenta las UT que tienen al menos una orden asignada.', 'UT y estado de la orden.', 'Se agrupan las órdenes por UT y se cuentan las unidades cuyo total de órdenes Asignadas es mayor que cero.', 'Cantidad de UT con una o más órdenes asignadas.'],
  utSinAsignacion: ['Cuenta las UT identificadas que no tienen órdenes asignadas.', 'UT y estado de la orden.', 'Se agrupan las órdenes por UT y se cuentan las unidades cuyo total de órdenes Asignadas es cero.', 'Cantidad de UT sin órdenes asignadas.'],
  totalAsignadoUT: ['Cuenta las órdenes asignadas que tienen una UT identificada.', 'UT y estado de la orden.', 'Se cuentan únicamente registros con UT y estado Asignada.', 'Cantidad de órdenes Asignadas con UT identificada.'],
  ordenesAsignadasPorUT: ['Calcula el promedio de órdenes asignadas por cada UT que sí tiene asignaciones.', 'UT y estado de la orden.', 'Se suman las órdenes Asignadas que tienen UT y se divide entre la cantidad de UT con al menos una asignación.', 'Órdenes asignadas con UT ÷ UT con asignación.'],
};

function obtenerExplicacion(clave) {
  return EXPLICACIONES[clave] || [
    'Este indicador se calcula a partir de los registros que cumplen sus condiciones.',
    'Columnas definidas por la lógica del indicador.',
    'Se aplican los filtros activos y las condiciones de selección del análisis.',
    'Consulta el detalle de órdenes mostrado en esta página.',
  ];
}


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

          <details className="det-explicacion">
            <summary>
              <span>¿Cómo se calcula este indicador?</span>
              <span className="det-explicacion-icon" aria-hidden="true">⌄</span>
            </summary>
            <div className="det-explicacion-contenido">
              {(() => {
                const [descripcion, columnas, proceso, formula] = obtenerExplicacion(clave)
                return (
                  <>
                    <section><h3>¿Qué mide?</h3><p>{descripcion}</p></section>
                    <section><h3>Datos utilizados</h3><p>{columnas}</p></section>
                    <section><h3>Cómo se procesa</h3><p>{proceso}</p></section>
                    <section className="det-formula"><h3>Fórmula</h3><p>{formula}</p></section>
                    <p className="det-explicacion-nota">El cálculo respeta los filtros de región y tipo de trabajo seleccionados en el Evolutivo. Los promedios se muestran con dos decimales.</p>
                  </>
                )
              })()}
            </div>
          </details>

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