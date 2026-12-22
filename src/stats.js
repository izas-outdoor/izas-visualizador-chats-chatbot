// Agregados para la pestaña de Estadísticas. Los calcula la base de datos
// (función chat_stats de SUPABASE_VISUALIZADOR.sql, con las horas en Madrid)
// y aquí solo se les da la forma que esperan las gráficas.

export const FEEDBACK_YES = 'Sí, gracias'
export const FEEDBACK_NO = 'No, necesito más ayuda'

const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKDAY_LABELS = { Mon: 'Lunes', Tue: 'Martes', Wed: 'Miércoles', Thu: 'Jueves', Fri: 'Viernes', Sat: 'Sábado', Sun: 'Domingo' }
const WEEKDAY_SHORT = { Mon: 'Lun', Tue: 'Mar', Wed: 'Mié', Thu: 'Jue', Fri: 'Vie', Sat: 'Sáb', Sun: 'Dom' }

const MONTH_ORDER = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_LABELS = { Jan: 'Enero', Feb: 'Febrero', Mar: 'Marzo', Apr: 'Abril', May: 'Mayo', Jun: 'Junio', Jul: 'Julio', Aug: 'Agosto', Sep: 'Septiembre', Oct: 'Octubre', Nov: 'Noviembre', Dec: 'Diciembre' }
const MONTH_SHORT = { Jan: 'Ene', Feb: 'Feb', Mar: 'Mar', Apr: 'Abr', May: 'May', Jun: 'Jun', Jul: 'Jul', Aug: 'Ago', Sep: 'Sep', Oct: 'Oct', Nov: 'Nov', Dec: 'Dic' }

const TOP_N = 8

// raw = resultado de chat_stats(): byWeekday usa 1 = lunes … 7 = domingo,
// byHour 0–23 y byMonth 1–12, como claves de texto.
export function buildStats(raw = {}) {
  const count = (obj, key) => Number(obj?.[key] ?? obj?.[String(key)] ?? 0)

  // --- Etiquetas: ranking descendente, top 8 + resto plegado en "Otras" ---
  const categoryEntries = Object.entries(raw.categories || {}).sort((a, b) => b[1] - a[1])
  const categories = categoryEntries.slice(0, TOP_N).map(([name, n]) => ({ name, count: Number(n) }))
  const restCount = categoryEntries.slice(TOP_N).reduce((sum, [, n]) => sum + Number(n), 0)
  if (restCount > 0) categories.push({ name: 'Otras', count: restCount })

  return {
    totalSessions: Number(raw.totalSessions || 0),
    totalMessages: Number(raw.totalMessages || 0),
    totalUserMessages: Number(raw.totalUserMessages || 0),
    derivaciones: Number(raw.derivaciones || 0),
    categories,
    feedback: { yes: Number(raw.feedbackYes || 0), no: Number(raw.feedbackNo || 0) },
    byWeekday: WEEKDAY_ORDER.map((k, i) => ({ key: k, label: WEEKDAY_LABELS[k], short: WEEKDAY_SHORT[k], count: count(raw.byWeekday, i + 1) })),
    byHour: Array.from({ length: 24 }, (_, h) => ({ hour: h, label: `${String(h).padStart(2, '0')}:00`, count: count(raw.byHour, h) })),
    byMonth: MONTH_ORDER.map((k, i) => ({ key: k, label: MONTH_LABELS[k], short: MONTH_SHORT[k], count: count(raw.byMonth, i + 1) }))
  }
}
