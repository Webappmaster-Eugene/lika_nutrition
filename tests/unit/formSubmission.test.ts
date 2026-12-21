import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { submitConsultationForm, submitContactForm } from '@/lib/utils/formSubmission'

// Реальный api.telegram.org здесь недостижим: fetch подменён целиком.
const TOKEN = 'test-bot-token'
const CHAT = '-100123'

const valid = { name: 'Анна', phone: '+7 999 604-94-65', email: 'anna@mail.ru' }

type FetchArgs = [string, RequestInit]

function okResponse() {
  return new Response(JSON.stringify({ ok: true }), { status: 200 })
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_TELEGRAM_BOT_TOKEN', TOKEN)
  vi.stubEnv('NEXT_PUBLIC_TELEGRAM_CHAT_ID', CHAT)
  fetchMock = vi.fn(async () => okResponse())
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function sentBody(): { chat_id: string; text: string; parse_mode: string } {
  const [, init] = fetchMock.mock.calls[0] as FetchArgs
  return JSON.parse(String(init.body))
}

describe('submitConsultationForm', () => {
  it('отправляет POST в Bot API с данными заявки', async () => {
    await submitConsultationForm({ ...valid, message: 'Хочу консультацию по ЖКТ', service: 'Точка старта' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as FetchArgs
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`)
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
    const body = sentBody()
    expect(body.chat_id).toBe(CHAT)
    expect(body.parse_mode).toBe('HTML')
    expect(body.text).toContain('Новая заявка на консультацию')
    for (const v of ['Анна', '+7 999 604-94-65', 'anna@mail.ru', 'Хочу консультацию по ЖКТ', 'Точка старта']) {
      expect(body.text).toContain(v)
    }
  })

  it('невалидные данные: ошибка с текстами валидации, запрос не уходит', async () => {
    await expect(submitConsultationForm({ name: 'A', phone: '1', email: 'x' })).rejects.toThrow(
      /Имя должно содержать.*Введите корректный номер телефона.*Введите корректный email/,
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('без токена бота — понятная ошибка, запрос не уходит', async () => {
    vi.stubEnv('NEXT_PUBLIC_TELEGRAM_BOT_TOKEN', '')
    await expect(submitConsultationForm(valid)).rejects.toThrow('Telegram bot не настроен')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ответ API с ошибкой пробрасывается с описанием Telegram', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: false, description: 'Bad Request: chat not found' }), { status: 400 }),
    )
    await expect(submitConsultationForm(valid)).rejects.toThrow('Bad Request: chat not found')
  })

  it('ответ API без JSON (502 от прокси) тоже даёт ошибку, а не зависание', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>Bad gateway</html>', { status: 502 }))
    await expect(submitConsultationForm(valid)).rejects.toThrow()
  })

  it('HTTP 200 без подтверждения Bot API не считается отправленной заявкой', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: false }), { status: 200 }))
    await expect(submitConsultationForm(valid)).rejects.toThrow()
  })

  it('сетевая ошибка пробрасывается', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(submitConsultationForm(valid)).rejects.toThrow('Failed to fetch')
  })

  it('пользовательский ввод экранируется для parse_mode HTML', async () => {
    await submitConsultationForm({ ...valid, name: 'Анна <3', message: 'Вес <60 кг & давление' })
    const { text } = sentBody()
    expect(text).toContain('Анна &lt;3')
    expect(text).toContain('Вес &lt;60 кг &amp; давление')
  })
})

describe('submitContactForm', () => {
  it('отправляет сообщение с вопросом', async () => {
    await submitContactForm({ ...valid, message: 'Есть ли у вас рассрочка?' })
    const body = sentBody()
    expect(body.text).toContain('Новое сообщение с сайта')
    expect(body.text).toContain('Есть ли у вас рассрочка?')
  })

  it('слишком короткое сообщение не отправляется', async () => {
    await expect(submitContactForm({ ...valid, message: 'Привет' })).rejects.toThrow(
      'Сообщение должно содержать от 10 до 2000 символов',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
