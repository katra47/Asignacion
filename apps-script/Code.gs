/**
 * API de Análisis de asignaciones.
 * Pegar en Extensiones → Apps Script de la hoja "Analisis Asignaciones BD".
 * Requiere la propiedad de script CLAVE_API (Configuración del proyecto).
 *
 * Pestañas que usa (se crean solas si faltan):
 *   Detalle   → filas del Excel del día (se reemplaza completa en cada carga)
 *   Historico → una fila por fecha con las métricas
 */

const HOJA_DETALLE = 'Detalle'
const HOJA_TEMP = 'Detalle_nuevo'
const HOJA_HISTORICO = 'Historico'
const LIMITE_CELDAS = 10000000 // tope de Google Sheets por archivo

const ACCIONES = {
  ping: () => ({ mensaje: 'Conexión correcta.' }),
  iniciarDetalle,
  bloqueDetalle,
  finalizarDetalle,
  guardarHistorico,
  leerHistorico,
  leerDetalle,
  guardarAnalisis,
  leerFiltros,
  guardarFiltros,
  leerHistoricoFiltrado,
  consultarEvolutivo,
  leerTablasAnalisis,
  guardarTablaAnalisis,
  eliminarTablaAnalisis,
}
const ACCIONES_QUE_ESCRIBEN = ['iniciarDetalle', 'bloqueDetalle', 'finalizarDetalle', 'guardarHistorico', 'guardarAnalisis', 'guardarFiltros', 'guardarTablaAnalisis', 'eliminarTablaAnalisis', 'consultarEvolutivo']

function doGet() {
  return responder({ ok: true, mensaje: 'API de Análisis activa.' })
}

function doPost(e) {
  try {
    const clave = PropertiesService.getScriptProperties().getProperty('CLAVE_API')
    if (!clave) throw new Error('Falta la propiedad CLAVE_API en el script.')

    const p = JSON.parse(e.postData.contents)
    if (p.clave !== clave) throw new Error('Clave incorrecta.')

    const accion = ACCIONES[p.accion]
    if (!accion) throw new Error('Acción desconocida.')

    let datos
    if (ACCIONES_QUE_ESCRIBEN.indexOf(p.accion) !== -1 || ['leerFiltros','leerHistoricoFiltrado'].includes(p.accion)) {
      const candado = LockService.getScriptLock()
      candado.waitLock(30000)
      try {
        datos = accion(p)
      } finally {
        candado.releaseLock()
      }
    } else {
      datos = accion(p)
    }
    return responder(Object.assign({ ok: true }, datos))
  } catch (err) {
    return responder({ ok: false, error: String((err && err.message) || err) })
  }
}

function responder(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(
    ContentService.MimeType.JSON,
  )
}

function libro() {
  return SpreadsheetApp.getActiveSpreadsheet()
}

function ajustarTamano(hoja, filas, columnas) {
  const f = hoja.getMaxRows()
  const c = hoja.getMaxColumns()
  if (f < filas) hoja.insertRowsAfter(f, filas - f)
  else if (f > filas) hoja.deleteRows(filas + 1, f - filas)
  if (c < columnas) hoja.insertColumnsAfter(c, columnas - c)
  else if (c > columnas) hoja.deleteColumns(columnas + 1, c - columnas)
}

// Evita que un texto como "=IMPORTXML(...)" se ejecute como fórmula.
function limpiar(valor) {
  if (typeof valor === 'string') return /^[=+@]/.test(valor) ? "'" + valor : valor
  if (typeof valor === 'number' && isFinite(valor)) return valor
  if (typeof valor === 'boolean') return valor
  return ''
}

// ---------- DETALLE: se escribe en una hoja temporal y se cambia al final ----------

function iniciarDetalle(p) {
  const totalFilas = Number(p.totalFilas)
  const columnas = Number(p.columnas)
  if (!(totalFilas >= 1) || !(columnas >= 1)) throw new Error('Tamaño de datos inválido.')

  const wb = libro()
  const vieja = wb.getSheetByName(HOJA_TEMP)
  if (vieja) wb.deleteSheet(vieja)

  // Mientras se carga conviven la hoja anterior y la nueva.
  let celdasExistentes = 0
  wb.getSheets().forEach((h) => {
    celdasExistentes += h.getMaxRows() * h.getMaxColumns()
  })
  if (celdasExistentes + totalFilas * columnas > LIMITE_CELDAS) {
    throw new Error(
      'El archivo no cabe en la hoja (límite de ' + LIMITE_CELDAS.toLocaleString() +
        ' celdas). Reduce columnas o guarda solo las métricas.',
    )
  }

  const temp = wb.insertSheet(HOJA_TEMP)
  ajustarTamano(temp, totalFilas, columnas)
  PropertiesService.getScriptProperties().setProperties({
    DETALLE_TOTAL: String(totalFilas),
    DETALLE_ESPERADA: '0',
  })
  return {}
}

function bloqueDetalle(p) {
  const temp = libro().getSheetByName(HOJA_TEMP)
  if (!temp) throw new Error('No hay una carga en curso. Vuelve a empezar.')

  const props = PropertiesService.getScriptProperties()
  const total = Number(props.getProperty('DETALLE_TOTAL'))
  const esperada = Number(props.getProperty('DETALLE_ESPERADA'))
  const columnas = temp.getMaxColumns()
  const desde = Number(p.desde)
  const filas = p.filas

  if (!Array.isArray(filas) || filas.length === 0) throw new Error('Bloque vacío.')
  if (desde > esperada) throw new Error('Falta un bloque anterior.')
  if (desde + filas.length > total) throw new Error('El bloque se sale del tamaño declarado.')

  const limpias = filas.map((fila) => {
    if (!Array.isArray(fila) || fila.length !== columnas) {
      throw new Error('Una fila no tiene ' + columnas + ' columnas.')
    }
    return fila.map(limpiar)
  })

  temp.getRange(desde + 1, 1, limpias.length, columnas).setValues(limpias)
  props.setProperty('DETALLE_ESPERADA', String(Math.max(esperada, desde + limpias.length)))
  return {}
}

function finalizarDetalle() {
  const wb = libro()
  const temp = wb.getSheetByName(HOJA_TEMP)
  if (!temp) throw new Error('No hay una carga en curso.')

  const props = PropertiesService.getScriptProperties()
  const total = Number(props.getProperty('DETALLE_TOTAL'))
  const escritas = Number(props.getProperty('DETALLE_ESPERADA'))
  if (escritas !== total) {
    throw new Error('Carga incompleta: llegaron ' + escritas + ' de ' + total + ' filas.')
  }

  const anterior = wb.getSheetByName(HOJA_DETALLE)
  if (anterior) wb.deleteSheet(anterior)
  temp.setName(HOJA_DETALLE)
  temp.setFrozenRows(1)
  props.deleteProperty('DETALLE_TOTAL')
  props.deleteProperty('DETALLE_ESPERADA')
  return { filas: total - 1 }
}

function leerDetalle(p) {
  const hoja = libro().getSheetByName(HOJA_DETALLE)
  if (!hoja || hoja.getLastRow() < 1) return { encabezados: [], filas: [], total: 0 }

  const columnas = hoja.getLastColumn()
  const total = hoja.getLastRow() - 1
  const desde = Math.max(0, Number(p.desde) || 0)
  const pedidas = Math.min(Math.max(1, Number(p.cantidad) || 1000), 5000)
  const cantidad = Math.max(0, Math.min(pedidas, total - desde))

  return {
    encabezados: hoja.getRange(1, 1, 1, columnas).getDisplayValues()[0],
    filas: cantidad > 0 ? hoja.getRange(desde + 2, 1, cantidad, columnas).getDisplayValues() : [],
    total: total,
  }
}

// ---------- HISTÓRICO: una fila por fecha ----------

function guardarHistorico(p) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.fecha))) throw new Error('Fecha inválida.')
  const metricas = p.metricas || {}
  const claves = Object.keys(metricas)
  if (claves.length === 0) throw new Error('No hay métricas para guardar.')

  const wb = libro()
  const hoja = wb.getSheetByName(HOJA_HISTORICO) || wb.insertSheet(HOJA_HISTORICO)

  let enc = []
  if (hoja.getLastRow() > 0) {
    enc = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String)
  }
  if (enc.length === 0) enc = ['fecha', 'actualizadoEn']
  claves.forEach((k) => {
    if (enc.indexOf(k) === -1) enc.push(k)
  })

  if (hoja.getMaxColumns() < enc.length) {
    hoja.insertColumnsAfter(hoja.getMaxColumns(), enc.length - hoja.getMaxColumns())
  }
  hoja.getRange(1, 1, 1, enc.length).setValues([enc])
  hoja.setFrozenRows(1)
  hoja.getRange('A:A').setNumberFormat('@') // la fecha se guarda como texto

  const ultima = hoja.getLastRow()
  let fila = -1
  if (ultima > 1) {
    const fechas = hoja.getRange(2, 1, ultima - 1, 1).getDisplayValues()
    for (let i = 0; i < fechas.length; i++) {
      if (fechas[i][0] === p.fecha) {
        fila = i + 2
        break
      }
    }
  }
  const reemplazo = fila !== -1
  if (!reemplazo) fila = Math.max(ultima, 1) + 1

  const valores = enc.map((columna) => {
    if (columna === 'fecha') return p.fecha
    if (columna === 'actualizadoEn') return new Date().toISOString()
    return columna in metricas ? limpiar(metricas[columna]) : ''
  })
  hoja.getRange(fila, 1, 1, enc.length).setValues([valores])
  return { reemplazo: reemplazo }
}

function leerHistorico() {
  const hoja = libro().getSheetByName(HOJA_HISTORICO)
  if (!hoja || hoja.getLastRow() < 2) return { encabezados: [], filas: [] }

  const zona = libro().getSpreadsheetTimeZone()
  const valores = hoja.getDataRange().getValues()
  const enc = valores[0].map(String)
  const filas = valores.slice(1).map((v) => {
    const objeto = {}
    enc.forEach((columna, i) => {
      objeto[columna] =
        v[i] instanceof Date
          ? Utilities.formatDate(v[i], zona, columna === 'fecha' ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm:ss")
          : v[i]
    })
    return objeto
  })
  return { encabezados: enc, filas: filas }
}

// Nuevo histórico segmentado. No modifica la pestaña Historico anterior.
const HOJA_SEGMENTOS = 'HistoricoSegmentado'
const HOJA_CONFIG = 'Configuracion'
const CAMPOS_SEGMENTOS = ['fecha','actualizadoEn','region','tipoTrabajo','nombreRegion','nombreTipo','metricas']

// La revisión cambia al guardar un análisis; las cachés anteriores dejan de ser válidas.
function revisionEvolutivo(){return PropertiesService.getScriptProperties().getProperty('REV_EVOLUTIVO')||'inicial'}
function invalidarEvolutivo(){PropertiesService.getScriptProperties().setProperty('REV_EVOLUTIVO',Utilities.getUuid())}
function cacheEvolutivo(clave,calcular){
  const cache=CacheService.getScriptCache()
  const key='evo2:'+revisionEvolutivo()+':'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,clave))
  try{const s=cache.get(key);if(s)return JSON.parse(s)}catch(e){}
  const dato=calcular()
  try{const s=JSON.stringify(dato);if(Utilities.newBlob(s).getBytes().length<95000)cache.put(key,s,300)}catch(e){}
  return dato
}
function metadatosSegmentados(){
  const hoja=libro().getSheetByName(HOJA_SEGMENTOS)
  return !hoja||hoja.getLastRow()<2?[]:hoja.getRange(2,1,hoja.getLastRow()-1,6).getValues()
}
function filasSegmentadas() {
  const hoja = libro().getSheetByName(HOJA_SEGMENTOS)
  if (!hoja || hoja.getLastRow() < 2) return []
  return hoja.getRange(2,1,hoja.getLastRow()-1,7).getValues()
}

function guardarAnalisis(p) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha) || !Array.isArray(p.combinaciones) || !p.combinaciones.length) throw new Error('Análisis inválido.')
  const ahora = new Date().toISOString()
  const nuevas = p.combinaciones.map(c => {
    if (!c.metricas || typeof c.region !== 'string' || typeof c.tipoTrabajo !== 'string') throw new Error('Combinación inválida.')
    const json = JSON.stringify(c.metricas)
    if (json.length > 49000) throw new Error('Métricas demasiado grandes.')
    return [p.fecha, ahora, c.region, c.tipoTrabajo, c.nombreRegion || '', c.nombreTipo || '', json]
  })
  const wb=libro()
  let hoja=wb.getSheetByName(HOJA_SEGMENTOS)
  if(!hoja)hoja=wb.insertSheet(HOJA_SEGMENTOS)
  const anterior=hoja.getLastRow()
  const fechas=anterior>1?hoja.getRange(2,1,anterior-1,1).getDisplayValues():[]
  const inicio=Math.max(2,anterior+1), fin=inicio+nuevas.length-1
  if(hoja.getMaxRows()<fin)hoja.insertRowsAfter(hoja.getMaxRows(),fin-hoja.getMaxRows())
  if(hoja.getMaxColumns()<7)hoja.insertColumnsAfter(hoja.getMaxColumns(),7-hoja.getMaxColumns())
  invalidarEvolutivo()
  try{
    if(anterior===0){hoja.getRange(1,1,1,7).setValues([CAMPOS_SEGMENTOS]);hoja.setFrozenRows(1)}
    // Escribir primero la nueva fecha para no perder los datos si falla la escritura.
    hoja.getRange(inicio,1,nuevas.length,7).setNumberFormat('@').setValues(nuevas.map(f=>f.map(limpiar)))
    for(let i=fechas.length-1;i>=0;){
      if(fechas[i][0]!==p.fecha){i--;continue}
      const finBloque=i
      while(i>=0&&fechas[i][0]===p.fecha)i--
      hoja.deleteRows(i+3,finBloque-i)
    }
    SpreadsheetApp.flush()
  }finally{invalidarEvolutivo()}
  return { combinaciones: nuevas.length }
}

function leerFiltros() {
  const hoja = libro().getSheetByName(HOJA_CONFIG)
  const valores = hoja && hoja.getLastRow() >= 2 ? hoja.getRange(2,1,1,3).getValues()[0] : ['','','']
  const catalogo=cacheEvolutivo('catalogo',()=>{
  const regiones = new Map(), tipos = new Map()
  metadatosSegmentados().forEach(f=>{
    if(String(f[2]).indexOf('id:')===0) regiones.set(String(f[2]),String(f[4]))
    if(f[3]) tipos.set(String(f[3]),String(f[5]))
  })
  const opciones = m => Array.from(m, ([valor,nombre])=>({valor,nombre})).sort((a,b)=>a.nombre.localeCompare(b.nombre))
  return {regiones:opciones(regiones),tipos:opciones(tipos)}
  })
  return {...catalogo,filtros:{region:listaFiltro(valores[0]).filter(v=>catalogo.regiones.some(x=>x.valor===v)),tipoTrabajo:listaFiltro(valores[1]).filter(v=>catalogo.tipos.some(x=>x.valor===v))},actualizadoEn:String(valores[2])}
}

function listaFiltro(v) {
  if (Array.isArray(v)) return [...new Set(v.filter(x=>typeof x==='string'&&x))]
  if (!v) return []
  try { const a=JSON.parse(String(v)); if(Array.isArray(a)) return listaFiltro(a) } catch(e) {}
  return [String(v)]
}
function guardarFiltros(p) {
  const f=p.filtros||{}, actual=leerFiltros(), region=listaFiltro(f.region), tipo=listaFiltro(f.tipoTrabajo)
  if(region.some(v=>!actual.regiones.some(x=>x.valor===v))||tipo.some(v=>!actual.tipos.some(x=>x.valor===v))) throw new Error('Filtro inválido.')
  let hoja=libro().getSheetByName(HOJA_CONFIG)
  if(!hoja) hoja=libro().insertSheet(HOJA_CONFIG)
  hoja.getRange(1,1,2,3).setNumberFormat('@').setValues([['region','tipoTrabajo','actualizadoEn'],[JSON.stringify(region),JSON.stringify(tipo),new Date().toISOString()]])
  return leerFiltros()
}
function leerHistoricoFiltrado(p) {
  const f=p.filtros||leerFiltros().filtros, regiones=listaFiltro(f.region), tipos=listaFiltro(f.tipoTrabajo)
  return cacheEvolutivo(JSON.stringify([regiones.slice().sort(),tipos.slice().sort(),Boolean(p.soloUltima)]),()=>calcularHistoricoFiltrado(regiones,tipos,p.soloUltima))
}
function consultarEvolutivo(p){
  const config=p.filtros?guardarFiltros(p):leerFiltros()
  return {config,...leerHistoricoFiltrado({filtros:config.filtros,soloUltima:p.soloUltima})}
}
function calcularHistoricoFiltrado(regiones,tipos,soloUltima){
  const todas=metadatosSegmentados(), ultima=todas.reduce((a,b)=>!a||String(b[1])>String(a[1])?b:a,null)
  const fechas=new Map()
  const hoja=libro().getSheetByName(HOJA_SEGMENTOS)
  const indices=[]
  const multiple=regiones.length>1||tipos.length>1
  const fechasConBase=new Set()
  todas.forEach((r,i)=>{
    const k=String(r[0]), region=String(r[2]), tipo=String(r[3])
    if(soloUltima&&k!==String(ultima[0]))return
    if(region.indexOf('base:id:')===0)fechasConBase.add(k)
    if(!fechas.has(k))fechas.set(k,[])
    const coincide=multiple?region.indexOf('base:id:')===0&&(!regiones.length||regiones.includes(region.slice(5)))&&(!tipos.length||tipos.includes(tipo)):region===(regiones[0]||'')&&tipo===(tipos[0]||'')
    if(coincide)indices.push(i)
  })
  // Agrupar lecturas cercanas para reducir llamadas a Sheets.
  const grupos=[]
  for(let i=0;i<indices.length;){
    const desde=indices[i], seleccion=[desde];i++
    while(i<indices.length&&indices[i]-seleccion[seleccion.length-1]<=4){seleccion.push(indices[i++])}
    grupos.push(seleccion)
  }
  const bloques=grupos.length>12?[indices]:grupos
  bloques.forEach(seleccion=>{
    const desde=seleccion[0]
    const valores=hoja.getRange(desde+2,7,seleccion[seleccion.length-1]-desde+1,1).getValues()
    seleccion.forEach(j=>{const r=[...todas[j],valores[j-desde][0]];fechas.get(String(r[0])).push(r)})
  })
  const filas=[], fechasSinBase=[]
  fechas.forEach((rs,fecha)=>{
    if(regiones.length<=1&&tipos.length<=1){
      const r=rs.find(r=>String(r[2])===(regiones[0]||'')&&String(r[3])===(tipos[0]||''))
      if(r)filas.push(Object.assign(JSON.parse(r[6]),{fecha,actualizadoEn:String(r[1])}))
      return
    }
    const bases=rs.filter(r=>String(r[2]).indexOf('base:id:')===0)
    if(!fechasConBase.has(fecha)){fechasSinBase.push(fecha);return}
    const registros=[]
    bases.forEach(r=>{
      if(regiones.length&&!regiones.includes(String(r[2]).slice(5)))return
      if(tipos.length&&!tipos.includes(String(r[3])))return
      JSON.parse(r[6]).base.forEach(b=>registros.push({clave:b[0],estado:b[1]?'asignada':'registrada',ut:b[2],gpsValido:Boolean(b[3])}))
    })
    if(registros.length)filas.push(Object.assign(calcularMetricasMultiple(registros),{fecha,actualizadoEn:String(rs[0][1])}))
  })
  return {filas,fechasSinBase,ultimaFecha:ultima?String(ultima[0]):null}
}
function sumaMultiple(lista,campo){return lista.reduce((total,item)=>total+(Number(item[campo])||0),0)}
function dividirMultiple(a,b){return b>0?a/b:0}
function calcularMetricasMultiple(registros) {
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

    const clave = r.clave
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
    l.porcentaje = dividirMultiple(l.asignados, l.asignados + l.registrados)
  })

  const sinAsignacion = localidades.filter((l) => l.asignados === 0 && l.registrados > 0)
  const parciales = localidades.filter((l) => l.asignados > 0 && l.registrados > 0)
  const completas = localidades.filter((l) => l.asignados > 0 && l.registrados === 0)
  const sinAsignacion10 = sinAsignacion.filter((l) => l.registrados >= 10)
  const bajaAsignacion = parciales.filter((l) => l.porcentaje < 0.5)

  const clientesSinAsignacion = sumaMultiple(sinAsignacion, 'registrados')
  const registradosParciales = sumaMultiple(parciales, 'registrados')
  const asignadosParciales = sumaMultiple(parciales, 'asignados')
  const asignadosCompletos = sumaMultiple(completas, 'asignados')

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
    porcentajeParcial: dividirMultiple(asignadosParciales, asignadosParciales + registradosParciales),
    locCompletas: completas.length,
    asignadosCompletos,
    totalAsignados,
    totalRegistrados,
    totalOperar,
    porcentajeAsignacion: dividirMultiple(totalAsignados, totalOperar),
    promedioCompleta: dividirMultiple(asignadosCompletos, completas.length),
    promedioAsignadoParcial: dividirMultiple(asignadosParciales, parciales.length),
    promedioRegistradoParcial: dividirMultiple(registradosParciales, parciales.length),
    promedioSinAsignacion: dividirMultiple(clientesSinAsignacion, sinAsignacion.length),
    locSinAsignacion10: sinAsignacion10.length,
    clientesSinAsignacion10: sumaMultiple(sinAsignacion10, 'registrados'),
    locBajaAsignacion: bajaAsignacion.length,
    registradosBaja: sumaMultiple(bajaAsignacion, 'registrados'),
    asignadosBaja: sumaMultiple(bajaAsignacion, 'asignados'),
    totalUT: mapaUT.size,
    utConAsignacion,
    utSinAsignacion,
    totalAsignadoUT,
    ordenesAsignadasPorUT: dividirMultiple(totalAsignadoUT, utConAsignacion),
  }
}


// Configuraciones independientes del histórico, una propiedad por tabla.
const PREFIJO_TABLA_ANALISIS = 'TABLA_ANALISIS_'
function leerTablasAnalisis() {
  const props = PropertiesService.getScriptProperties().getProperties()
  return {tablas:Object.keys(props).filter(k=>k.indexOf(PREFIJO_TABLA_ANALISIS)===0).sort().map(k=>JSON.parse(props[k]))}
}
function validarIdTabla(id) {
  if(typeof id!=='string'||! /^[a-zA-Z0-9-]{1,80}$/.test(id)) throw new Error('Identificador de tabla inválido.')
}
function guardarTablaAnalisis(p) {
  const t=p.tabla
  if(!t||typeof t.nombre!=='string'||!t.nombre.trim()||t.nombre.length>100||!Array.isArray(t.claves)||!Array.isArray(t.calculos)||t.claves.length>50||t.calculos.length>30) throw new Error('Configuración de tabla inválida.')
  validarIdTabla(t.id)
  if(!['all','7','15','30','custom'].includes(t.periodo)||!['rows','columns'].includes(t.orientacion)||!['none','line','bar'].includes(t.grafico)) throw new Error('Opciones de tabla inválidas.')
  const json=JSON.stringify(t)
  if(Utilities.newBlob(json).getBytes().length>8500) throw new Error('La configuración es demasiado grande.')
  const props=PropertiesService.getScriptProperties()
  const key=PREFIJO_TABLA_ANALISIS+t.id
  if(!props.getProperty(key)&&leerTablasAnalisis().tablas.length>=30) throw new Error('Se permiten hasta 30 tablas compartidas.')
  props.setProperty(key,json)
  return leerTablasAnalisis()
}
function eliminarTablaAnalisis(p) {
  validarIdTabla(p.id)
  PropertiesService.getScriptProperties().deleteProperty(PREFIJO_TABLA_ANALISIS+p.id)
  return leerTablasAnalisis()
}
