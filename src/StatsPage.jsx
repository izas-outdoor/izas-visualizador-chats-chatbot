import { useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer, BarChart, Bar, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, LabelList, ReferenceDot
} from 'recharts'
import { supabase } from './supabaseClient'
import { buildStats, FEEDBACK_YES, FEEDBACK_NO } from './stats'
import { useTheme } from './theme'

// Un único color de marca para todas las gráficas de una sola serie (magnitud /
// tendencia): la identidad ya la da el eje, así que el color no necesita
// distinguir nada más. El rojo solo se usa para el "No" del feedback, que es
// una señal de estado (bien/mal), no una serie más. Colores de la guía de marca:
// lima oscuro sobre blanco y lima sobre #211F1F.
const PALETTES = {
  light: { accent: '#7E8F34', error: '#b91c1c', ink: '#211F1F', muted: '#6B6767', grid: 'rgba(33,31,31,.12)', dotRing: '#FFFFFF', hover: 'rgba(33,31,31,.05)' },
  dark: { accent: '#C3DB5B', error: '#ff8a80', ink: '#F1EDE6', muted: 'rgba(241,237,230,.64)', grid: 'rgba(241,237,230,.14)', dotRing: '#211F1F', hover: 'rgba(241,237,230,.06)' }
}
const NUM_FONT = "'Poppins', 'Helvetica Neue', Helvetica, Arial, sans-serif"

const numberFmt = new Intl.NumberFormat('es-ES')
const fmt = (n) => numberFmt.format(n)

function ChartTooltip({ active, payload, label, swatch }) {
  if (!active || !payload || !payload.length) return null
  const point = payload[0].payload
  const value = payload[0].value
  const name = point?.name ?? label
  return (
    <div className="chart-tooltip">
      <span className="chart-tooltip-key" style={{ background: swatch }} />
      <span className="chart-tooltip-value">{fmt(value)}</span>
      <span className="chart-tooltip-label">{name}</span>
    </div>
  )
}

// Tarjeta reutilizable: cada gráfica trae su "gemela" en tabla (accesibilidad
// y para poder leer valores exactos sin tener que pasar el ratón).
function ChartCard({ title, subtitle, table, children }) {
  const [showTable, setShowTable] = useState(false)
  return (
    <div className="stats-card">
      <div className="stats-card-header">
        <div>
          <h3 className="stats-card-title">{title}</h3>
          {subtitle && <p className="stats-card-subtitle">{subtitle}</p>}
        </div>
        {table && (
          <button type="button" className="table-toggle-btn" onClick={() => setShowTable(v => !v)}>
            {showTable ? 'Ver gráfica' : 'Ver tabla'}
          </button>
        )}
      </div>
      {showTable && table ? (
        <div className="stats-table-wrap">
          <table className="stats-table">
            <thead>
              <tr><th>{table.labelHeader}</th><th>{table.valueHeader}</th></tr>
            </thead>
            <tbody>
              {table.rows.map(r => (
                <tr key={r.label}><td>{r.label}</td><td>{fmt(r.value)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : children}
    </div>
  )
}

function KpiTile({ value, label, alert }) {
  return (
    <div className={`kpi-tile ${alert ? 'kpi-alert' : ''}`}>
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">{label}</span>
    </div>
  )
}

// Gráfica de tendencia (día de semana / hora / mes): área + línea suave de
// una sola serie, con el pico marcado y etiquetado (el resto de puntos no
// llevan número encima para no saturar).
function TrendChart({ data, xKey, colors }) {
  const C = colors
  const peak = useMemo(() => {
    if (data.length === 0) return null
    return data.reduce((max, d) => (d.count > max.count ? d : max), data[0])
  }, [data])

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 24, right: 12, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.accent} stopOpacity={0.22} />
            <stop offset="100%" stopColor={C.accent} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="0" vertical={false} stroke={C.grid} />
        <XAxis
          dataKey={xKey}
          tick={{ fontSize: 11, fill: C.muted, fontFamily: NUM_FONT }}
          axisLine={{ stroke: C.grid }}
          tickLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fontSize: 11, fill: C.muted, fontFamily: NUM_FONT }}
          axisLine={false}
          tickLine={false}
          width={38}
          allowDecimals={false}
        />
        <Tooltip
          cursor={{ stroke: C.grid, strokeWidth: 1 }}
          content={<ChartTooltip swatch={C.accent} />}
        />
        <Area
          type="monotone"
          dataKey="count"
          stroke={C.accent}
          strokeWidth={2}
          fill="url(#trendFill)"
          dot={false}
          activeDot={{ r: 5, fill: C.accent, stroke: C.dotRing, strokeWidth: 2 }}
          isAnimationActive={false}
        />
        {peak && peak.count > 0 && (
          <ReferenceDot
            x={peak[xKey]}
            y={peak.count}
            r={5}
            fill={C.accent}
            stroke={C.dotRing}
            strokeWidth={2}
            label={{ value: fmt(peak.count), position: 'top', fontSize: 11, fontWeight: 600, fill: C.ink, fontFamily: NUM_FONT }}
          />
        )}
      </AreaChart>
    </ResponsiveContainer>
  )
}

export default function StatsPage() {
  // Las cifras las calcula la base de datos (chat_stats): solo viaja el resultado.
  const [raw, setRaw] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    supabase.rpc('chat_stats').then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        setError(/chat_stats/.test(error.message || '')
          ? 'Falta preparar la base de datos: ejecuta SUPABASE_VISUALIZADOR.sql en Supabase.'
          : 'No se pudieron cargar las estadísticas: ' + error.message)
      } else {
        setRaw(data)
      }
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [])

  const stats = useMemo(() => buildStats(raw || {}), [raw])
  const { theme } = useTheme()
  const C = PALETTES[theme] || PALETTES.light

  const totalFeedback = stats.feedback.yes + stats.feedback.no
  const pctYes = totalFeedback > 0 ? Math.round((stats.feedback.yes / totalFeedback) * 100) : null

  return (
    <div className="stats-page">
      <div className="chat-header">
        <h2 className="stats-title">Estadísticas</h2>
      </div>

      <div className="stats-body">
        {error && <div className="list-state list-error"><p>{error}</p></div>}

        {!error && loading && (
          <div className="list-state">
            <div className="spinner" />
            <p>Cargando estadísticas…</p>
          </div>
        )}

        {!error && !loading && (
          <>
            <div className="stats-kpis">
              <KpiTile value={fmt(stats.totalSessions)} label="Conversaciones" />
              <KpiTile value={fmt(stats.totalUserMessages)} label="Mensajes de usuarios" />
              <KpiTile value={fmt(stats.derivaciones)} label="Derivaciones a agente" alert={stats.derivaciones > 0} />
              <KpiTile value={pctYes === null ? '—' : `${pctYes}%`} label="Satisfacción (Sí / valoraciones)" />
            </div>

            <div className="stats-grid">
              <ChartCard
                title="Conversaciones por etiqueta"
                subtitle="Top 8 categorías asignadas por la IA; el resto se agrupa en “Otras”"
                table={{
                  labelHeader: 'Etiqueta',
                  valueHeader: 'Conversaciones',
                  rows: stats.categories.map(c => ({ label: c.name, value: c.count }))
                }}
              >
                <ResponsiveContainer width="100%" height={Math.max(220, stats.categories.length * 34)}>
                  <BarChart
                    data={stats.categories}
                    layout="vertical"
                    margin={{ top: 4, right: 32, bottom: 4, left: 4 }}
                    barCategoryGap={10}
                  >
                    <CartesianGrid strokeDasharray="0" horizontal={false} stroke={C.grid} />
                    <XAxis type="number" hide allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={170}
                      tick={{ fontSize: 12, fill: C.ink }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip cursor={{ fill: C.hover }} content={<ChartTooltip swatch={C.accent} />} />
                    <Bar dataKey="count" fill={C.accent} radius={[0, 10, 10, 0]} maxBarSize={20} isAnimationActive={false}>
                      <LabelList dataKey="count" position="right" formatter={fmt} style={{ fill: C.muted, fontSize: 11, fontWeight: 600, fontFamily: NUM_FONT }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard
                title="Valoración de Manolín"
                subtitle='Clics en "¿Te he resuelto las dudas?"'
                table={{
                  labelHeader: 'Respuesta',
                  valueHeader: 'Clics',
                  rows: [{ label: FEEDBACK_YES, value: stats.feedback.yes }, { label: FEEDBACK_NO, value: stats.feedback.no }]
                }}
              >
                {totalFeedback === 0 ? (
                  <div className="stats-empty">Todavía no hay valoraciones registradas.</div>
                ) : (
                  <div className="feedback-panel">
                    <div className="feedback-legend">
                      <span className="feedback-legend-item"><i style={{ background: C.accent }} /> Sí, gracias ({fmt(stats.feedback.yes)})</span>
                      <span className="feedback-legend-item"><i style={{ background: C.error }} /> No, necesito más ayuda ({fmt(stats.feedback.no)})</span>
                    </div>
                    <div className="ratio-bar">
                      {stats.feedback.yes > 0 && (
                        <div
                          className="ratio-seg ratio-yes"
                          style={{ width: `${(stats.feedback.yes / totalFeedback) * 100}%`, background: C.accent }}
                          title={`Sí, gracias: ${stats.feedback.yes}`}
                        />
                      )}
                      {stats.feedback.no > 0 && (
                        <div
                          className="ratio-seg ratio-no"
                          style={{ width: `${(stats.feedback.no / totalFeedback) * 100}%`, background: C.error }}
                          title={`No, necesito más ayuda: ${stats.feedback.no}`}
                        />
                      )}
                    </div>
                    <div className="feedback-total">{fmt(totalFeedback)} valoraciones en total</div>
                  </div>
                )}
              </ChartCard>

              <ChartCard
                title="Uso por día de la semana"
                subtitle="Mensajes de usuarios, hora de Madrid"
                table={{ labelHeader: 'Día', valueHeader: 'Mensajes', rows: stats.byWeekday.map(d => ({ label: d.label, value: d.count })) }}
              >
                <TrendChart data={stats.byWeekday} xKey="short" colors={C} />
              </ChartCard>

              <ChartCard
                title="Uso por hora del día"
                subtitle="Mensajes de usuarios, hora de Madrid"
                table={{ labelHeader: 'Hora', valueHeader: 'Mensajes', rows: stats.byHour.map(h => ({ label: h.label, value: h.count })) }}
              >
                <TrendChart data={stats.byHour} xKey="label" colors={C} />
              </ChartCard>

              <ChartCard
                title="Uso por mes"
                subtitle="Mensajes de usuarios, agregados por mes del año"
                table={{ labelHeader: 'Mes', valueHeader: 'Mensajes', rows: stats.byMonth.map(m => ({ label: m.label, value: m.count })) }}
              >
                <TrendChart data={stats.byMonth} xKey="short" colors={C} />
              </ChartCard>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
