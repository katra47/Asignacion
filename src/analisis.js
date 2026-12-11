// Lógica de análisis: recibe la matriz del Excel (fila 0 = encabezados)
// y devuelve las métricas del día. No depende de React ni de Google.

export const TIPO_TRABAJO_DEFECTO = 'CORTE BORNERA BRIGADA B'

export const normalizar = (valor) =>
  String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

// Las columnas se buscan por nombre, no por posición.
function buscarColumna(encabezados, nombres, obligatoria = true) {
  const normalizados = encabezados.map(normalizar)
  for (const nombre of nombres) {
    const indice = normalizados.indexOf(normalizar(nombre))
    if (indice !== -1) return indice
  }
  if (obligatoria) {
    throw new Error(`No se encontró la columna "${nombres[0]}" en el archivo.`)
  }
  return -1
}

function extraerUT(valor) {
  const texto = String(valor ?? '').trim()
  if (!texto) return ''
  const coincidencia = texto.match(/\bUT\s*[-:]?\s*(\d+)\b/i)
  return coincidencia ? `UT ${coincidencia[1]}` : texto
}

// Acepta longitud/latitud en orden X/Y o Y/X.
function esParGPSValido(valorX, valorY) {
  const existe = (v) =>
    (typeof v === 'number' || typeof v === 'string') && String(v).trim() !== ''
  if (!existe(valorX) || !existe(valorY)) return false
  const x = Number(valorX)
  const y = Number(valorY)
  if (!Number.isFinite(x) || !Number.isFinite(y) || x === 0 || y === 0) {
    return false
  }
  return (
    (Math.abs(x) <= 180 && Math.abs(y) <= 90) ||
    (Math.abs(x) <= 90 && Math.abs(y) <= 180)
  )
}

const suma = (lista, campo) =>
  lista.reduce((total, item) => total + (Number(item[campo]) || 0), 0)

const dividir = (a, b) => (b > 0 ? a / b : 0)

// Una localidad se identifica por su Id. Si el archivo no lo trae,
// se usa región + nombre como respaldo.
const claveLocalidad = (r) =>
  r.idLocalidad
    ? `id||${r.idLocalidad}`
    : `${normalizar(r.idRegion)}||${normalizar(r.localidad)}`

function calcularMetricas(registros) {
  const gps = {
    asignadasSinCoordenadasValidas: 0,
    asignadasConCoordenadasValidas: 0,
    registradasSinCoordenadasValidas: 0,
    registradasConCoordenadasValidas: 0,
  }
  const mapaLocalidades = new Map()
  const mapaUT = new Map()

  for (const r of registros) {
    const asignada = r.estado === 'asignada'
    const tipo = asignada ? 'asignadas' : 'registradas'
    gps[`${tipo}${r.gpsValido ? 'Con' : 'Sin'}CoordenadasValidas`]++

    const clave = claveLocalidad(r)
    if (!mapaLocalidades.has(clave)) {
      mapaLocalidades.set(clave, { asignados: 0, registrados: 0 })
    }
    const loc = mapaLocalidades.get(clave)
    if (asignada) loc.asignados++
    else loc.registrados++

    if (r.ut) {
      if (!mapaUT.has(r.ut)) mapaUT.set(r.ut, { asignados: 0 })
      if (asignada) mapaUT.get(r.ut).asignados++
    }
  }

  const localidades = Array.from(mapaLocalidades.values())
  localidades.forEach((l) => {
    l.porcentaje = dividir(l.asignados, l.asignados + l.registrados)
  })

  const sinAsignacion = localidades.filter((l) => l.asignados === 0 && l.registrados > 0)
  const parciales = localidades.filter((l) => l.asignados > 0 && l.registrados > 0)
  const completas = localidades.filter((l) => l.asignados > 0 && l.registrados === 0)
  const sinAsignacion10 = sinAsignacion.filter((l) => l.registrados >= 10)
  const bajaAsignacion = parciales.filter((l) => l.porcentaje < 0.5)

  const clientesSinAsignacion = suma(sinAsignacion, 'registrados')
  const registradosParciales = suma(parciales, 'registrados')
  const asignadosParciales = suma(parciales, 'asignados')
  const asignadosCompletos = suma(completas, 'asignados')

  const totalAsignados = asignadosCompletos + asignadosParciales
  const totalRegistrados = clientesSinAsignacion + registradosParciales
  const totalOperar = totalAsignados + totalRegistrados

  let utConAsignacion = 0
  let utSinAsignacion = 0
  let totalAsignadoUT = 0
  mapaUT.forEach((u) => {
    totalAsignadoUT += u.asignados
    if (u.asignados > 0) utConAsignacion++
    else utSinAsignacion++
  })

  return {
    ...gps,
    totalPrimerosCortesSinCoordenadasValidas:
      gps.asignadasSinCoordenadasValidas + gps.registradasSinCoordenadasValidas,
    totalPrimerosCortesConCoordenadasValidas:
      gps.asignadasConCoordenadasValidas + gps.registradasConCoordenadasValidas,
    filasAnalizadas: registros.length,
    localidadesTotales: localidades.length,
    locSinAsignacion: sinAsignacion.length,
    clientesSinAsignacion,
    locParciales: parciales.length,
    registradosParciales,
    asignadosParciales,
    porcentajeParcial: dividir(asignadosParciales, asignadosParciales + registradosParciales),
    locCompletas: completas.length,
    asignadosCompletos,
    totalAsignados,
    totalRegistrados,
    totalOperar,
    porcentajeAsignacion: dividir(totalAsignados, totalOperar),
    promedioCompleta: dividir(asignadosCompletos, completas.length),
    promedioAsignadoParcial: dividir(asignadosParciales, parciales.length),
    promedioRegistradoParcial: dividir(registradosParciales, parciales.length),
    promedioSinAsignacion: dividir(clientesSinAsignacion, sinAsignacion.length),
    locSinAsignacion10: sinAsignacion10.length,
    clientesSinAsignacion10: suma(sinAsignacion10, 'registrados'),
    locBajaAsignacion: bajaAsignacion.length,
    registradosBaja: suma(bajaAsignacion, 'registrados'),
    asignadosBaja: suma(bajaAsignacion, 'asignados'),
    totalUT: mapaUT.size,
    utConAsignacion,
    utSinAsignacion,
    totalAsignadoUT,
    ordenesAsignadasPorUT: dividir(totalAsignadoUT, utConAsignacion),
  }
}

function extraerRegistros(datos, tipoTrabajo = null) {
  if (!Array.isArray(datos) || datos.length < 2) {
    throw new Error('El archivo no contiene información suficiente.')
  }

  const enc = datos[0]
  const colRegion = buscarColumna(enc, ['Región', 'Region'], false)
  const colIdRegion = buscarColumna(enc, ['Id Región', 'Id Region', 'ID de Región', 'Región ID', 'IdRegion', 'Primera fecha: Id Región'])
  const colLocalidad = buscarColumna(enc, ['Localidad', 'Primera fecha: Localidad'])
  const colIdLocalidad = buscarColumna(enc, ['Id Localidad'], false)
  const colEstado = buscarColumna(enc, [
    'Estados (grupos)', 'Estado (grupos)', 'Estados grupos',
    'Estado grupos', 'Estado', 'Primera fecha: Estado',
  ])
  const colTipo = buscarColumna(enc, ['Tipo de trabajo', 'Primera fecha: Tipo de trabajo'])
  const colUnidad = buscarColumna(enc, [
    'Unidad Operativa', 'Primera fecha: Unidad Operativa',
    'Unidad de trabajo', 'Primera fecha: Unidad de trabajo',
  ], false)
  const colUT = buscarColumna(enc, ['UT'], false)

  const paresGPS = [
    ['Coordenada Valida X', 'Coordenada Valida Y'],
    ['H.R.Coordenada X', 'H.R.Coordenada Y'],
    ['Lecturas X', 'Lecturas Y'],
  ].map(([x, y]) => [buscarColumna(enc, [x], false), buscarColumna(enc, [y], false)])

  const tipoObjetivo = normalizar(tipoTrabajo)
  const registros = []

  for (let i = 1; i < datos.length; i++) {
    const fila = datos[i]
    if (tipoTrabajo !== null && normalizar(fila[colTipo]) !== tipoObjetivo) continue

    const estado = normalizar(fila[colEstado])
    if (estado !== 'asignada' && estado !== 'registrada') continue

    const idRegion = String(fila[colIdRegion] ?? '').trim()
    const region = String(fila[colRegion] ?? '').trim() || idRegion
    const localidad = String(fila[colLocalidad] ?? '').trim()
    if (!localidad) continue
    if (!idRegion) throw new Error('Falta el ID de región en la fila '+(i+1)+'. Corrige el Excel antes de procesarlo.')

    const idLocalidad = colIdLocalidad !== -1 ? String(fila[colIdLocalidad] ?? '').trim() : ''

    let ut = colUnidad !== -1 ? extraerUT(fila[colUnidad]) : ''
    if (!ut && colUT !== -1) ut = extraerUT(fila[colUT])
    // En las órdenes registradas la columna UT trae el texto "Registrada": no es una unidad.
    if (ut && (normalizar(ut) === 'registrada' || normalizar(ut) === 'asignada')) ut = ''

    const gpsValido = paresGPS.some(
      ([x, y]) => x !== -1 && y !== -1 && esParGPSValido(fila[x], fila[y]),
    )

    registros.push({
      indice: i, // posición de la fila en la matriz original
      region,
      idRegion,
      localidad,
      idLocalidad,
      estado,
      ut,
      gpsValido,
      tipoTrabajo: String(fila[colTipo] ?? '').trim() || 'Sin tipo de trabajo',
    })
  }

  if (registros.length === 0) {
    throw new Error(
      tipoTrabajo === null
        ? 'No se encontraron filas con estado asignada o registrada.'
        : `No se encontraron filas de "${tipoTrabajo}" con estado asignada o registrada.`,
    )
  }

  return registros
}

export function analizarEvolutivo(datos, tipoTrabajo = TIPO_TRABAJO_DEFECTO) {
  return { filasArchivo: datos.length - 1, metricas: calcularMetricas(extraerRegistros(datos, tipoTrabajo)) }
}

export function analizarPorFiltros(datos) {
  const registros = extraerRegistros(datos)
  const grupos = new Map()
  for (const r of registros) {
    const region = 'id:' + normalizar(r.idRegion)
    const tipo = normalizar(r.tipoTrabajo)
    for (const [a,b,nombreRegion,nombreTipo] of [
      ['', '', '', ''], [region, '', r.idRegion.toUpperCase(), ''],
      ['', tipo, '', r.tipoTrabajo], [region, tipo, r.idRegion.toUpperCase(), r.tipoTrabajo],
    ]) {
      const clave = JSON.stringify([a,b])
      if (!grupos.has(clave)) grupos.set(clave, { region: a, tipoTrabajo: b, nombreRegion, nombreTipo, registros: [] })
      grupos.get(clave).registros.push(r)
    }
  }
  const combinaciones = Array.from(grupos.values(), ({registros, ...grupo}) => ({...grupo, metricas: calcularMetricas(registros)}))
  // Base compacta por segmento: permite recalcular cualquier selección sin sumar indicadores no aditivos.
  for (const g of grupos.values()) {
    if (!g.region || !g.tipoTrabajo) continue
    for (let i=0;i<g.registros.length;i+=200) {
      const base=g.registros.slice(i,i+200).map(r=>[claveLocalidad(r),r.estado==='asignada'?1:0,r.ut,r.gpsValido?1:0])
      combinaciones.push({region:'base:'+g.region,tipoTrabajo:g.tipoTrabajo,nombreRegion:'',nombreTipo:g.nombreTipo,metricas:{base}})
    }
  }
  return { filasArchivo: datos.length - 1, metricas: calcularMetricas(registros), combinaciones }
}

// ---------------------------------------------------------------------------
// DETALLE POR INDICADOR
// Para cada indicador del Evolutivo, define qué órdenes lo componen.
//   l  = datos de su localidad: { asignados, registrados, porcentaje, categoria }
//   ut = órdenes asignadas de su UT
//   cuenta = qué unidad cuenta el indicador (para verificar contra el Evolutivo):
//            'ordenes' | 'localidades' | 'ut' | null (promedios y porcentajes)
// ---------------------------------------------------------------------------

const esAsignada = (r) => r.estado === 'asignada'
const esRegistrada = (r) => r.estado === 'registrada'
const baja = (l) => l.categoria === 'parcial' && l.porcentaje < 0.5

export const INDICADORES = {
  // Localidades
  locSinAsignacion: { cuenta: 'localidades', incluye: (r, l) => l.categoria === 'sin' },
  clientesSinAsignacion: { cuenta: 'ordenes', incluye: (r, l) => l.categoria === 'sin' },
  locParciales: { cuenta: 'localidades', incluye: (r, l) => l.categoria === 'parcial' },
  registradosParciales: { cuenta: 'ordenes', incluye: (r, l) => l.categoria === 'parcial' && esRegistrada(r) },
  asignadosParciales: { cuenta: 'ordenes', incluye: (r, l) => l.categoria === 'parcial' && esAsignada(r) },
  porcentajeParcial: { cuenta: null, incluye: (r, l) => l.categoria === 'parcial' },
  locCompletas: { cuenta: 'localidades', incluye: (r, l) => l.categoria === 'completa' },
  asignadosCompletos: { cuenta: 'ordenes', incluye: (r, l) => l.categoria === 'completa' },
  // Totales
  totalAsignados: { cuenta: 'ordenes', incluye: (r) => esAsignada(r) },
  totalRegistrados: { cuenta: 'ordenes', incluye: (r) => esRegistrada(r) },
  totalOperar: { cuenta: 'ordenes', incluye: () => true },
  porcentajeAsignacion: { cuenta: null, incluye: () => true },
  // Coordenadas
  asignadasSinCoordenadasValidas: { cuenta: 'ordenes', incluye: (r) => esAsignada(r) && !r.gpsValido },
  asignadasConCoordenadasValidas: { cuenta: 'ordenes', incluye: (r) => esAsignada(r) && r.gpsValido },
  registradasSinCoordenadasValidas: { cuenta: 'ordenes', incluye: (r) => esRegistrada(r) && !r.gpsValido },
  registradasConCoordenadasValidas: { cuenta: 'ordenes', incluye: (r) => esRegistrada(r) && r.gpsValido },
  totalPrimerosCortesSinCoordenadasValidas: { cuenta: 'ordenes', incluye: (r) => !r.gpsValido },
  totalPrimerosCortesConCoordenadasValidas: { cuenta: 'ordenes', incluye: (r) => r.gpsValido },
  // Promedios y otros
  promedioCompleta: { cuenta: null, incluye: (r, l) => l.categoria === 'completa' },
  promedioAsignadoParcial: { cuenta: null, incluye: (r, l) => l.categoria === 'parcial' && esAsignada(r) },
  promedioRegistradoParcial: { cuenta: null, incluye: (r, l) => l.categoria === 'parcial' && esRegistrada(r) },
  promedioSinAsignacion: { cuenta: null, incluye: (r, l) => l.categoria === 'sin' },
  locSinAsignacion10: { cuenta: 'localidades', incluye: (r, l) => l.categoria === 'sin' && l.registrados >= 10 },
  clientesSinAsignacion10: { cuenta: 'ordenes', incluye: (r, l) => l.categoria === 'sin' && l.registrados >= 10 },
  locBajaAsignacion: { cuenta: 'localidades', incluye: (r, l) => baja(l) },
  registradosBaja: { cuenta: 'ordenes', incluye: (r, l) => baja(l) && esRegistrada(r) },
  asignadosBaja: { cuenta: 'ordenes', incluye: (r, l) => baja(l) && esAsignada(r) },
  totalUT: { cuenta: 'ut', incluye: (r) => Boolean(r.ut) },
  utConAsignacion: { cuenta: 'ut', incluye: (r, l, ut) => Boolean(r.ut) && ut > 0 },
  utSinAsignacion: { cuenta: 'ut', incluye: (r, l, ut) => Boolean(r.ut) && ut === 0 },
  totalAsignadoUT: { cuenta: 'ordenes', incluye: (r) => Boolean(r.ut) && esAsignada(r) },
  ordenesAsignadasPorUT: { cuenta: null, incluye: (r) => Boolean(r.ut) && esAsignada(r) },
}

function clasificarLocalidades(registros) {
  const mapa = new Map()
  for (const r of registros) {
    const clave = claveLocalidad(r)
    if (!mapa.has(clave)) mapa.set(clave, { asignados: 0, registrados: 0 })
    mapa.get(clave)[esAsignada(r) ? 'asignados' : 'registrados']++
  }
  mapa.forEach((l) => {
    l.porcentaje = dividir(l.asignados, l.asignados + l.registrados)
    l.categoria = l.asignados === 0 ? 'sin' : l.registrados === 0 ? 'completa' : 'parcial'
  })
  return mapa
}

// Devuelve las filas del Excel que componen un indicador, con los mismos filtros
// de región y tipo de trabajo que usa el Evolutivo (valores ya normalizados).
export function ordenesPorIndicador(datos, indicador, { region = '', tipoTrabajo = '' } = {}) {
  const def = INDICADORES[indicador]
  if (!def) throw new Error(`El indicador "${indicador}" no tiene detalle de órdenes.`)

  const registros = extraerRegistros(datos).filter(
    (r) =>
      (Array.isArray(region) ? !region.length || region.includes('id:' + normalizar(r.idRegion)) : !region || 'id:' + normalizar(r.idRegion) === region) &&
      (Array.isArray(tipoTrabajo) ? !tipoTrabajo.length || tipoTrabajo.includes(normalizar(r.tipoTrabajo)) : !tipoTrabajo || normalizar(r.tipoTrabajo) === tipoTrabajo),
  )
  if (registros.length === 0) throw new Error('No hay órdenes para esta combinación de filtros.')

  const localidades = clasificarLocalidades(registros)
  const asignadosUT = new Map()
  for (const r of registros) {
    if (r.ut) asignadosUT.set(r.ut, (asignadosUT.get(r.ut) || 0) + (esAsignada(r) ? 1 : 0))
  }

  const seleccion = registros
    .filter((r) => def.incluye(r, localidades.get(claveLocalidad(r)), asignadosUT.get(r.ut) || 0))
    .sort(
      (a, b) =>
        a.region.localeCompare(b.region) ||
        a.localidad.localeCompare(b.localidad) ||
        a.estado.localeCompare(b.estado) ||
        a.indice - b.indice,
    )

  let encontrados = null
  if (def.cuenta === 'ordenes') encontrados = seleccion.length
  else if (def.cuenta === 'localidades') encontrados = new Set(seleccion.map(claveLocalidad)).size
  else if (def.cuenta === 'ut') encontrados = new Set(seleccion.map((r) => r.ut)).size

  return {
    encabezados: datos[0],
    filas: seleccion.map((r) => datos[r.indice]),
    cuenta: def.cuenta,
    encontrados,
    localidades: new Set(seleccion.map(claveLocalidad)).size,
  }
}