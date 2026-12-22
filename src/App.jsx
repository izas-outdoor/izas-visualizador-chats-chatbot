import { useState, useEffect } from 'react'
import ChatList from './ChatList'
import ChatViewer from './ChatViewer'
import Login from './Login'
import StatsPage from './StatsPage'
import { supabase, supabaseConfigError } from './supabaseClient'
import { Icon, ThemeToggle } from './theme'
import { useSessions } from './useSessions'

export default function App() {
  // Enlace directo desde el email de aviso: ?session=<id> abre ese chat ya
  // seleccionado, sin tener que buscarlo a mano en la bandeja.
  const [selectedId, setSelectedId] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('session') || null
  })

  // 'inbox' = bandeja de chats (comportamiento de siempre), 'stats' = panel
  // de estadísticas a pantalla completa.
  const [view, setView] = useState('inbox')

  // undefined = comprobando si hay sesión, null = sin sesión (mostrar login)
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    // Si faltan las variables de entorno, saltamos el login: la propia app ya
    // muestra un aviso claro de configuración en vez de una pantalla de login rota.
    if (supabaseConfigError) {
      setSession({ skipAuth: true })
      return
    }

    supabase.auth.getSession().then(({ data }) => setSession(data.session))

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  // La lista se carga una sola vez aquí (y no en ChatList) para no volver a
  // descargarla cada vez que se cambia de pestaña.
  const list = useSessions({ enabled: !!session })

  if (session === undefined) {
    return <div className="auth-loading">Cargando…</div>
  }

  if (!session) {
    return <Login />
  }

  return (
    <div className="app-shell">
      <div className="app-tabs">
        <button
          type="button"
          className={`app-tab ${view === 'inbox' ? 'active' : ''}`}
          onClick={() => setView('inbox')}
        >
          <Icon name="forum" />
          <span className="app-tab-label">Bandeja</span>
        </button>
        <button
          type="button"
          className={`app-tab ${view === 'stats' ? 'active' : ''}`}
          onClick={() => setView('stats')}
        >
          <Icon name="bar_chart" />
          <span className="app-tab-label">Estadísticas</span>
        </button>
        <div className="app-tabs-actions">
          <ThemeToggle />
          <button
            type="button"
            className="icon-btn"
            onClick={() => supabase.auth.signOut()}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <Icon name="logout" />
          </button>
        </div>
      </div>

      <div className="app-body">
        {view === 'stats' ? (
          <StatsPage />
        ) : (
          <div className="layout">
            <ChatList
              {...list}
              onSelect={(id) => setSelectedId(id)}
              selectedId={selectedId}
            />

            {/* Pasamos la clase 'mobile-open' como prop en lugar de envolverlo en un div extra.
              Esto mantiene el CSS Grid/Flexbox limpio.
            */}
            <ChatViewer
              sessionId={selectedId}
              onBack={() => setSelectedId(null)}
              className={selectedId ? 'mobile-open' : ''}
            />
          </div>
        )}
      </div>
    </div>
  )
}
