import { ContactFormData, ConsultationFormData } from '@/types/forms'
import { FormValidationError, validateForm } from './formValidation'

interface TelegramWindow extends Window {
  __TELEGRAM_BOT_TOKEN__?: string
  __TELEGRAM_CHAT_ID__?: string
}

/** Сообщение уходит с parse_mode: HTML - без экранирования «Анна <3» Telegram отклонит, заявка потеряется */
export function escapeTelegramHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function sendToTelegram(message: string): Promise<void> {
  // В клиентском коде используем NEXT_PUBLIC_ префикс
  const w = typeof window !== 'undefined' ? (window as TelegramWindow) : undefined
  const botToken = w?.__TELEGRAM_BOT_TOKEN__ || process.env.NEXT_PUBLIC_TELEGRAM_BOT_TOKEN
  const chatId = w?.__TELEGRAM_CHAT_ID__ || process.env.NEXT_PUBLIC_TELEGRAM_CHAT_ID

  if (!botToken || !chatId) {
    // Если нет токена, используем mailto как fallback
    throw new Error('Telegram bot не настроен. Пожалуйста, свяжитесь напрямую через Telegram.')
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: chatId,
      text: message,
      parse_mode: 'HTML',
    }),
  })

  const result = await response.json()
  if (!response.ok || result?.ok !== true) {
    throw new Error(result?.description || 'Ошибка при отправке сообщения')
  }
}

function escapeFields<T extends object>(data: T): T {
  return Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? escapeTelegramHtml(v) : v]),
  ) as T
}

function formatConsultationMessage(raw: ConsultationFormData): string {
  const data = escapeFields(raw)
  return `
🎯 <b>Новая заявка на консультацию</b>

👤 <b>Имя:</b> ${data.name}
📞 <b>Телефон:</b> ${data.phone}
📧 <b>Email:</b> ${data.email}
${data.message ? `💬 <b>Сообщение:</b>\n${data.message}` : ''}
${data.service ? `📋 <b>Услуга:</b> ${data.service}` : ''}
  `.trim()
}

function formatContactMessage(raw: ContactFormData): string {
  const data = escapeFields(raw)
  return `
📨 <b>Новое сообщение с сайта</b>

👤 <b>Имя:</b> ${data.name}
📞 <b>Телефон:</b> ${data.phone}
📧 <b>Email:</b> ${data.email}
💬 <b>Сообщение:</b>
${data.message}
  `.trim()
}

export async function submitConsultationForm(data: ConsultationFormData): Promise<void> {
  // Валидация
  const validation = validateForm(data)
  if (!validation.isValid) {
    throw new FormValidationError(validation.errors)
  }

  try {
    const message = formatConsultationMessage(data)
    await sendToTelegram(message)
  } catch (error) {
    // Если Telegram не настроен, можно использовать альтернативный метод
    console.error('Telegram error:', error)
    throw error
  }
}

export async function submitContactForm(data: ContactFormData): Promise<void> {
  // Валидация
  const validation = validateForm({ ...data, message: data.message || '' })
  if (!validation.isValid) {
    throw new FormValidationError(validation.errors)
  }

  try {
    const message = formatContactMessage(data)
    await sendToTelegram(message)
  } catch (error) {
    console.error('Telegram error:', error)
    throw error
  }
}
