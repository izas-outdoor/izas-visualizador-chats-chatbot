import { createContext, useCallback, useContext, useEffect, useState } from 'react'

// Tema claro/oscuro. Si el agente no ha elegido ninguno, se sigue el del
// sistema; si lo cambia con el botón, se recuerda en este navegador.
// (index.html aplica el tema antes de cargar React para que no parpadee.)
const STORAGE_KEY = 'izas_viz_theme'

function readStoredTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

const systemQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)')
const systemTheme = () => (systemQuery()?.matches ? 'dark' : 'light')

const ThemeContext = createContext({ theme: 'light', toggleTheme: () => {} })

export function ThemeProvider({ children }) {
  const [stored, setStored] = useState(readStoredTheme)
  const [system, setSystem] = useState(systemTheme)

  useEffect(() => {
    const query = systemQuery()
    if (!query) return
    const onChange = (e) => setSystem(e.matches ? 'dark' : 'light')
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const theme = stored || system

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  }, [theme])

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setStored(next)
    try { localStorage.setItem(STORAGE_KEY, next) } catch { /* sin almacenamiento: dura hasta recargar */ }
  }, [theme])

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)

// Icono de Material Symbols Outlined (la fuente se carga en index.html).
export function Icon({ name, className = '' }) {
  return <span className={`icon material-symbols-outlined ${className}`} aria-hidden="true">{name}</span>
}

export function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme()
  const label = theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'
  return (
    <button type="button" className={`icon-btn ${className}`} onClick={toggleTheme} title={label} aria-label={label}>
      <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} />
    </button>
  )
}
