
import './Header.css'
import logo from'./Logo-Energuate.png'

export default function Header({ pestana, setPestana }) {
  return (
    <header className="header-corporativo">
      <div className="header-contenido">

        <div className="header-marca">
          <img
            src={logo}
            alt="Energuate"
            className="header-logo"
          />
        </div>

        <h1 className="header-titulo">
          {pestana === 'cargar'
            ? 'Cargar archivo Excel'
            : 'Evolutivo'}
        </h1>

        <nav className="header-navegacion">

          <button
            className={`header-opcion ${pestana === 'cargar' ? 'seleccionada' : ''}`}
            onClick={() => setPestana('cargar')}
          >
            <svg viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6M12 18v-7M9 14l3-3 3 3" />
            </svg>

            Cargar archivo Excel
          </button>

          <button
            className={`header-opcion ${pestana === 'historico' ? 'seleccionada' : ''}`}
            onClick={() => setPestana('historico')}
          >
            <svg viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2">
              <path d="m3 17 6-6 4 4 8-8" />
              <path d="M15 7h6v6" />
            </svg>

            Evolutivo
          </button>

        </nav>

        <div className="header-perfil">

          <div className="header-avatar">U</div>

          <div className="header-usuario">
            <strong>Usuario Energuate</strong>
            <span>Administrador</span>
          </div>

          <svg className="header-flecha"
            viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2">
            <path d="m6 9 6 6 6-6" />
          </svg>

        </div>

      </div>

      <div className="header-colores">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
    </header>
  )
}
