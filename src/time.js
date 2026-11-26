export function formatSpainTime(timestamp) {
  return new Date(timestamp).toLocaleString('es-ES', {
    timeZone: 'Europe/Madrid',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// Fecha YYYY-MM-DD en hora local, igual que el valor de un <input type="date">.
// (No vale cortar el ISO por la "T": va en UTC y de madrugada da el día anterior.)
export function toLocalDateString(value) {
  if (!value) return ''
  const d = new Date(value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Para cada mensaje, la fecha del último anterior que SÍ la tiene: los
// separadores de día no deben dispararse por un hueco sin fecha en medio.
export function previousDates(messages) {
  let last
  return messages.map(m => {
    const previous = last
    if (m?.timestamp) last = m.timestamp
    return previous
  })
}

// "Hoy" / "Ayer" / fecha completa, para separadores de fecha en listas de mensajes o chats.
export function getDateLabel(isoString) {
  if (!isoString) return null
  const date = new Date(isoString)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)

  if (date.toDateString() === today.toDateString()) return 'Hoy'
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer'
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function isDifferentDay(currentIso, prevIso) {
  if (!currentIso) return false
  if (!prevIso) return true
  return new Date(currentIso).toDateString() !== new Date(prevIso).toDateString()
}
