import { useState, useMemo, useEffect, useRef } from 'react'
import { supabaseConfigError } from './supabaseClient'
import { formatSpainTime, getDateLabel, isDifferentDay, toLocalDateString } from './time'
import { cleanPreview, highlight } from './format'
import StatsBar from './StatsBar'
import { isUnread, markSeen } from './unread'
import { searchSessionIds } from './useSessions'
import { emailFailed } from './CustomerEmailBar'
import { Icon } from './theme'

// Se pintan los chats por tramos: con miles de elementos de golpe la lista va lenta.
const RENDER_STEP = 150

export default function ChatList({ sessions, loading, error, refetch, onSelect, selectedId, onSignOut }) {

  // --- FILTROS ---
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)

  // --- BÚSQUEDA (en la base de datos, con una pequeña espera mientras se escribe) ---
  const [searchIds, setSearchIds] = useState(null) // Set de session_id, o null si no hay búsqueda
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(null)

  useEffect(() => {
    const term = searchTerm.trim()
    setSearchError(null)
    if (!term) { setSearchIds(null); setSearching(false); return }

    let cancelled = false
    setSearching(true)
    const timer = setTimeout(async () => {
      try {
        const ids = await searchSessionIds(term)
        if (!cancelled) setSearchIds(ids)
      } catch (err) {
        if (!cancelled) setSearchError('No se pudo buscar: ' + (err.message || 'error desconocido'))
      } finally {
        if (!cancelled) setSearching(false)
      }
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [searchTerm])

  // Categorías únicas para el selector
  const uniqueCategories = useMemo(() => {
    const cats = sessions.map(s => s.category).filter(Boolean)
    return [...new Set(cats)]
  }, [sessions])

  // --- FILTRADO ---
  const filteredSessions = useMemo(() => {
    const term = searchTerm.toLowerCase()
    return sessions.filter(session => {
      const matchCategory = categoryFilter === 'ALL' || session.category === categoryFilter

      const sessionDate = toLocalDateString(session.updated_at)
      const matchDate = !dateFilter || sessionDate === dateFilter

      // El id se filtra al instante; el texto de los mensajes, con el resultado de la base de datos.
      const matchSearch = !term.trim() ||
        session.session_id.toLowerCase().includes(term.trim()) ||
        (searchIds?.has(session.session_id) ?? false)

      const matchUnread = !unreadOnly || (session.session_id !== selectedId && isUnread(session))

      return matchCategory && matchDate && matchSearch && matchUnread
    })
  }, [sessions, categoryFilter, dateFilter, searchTerm, searchIds, unreadOnly, selectedId])

  // --- PINTADO POR TRAMOS ---
  const [visibleCount, setVisibleCount] = useState(RENDER_STEP)
  const listRef = useRef(null)
  const sentinelRef = useRef(null)
  const visibleSessions = filteredSessions.slice(0, visibleCount)

  // Al cambiar los filtros se vuelve al principio
  useEffect(() => { setVisibleCount(RENDER_STEP) }, [categoryFilter, dateFilter, searchTerm, unreadOnly])

  // Al acercarse al final de lo pintado, se añade otro tramo
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || visibleCount >= filteredSessions.length) return
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) setVisibleCount(c => c + RENDER_STEP) },
      { root: listRef.current, rootMargin: '600px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [visibleCount, filteredSessions.length])

  // Helpers visuales
  const isUrgentCat = (cat) => cat?.toUpperCase().includes('HUMANA')

  // Para una derivación, el último marcador de agente (lo calcula la vista)
  // dice si sigue abierta o ya se resolvió. Devuelve null si no es una derivación.
  const getHandoffState = (session) => {
    if (!isUrgentCat(session.category)) return null
    return session.last_marker === 'cierre' ? 'resuelta' : 'abierta'
  }

  const getBadgeClass = (session) => {
    const handoff = getHandoffState(session)
    if (handoff === 'resuelta') return 'badge resolved'
    if (handoff === 'abierta') return 'badge urgent'
    return isUrgentCat(session.category) ? 'badge urgent' : 'badge general'
  }

  const getBadgeLabel = (session) => {
    const handoff = getHandoffState(session)
    if (handoff === 'resuelta') return 'Resuelta'
    if (handoff === 'abierta') return 'Derivación'
    return session.category || 'Sin etiqueta'
  }

  const clearFilters = () => { setSearchTerm(''); setDateFilter(''); setCategoryFilter('ALL'); setUnreadOnly(false) }

  // Fecha de hoy en formato YYYY-MM-DD (huso horario local), igual que el <input type="date">
  const todayStr = useMemo(() => toLocalDateString(new Date()), [])

  const toggleToday = () => setDateFilter(dateFilter === todayStr ? '' : todayStr)
  const toggleDerivacion = () => setCategoryFilter(categoryFilter === 'DERIVACION_HUMANA' ? 'ALL' : 'DERIVACION_HUMANA')
  const toggleUnread = () => setUnreadOnly(u => !u)

  const hasActiveFilters = searchTerm || dateFilter || categoryFilter !== 'ALL' || unreadOnly

  const openSession = (s) => {
    markSeen(s)
    onSelect(s.session_id)
  }

  return (
    <div className="chat-list" ref={listRef}>

      {/* --- HEADER CON CONTROLES --- */}
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <h3 className="sidebar-title">
            Bandeja de entrada
            {hasActiveFilters && !loading && (
              <span className="results-count"> · {searching ? 'buscando…' : `${filteredSessions.length} de ${sessions.length}`}</span>
            )}
          </h3>
          {onSignOut && (
            <button type="button" className="sign-out-btn" onClick={onSignOut} title="Cerrar sesión">
              <Icon name="logout" />
            </button>
          )}
        </div>

        <StatsBar sessions={sessions} />

        <div className="quick-filters">
          <button
            type="button"
            className={`quick-filter-chip ${dateFilter === todayStr ? 'active' : ''}`}
            onClick={toggleToday}
          >
            Hoy
          </button>
          <button
            type="button"
            className={`quick-filter-chip urgent ${categoryFilter === 'DERIVACION_HUMANA' ? 'active' : ''}`}
            onClick={toggleDerivacion}
          >
            Derivación
          </button>
          <button
            type="button"
            className={`quick-filter-chip ${unreadOnly ? 'active' : ''}`}
            onClick={toggleUnread}
          >
            No leídos
          </button>
        </div>

        <div className="sidebar-controls">
          <input
            type="text"
            placeholder="Buscar en chats…"
            aria-label="Buscar en chats"
            className="sidebar-input"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchError && <p className="search-error" role="alert">{searchError}</p>}

          <input
            type="date"
            className="sidebar-input"
            aria-label="Filtrar por día"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />

          <select
            className="sidebar-input"
            aria-label="Filtrar por etiqueta"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">Todas las etiquetas</option>
            {uniqueCategories.map(cat => (
              <option key={cat} value={cat}>
                {cat === 'DERIVACION_HUMANA' ? 'Derivación humana' : cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* --- ESTADOS: ERROR / CARGA / VACÍO --- */}
      {error && (
        <div className="list-state list-error">
          <p>{error}</p>
          {!supabaseConfigError && (
            <button className="link-btn" onClick={refetch}>Reintentar</button>
          )}
        </div>
      )}

      {!error && loading && (
        <div className="list-state">
          <div className="spinner" />
          <p>Cargando chats…</p>
        </div>
      )}

      {/* --- LISTA DE RESULTADOS --- */}
      {!error && !loading && visibleSessions.map((s, i) => {
        const unread = selectedId !== s.session_id && isUnread(s)
        const showDateSeparator = isDifferentDay(s.updated_at, visibleSessions[i - 1]?.updated_at)
        const dateLabel = showDateSeparator ? getDateLabel(s.updated_at) : null

        return (
          <div key={s.session_id}>
            {showDateSeparator && dateLabel && (
              <div className="list-date-separator"><span>{dateLabel}</span></div>
            )}
            <div
              className={`chat-item ${selectedId === s.session_id ? 'active' : ''} ${unread ? 'unread' : ''}`}
              onClick={() => openSession(s)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSession(s) } }}
            >
              {unread && <span className="unread-dot" aria-label="No leído" />}
              <div className="chat-id">{highlight(s.session_id, searchTerm)}</div>
              <div className="chat-preview">{highlight(cleanPreview(s.last_content || ''), searchTerm)}</div>
              <div className="chat-meta">
                <span className={getBadgeClass(s)}>
                  {getBadgeLabel(s)}
                </span>
                {emailFailed(s) && <span className="badge urgent">Correo no enviado</span>}
                <span className="meta-right">
                  <span className="msg-count">{s.message_count ?? 0} msg</span>
                  <span className="num">{formatSpainTime(s.updated_at)}</span>
                </span>
              </div>
            </div>
          </div>
        )
      })}

      {!error && !loading && visibleCount < filteredSessions.length && (
        <div ref={sentinelRef} className="list-state"><div className="spinner" /></div>
      )}

      {!error && !loading && !searching && filteredSessions.length === 0 && (
        <div className="list-state empty-state">
          <p>No se encontraron chats.</p>
          <button className="link-btn" onClick={clearFilters}>Limpiar filtros</button>
        </div>
      )}
    </div>
  )
}
