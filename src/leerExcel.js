import * as XLSX from 'xlsx'

const dos = (n) => String(n).padStart(2, '0')

function texto(fecha) {
  // Redondea al segundo: SheetJS puede traer fracciones por la zona horaria.
  const d = new Date(Math.round(fecha.getTime() / 1000) * 1000)
  const dia = `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
  const hora = `${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`
  return hora === '00:00:00' ? dia : `${dia} ${hora}`
}

function celda(valor) {
  if (valor instanceof Date) return texto(valor)
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : ''
  if (typeof valor === 'boolean') return valor
  return valor == null ? '' : String(valor)
}

// Lee la primera hoja del .xlsx y devuelve una matriz rectangular lista para enviar.
export async function leerExcel(archivo) {
  const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array', cellDates: true })
  const hoja = libro.Sheets[libro.SheetNames[0]]
  if (!hoja) throw new Error('El archivo no tiene hojas.')

  const crudo = XLSX.utils.sheet_to_json(hoja, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  })
  if (crudo.length < 2) throw new Error('La hoja no contiene información suficiente.')

  const columnas = crudo.reduce((max, fila) => Math.max(max, fila.length), 0)
  return crudo.map((fila, i) => {
    const salida = new Array(columnas)
    for (let c = 0; c < columnas; c++) {
      const valor = celda(fila[c])
      salida[c] = i === 0 ? String(valor).trim() : valor
    }
    return salida
  })
}
