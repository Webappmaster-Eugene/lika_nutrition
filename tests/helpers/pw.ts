import { test as base, expect, type Page, type Route } from '@playwright/test'

// Страховка: браузер тестов не выходит в интернет. Всё, что не на baseURL, обрывается
// и попадает в externalRequests — реальные заявки в Telegram отправиться не могут.
export const TELEGRAM_API = 'https://api.telegram.org/**'

type Fixtures = {
  externalRequests: string[]
  pageErrors: string[]
}

export const test = base.extend<Fixtures>({
  externalRequests: [
    async ({ context, baseURL }, use) => {
      const origin = new URL(baseURL ?? 'http://localhost:8090').origin
      const blocked: string[] = []
      await context.route('**/*', (route) => {
        const url = route.request().url()
        if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
        blocked.push(url)
        return route.abort('blockedbyclient')
      })
      await use(blocked)
    },
    { auto: true },
  ],
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`console: ${msg.text()}`)
      })
      await use(errors)
    },
    { auto: true },
  ],
})

export { expect }

export interface TelegramCall {
  url: string
  body: { chat_id: string; text: string; parse_mode: string }
}

/** Подставляет токен бота в window (formSubmission.ts читает window.__TELEGRAM_BOT_TOKEN__). */
export async function configureTelegram(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, string>
    w.__TELEGRAM_BOT_TOKEN__ = 'e2e-fake-token'
    w.__TELEGRAM_CHAT_ID__ = '-100000000'
  })
}

/** Мок Bot API: записывает вызовы и отвечает handler'ом. Реальный api.telegram.org не вызывается. */
export async function mockTelegram(
  page: Page,
  handler: (route: Route) => Promise<void> = (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"result":{}}' }),
): Promise<TelegramCall[]> {
  const calls: TelegramCall[] = []
  await page.route(TELEGRAM_API, async (route) => {
    const req = route.request()
    calls.push({ url: req.url(), body: JSON.parse(req.postData() ?? '{}') })
    await handler(route)
  })
  return calls
}

/**
 * Прокрутка до низа и обратно: whileInView-анимации Framer Motion и lazy-картинки
 * срабатывают только при попадании в экран.
 */
export async function scrollThrough(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.6))
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y)
      await new Promise((r) => setTimeout(r, 60))
    }
    window.scrollTo(0, document.documentElement.scrollHeight)
    await new Promise((r) => setTimeout(r, 200))
    window.scrollTo(0, 0)
  })
}

/** Ошибки консоли, которые не относятся к продукту (заблокированные тестом внешние запросы). */
export function relevantErrors(errors: string[]): string[] {
  return errors.filter((e) => !/net::ERR_BLOCKED_BY_CLIENT|blockedbyclient/i.test(e))
}

/**
 * Переход + ожидание гидратации. В SSR-разметке шапка стоит с translateY(-100px)
 * (initial Framer Motion) и доезжает до 0 только после гидратации React. Клик раньше
 * этого момента уходит в «мёртвую» статику.
 */
export async function gotoReady(page: Page, url: string) {
  const res = await page.goto(url)
  await expect
    .poll(async () => (await page.getByRole('banner').boundingBox())?.y, { timeout: 20_000 })
    .toBe(0)
  return res
}
