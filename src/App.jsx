import { useEffect, useState } from 'react'
import { configurado } from './api'
import Header from './header/Header'
import CargarExcel from './CargarExcel'
import Evolutivo from './evolutivo/Evolutivo'
import HistoricoEvolutivo from './evolutivo/HistoricoEvolutivo'
import DetalleIndicador from './evolutivo/DetalleIndicador'

const rutas = { cargar: '/cargar-excel', historico: '/evolutivo', historicoEvolutivo: '/historico', detalleIndicador: '/evolutivo/detalle' }
function leerRuta() {
  const ruta = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/'
  if (ruta === '/evolutivo') return 'historico'
  if (ruta === '/historico' || ruta === '/evolutivo/historico') return 'historicoEvolutivo'
  if (ruta === '/evolutivo/detalle') return window.history.state?.detalle ? 'detalleIndicador' : 'historico'
  return 'cargar'
}

export default function App() {
  const [pestana, setPestana] = useState(leerRuta)
  const [detalle, setDetalle] = useState(() => window.history.state?.detalle ?? null)

  useEffect(() => {
    const sincronizar = () => {
      const nueva = leerRuta()
      setPestana(nueva)
      setDetalle(window.history.state?.detalle ?? null)
      if (window.location.pathname === rutas.detalleIndicador && nueva !== 'detalleIndicador') {
        window.history.replaceState(null, '', rutas.historico)
      }
    }
    sincronizar()
    window.addEventListener('popstate', sincronizar)
    return () => window.removeEventListener('popstate', sincronizar)
  }, [])

  function cambiarPestana(nuevaPestana, indicador = null) {
    const ruta = rutas[nuevaPestana]
    if (!ruta) return
    const estado = indicador ? { detalle: indicador } : null
    if (window.location.pathname !== ruta) window.history.pushState(estado, '', ruta)
    else window.history.replaceState(estado, '', ruta)
    setDetalle(indicador)
    setPestana(nuevaPestana)
    window.scrollTo(0, 0)
  }

  function verDetalle(indicador) {
    cambiarPestana('detalleIndicador', indicador)
  }

  // Las pantallas que cuelgan del Evolutivo mantienen resaltada esa opción del menú.
  const pestanaMenu = ['historicoEvolutivo', 'detalleIndicador'].includes(pestana)
    ? 'historico'
    : pestana

  return (
    <>
      <Header pestana={pestanaMenu} setPestana={cambiarPestana} />

      <div
        className={`pagina ${
          pestana !== 'cargar' ? 'pagina-evolutivo' : ''
        }`}
      >

        <main>

          {!configurado ? (

            <p className="estado error" role="alert">
              Falta la configuración de la API.
              Verifica VITE_APPS_SCRIPT_URL y VITE_CLAVE_API
              en el archivo .env.
            </p>

          ) : pestana === 'cargar' ? (

            <CargarExcel />

          ) : pestana === 'historicoEvolutivo' ? (

            <HistoricoEvolutivo
              onVolver={() => cambiarPestana('historico')}
            />

          ) : pestana === 'detalleIndicador' && detalle ? (

            <DetalleIndicador
              indicador={detalle}
              onVolver={() => cambiarPestana('historico')}
            />

          ) : (

            <Evolutivo
              onVerHistorico={() => cambiarPestana('historicoEvolutivo')}
              onVerDetalle={verDetalle}
            />

          )}

        </main>

      </div>
    </>
  )
}