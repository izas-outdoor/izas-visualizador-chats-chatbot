import { formatSpainTime } from './time'

// ¿El aviso por correo ha fallado del todo? (si hay email_due_at, aún se reintenta)
export function emailFailed(session) {
  return session?.email_status === 'error' && !session.email_due_at
}

// Franja bajo la cabecera del chat: qué correo ha dejado el cliente y en qué
// estado está el aviso, para que el agente no dé por hecho que le ha llegado.
export default function CustomerEmailBar({ session, agentHasReplied }) {
  if (!session) return null
  const { customer_email: email, email_status: status, email_due_at: dueAt, email_notified_at: notifiedAt, email_error: errorDetail } = session

  if (!email) {
    // Solo tiene sentido avisar en conversaciones que van a un agente.
    const needsAgent = agentHasReplied || session.category?.toUpperCase().includes('HUMANA')
    if (!needsAgent) return null
    return (
      <div className="email-bar warning">
        📭 El cliente no ha dejado correo: solo verá tu respuesta si vuelve al chat.
      </div>
    )
  }

  let tone = ''
  let message
  if (status === 'pendiente') {
    message = `⏳ Aviso programado para el ${formatSpainTime(dueAt || Date.now())}, si no ve antes la respuesta en el chat.`
  } else if (status === 'enviado') {
    message = `✅ Respuesta enviada por correo${notifiedAt ? ` el ${formatSpainTime(notifiedAt)}` : ''}.`
  } else if (status === 'visto') {
    message = '👀 Vio la respuesta en el chat: no hizo falta enviarle correo.'
  } else if (status === 'error') {
    tone = 'error'
    message = dueAt
      ? `⚠️ Ha fallado el envío. Se reintentará el ${formatSpainTime(dueAt)}.`
      : '❌ No se le ha podido enviar el correo. Escríbele a mano.'
  } else if (agentHasReplied) {
    tone = 'warning'
    message = '⚠️ Dejó el correo después de la última respuesta: esa no se le envía, las siguientes sí.'
  } else {
    message = 'Cuando respondas, se le avisará por correo si no está viendo el chat.'
  }

  return (
    <div className={`email-bar ${tone}`} title={tone === 'error' ? errorDetail || undefined : undefined}>
      <span>✉️ <a href={`mailto:${email}`}>{email}</a></span>
      <span>{message}</span>
    </div>
  )
}
