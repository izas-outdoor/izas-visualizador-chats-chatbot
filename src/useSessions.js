import { useEffect, useState, useCallback } from 'react'
import { supabase, supabaseConfigError } from './supabaseClient'

// Supabase/PostgREST limita cada respuesta a 1000 filas, así que traemos la
// lista en páginas en vez de un límite fijo.
const PAGE_SIZE = 1000

// La lista sale de la vista chat_sessions_list (ver SUPABASE_VISUALIZADOR.sql):
// solo lo que pinta la bandeja, sin las conversaciones completas. La
// conversación de un chat la carga el visor al abrirlo.
const LIST_VIEW = 'chat_sessions_list'
const LIST_COLUMNS = 'session_id, category, updated_at, email_status, email_due_at, message_count, last_content, last_marker'

function describeError(error) {
  if (error?.code === '42P01' || /chat_sessions_list/.test(error?.message || '')) {
    return 'Falta preparar la base de datos: ejecuta SUPABASE_VISUALIZADOR.sql en Supabase.'
  }
  return 'No se pudieron cargar los chats: ' + (error?.message || 'error desconocido')
}

const byUpdatedDesc = (a, b) => new Date(b.updated_at) - new Date(a.updated_at)

// Carga la lista de chats y la mantiene al día por realtime. Se usa una sola
// vez en App, para no volver a descargarla al cambiar de pestaña. enabled=false
// mientras no haya sesión iniciada (sin sesión, el RLS devolvería la lista vacía).
export function useSessions({ enabled = true } = {}) {
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(supabaseConfigError)

  const fetchSessions = useCallback(async () => {
    if (supabaseConfigError) { setLoading(false); return }
    setLoading(true)

    let all = []
    let from = 0

    while (true) {
      const { data, error } = await supabase
        .from(LIST_VIEW)
        .select(LIST_COLUMNS)
        .order('updated_at', { ascending: false })
        .range(from, from + PAGE_SIZE - 1)

      if (error) {
        setError(describeError(error))
        setLoading(false)
        return
      }

      all = all.concat(data)
      if (data.length < PAGE_SIZE) break
      from += PAGE_SIZE
    }

    setError(null)
    setSessions(all)
    setLoading(false)
  }, [])

  // Realtime avisa de cambios en la tabla (las vistas no emiten eventos): en
  // vez de recargar todo, pedimos a la vista solo la fila que ha cambiado.
  const applyRealtimeChange = useCallback(async (payload) => {
    if (payload.eventType === 'DELETE') {
      setSessions(prev => prev.filter(s => s.session_id !== payload.old.session_id))
      return
    }

    const sessionId = payload.new?.session_id
    if (!sessionId) return
    const { data: row, error } = await supabase
      .from(LIST_VIEW)
      .select(LIST_COLUMNS)
      .eq('session_id', sessionId)
      .single()
    if (error || !row) return

    setSessions(prev => {
      const idx = prev.findIndex(s => s.session_id === row.session_id)
      const next = idx === -1 ? [...prev, row] : prev.map((s, i) => (i === idx ? row : s))
      return next.sort(byUpdatedDesc)
    })
  }, [])

  useEffect(() => {
    if (!enabled) return
    fetchSessions()
    if (supabaseConfigError) return

    const subscription = supabase
      .channel('public:chat_sessions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_sessions' }, applyRealtimeChange)
      .subscribe()

    return () => supabase.removeChannel(subscription)
  }, [enabled, fetchSessions, applyRealtimeChange])

  return { sessions, loading, error, refetch: fetchSessions }
}

// Busca en la base de datos (id de sesión y texto de todos los mensajes) y
// devuelve los session_id que coinciden.
export async function searchSessionIds(term) {
  // % y _ son comodines en ILIKE: los escapamos para buscar el texto tal cual.
  const safe = term.replace(/[\\%_]/g, '\\$&')
  const { data, error } = await supabase.rpc('search_chat_sessions', { term: safe })
  if (error) throw error
  return new Set((data || []).map(row => (typeof row === 'string' ? row : Object.values(row)[0])))
}
