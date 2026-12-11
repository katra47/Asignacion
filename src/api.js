// Cliente de la API de Apps Script. Todas las llamadas son POST con texto plano
// para que el navegador no haga la petición previa (preflight) que Apps Script no admite.

const URL_API = import.meta.env.VITE_APPS_SCRIPT_URL
const CLAVE = import.meta.env.VITE_CLAVE_API

export const configurado = Boolean(URL_API && CLAVE)

class ErrorApi extends Error {}

async function llamar(accion, datos = {}, intentos = 2) {
  for (let i = 0; i < intentos; i++) {
    const control = new AbortController()
    const temporizador = setTimeout(() => control.abort(), 120000)
    try {
      const respuesta = await fetch(URL_API, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ clave: CLAVE, accion, ...datos }),
        signal: control.signal,
      })
      const json = await respuesta.json()
      if (!json.ok) throw new ErrorApi(json.error || 'Error desconocido en la hoja.')
      return json
    } catch (error) {
      if (error instanceof ErrorApi) throw error // error de la hoja: no se reintenta
    } finally {
      clearTimeout(temporizador)
    }
  }
  throw new Error(
    'No se pudo conectar con la hoja. Revisa la URL del script, la implementación y tu conexión.',
  )
}

export const probarConexion = () => llamar('ping')

// Envía la matriz (fila 0 = encabezados) en bloques y la deja en la pestaña Detalle.
export async function subirDetalle(matriz, alProgreso = () => {}) {
  const columnas = matriz[0].length
  const porBloque = Math.max(200, Math.floor(120000 / columnas))

  await llamar('iniciarDetalle', { totalFilas: matriz.length, columnas })
  for (let desde = 0; desde < matriz.length; desde += porBloque) {
    const filas = matriz.slice(desde, desde + porBloque)
    await llamar('bloqueDetalle', { desde, filas })
    alProgreso(desde + filas.length, matriz.length)
  }
  return llamar('finalizarDetalle')
}

export const guardarHistorico = (fecha, metricas) =>
  llamar('guardarHistorico', { fecha, metricas })

export const leerHistorico = () => llamar('leerHistorico')

export const leerDetalle = (desde = 0, cantidad = 1000) =>
  llamar('leerDetalle', { desde, cantidad })

export const guardarAnalisis = (fecha, combinaciones) => llamar('guardarAnalisis', { fecha, combinaciones })
export const leerFiltros = () => llamar('leerFiltros')
export const guardarFiltros = (filtros) => llamar('guardarFiltros', { filtros })
export const leerHistoricoFiltrado = (filtros) => llamar('leerHistoricoFiltrado', { filtros })

export const leerTablasAnalisis = () => llamar('leerTablasAnalisis')
export const guardarTablaAnalisis = tabla => llamar('guardarTablaAnalisis', {tabla})
export const eliminarTablaAnalisis = id => llamar('eliminarTablaAnalisis', {id})

// Una sola petición; compatibilidad temporal con la implementación anterior.
export async function consultarEvolutivo(filtros,soloUltima=false){
  try{return await llamar('consultarEvolutivo',{...(filtros?{filtros}:{}),soloUltima})}
  catch(e){if(!e.message.includes('Acción desconocida'))throw e}
  const config=filtros?await guardarFiltros(filtros):await leerFiltros()
  const resultado=await leerHistoricoFiltrado(config.filtros)
  return {config,...resultado,filas:soloUltima?resultado.filas.filter(f=>f.fecha===resultado.ultimaFecha):resultado.filas}
}
