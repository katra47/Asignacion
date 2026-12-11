import { useState } from 'react'
import { configurado } from './api'
import Header from './header/Header'
import CargarExcel from './CargarExcel'
import Evolutivo from './evolutivo/Evolutivo'
import HistoricoEvolutivo from './evolutivo/HistoricoEvolutivo'
import DetalleIndicador from './evolutivo/DetalleIndicador'

export default function App() {
  const [pestana, setPestana] = useState('cargar')
  const [detalle, setDetalle] = useState(null)

  function cambiarPestana(nuevaPestana) {
    setPestana(nuevaPestana)
    window.scrollTo(0, 0)
  }

  function verDetalle(indicador) {
    setDetalle(indicador)
    cambiarPestana('detalleIndicador')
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