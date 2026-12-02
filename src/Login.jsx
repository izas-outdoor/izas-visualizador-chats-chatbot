import { useState } from 'react'
import { supabase } from './supabaseClient'
import { ThemeToggle } from './theme'

// Login "de equipo": una única cuenta de Supabase Auth compartida por todos
// los agentes. Al usuario solo se le pide el PIN; el email va fijo.
const PANEL_EMAIL = 'panel@izas-outdoor.com'

export default function Login() {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const { error } = await supabase.auth.signInWithPassword({ email: PANEL_EMAIL, password: pin })

    if (error) setError('PIN incorrecto.')
    setLoading(false)
  }

  return (
    <div className="login-screen">
      <ThemeToggle className="login-theme-toggle" />
      <form className="login-card" onSubmit={handleSubmit}>
        <p className="login-eyebrow">IZAS Outdoor</p>
        <h1 className="login-title">Visualizador de chats</h1>
        <p className="login-subtitle">Introduce el PIN del equipo</p>

        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          className="login-input"
          placeholder="PIN"
          aria-label="PIN del equipo"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          autoFocus
        />

        {error && <p className="login-error" role="alert">{error}</p>}

        <button type="submit" className="login-button" disabled={loading || !pin}>
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}
