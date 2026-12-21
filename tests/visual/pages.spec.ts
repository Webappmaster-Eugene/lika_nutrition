import type { Page } from '@playwright/test'
import { configureTelegram, expect, mockTelegram, test } from '../helpers/pw'

// Эталоны снимаются ТОЛЬКО в Docker-образе mcr.microsoft.com/playwright той же версии
// (npm run test:visual:update) — рендер шрифтов на macOS и Linux отличается.
test.skip(
  process.platform !== 'linux' && !process.env.PW_VISUAL_ANY_OS,
  'скриншоты сравниваются только в Linux-контейнере Playwright: npm run test:visual',
)

const FIXED_TIME = new Date('2026-06-15T09:00:00+03:00')

const PAGES = [
  { name: 'home', path: '/' },
  { name: 'about', path: '/about/' },
  { name: 'services', path: '/services/' },
  { name: 'blog', path: '/blog/' },
  { name: 'post-defitsit-zheleza', path: '/blog/defitsit-zheleza-simptomy/' },
  { name: 'post-problemy-zhkt', path: '/blog/problemy-s-zhkt-chto-delat/' },
  { name: 'offer', path: '/offer/' },
  { name: 'privacy', path: '/privacy/' },
  { name: '404', path: '/404.html' },
]

/**
 * Детерминированная подготовка страницы:
 *  - фейковые часы на паузе с первой строки JS: анимации Framer Motion (в т.ч. бесконечные),
 *    таймеры и Date двигаются только через runFor — одинаково в каждом запуске;
 *  - автоплей отзывов (5 с) не успевает сработать: суммарно прокручиваем < 5 с;
 *  - lazy-картинки грузим принудительно, ждём шрифты.
 */
async function prepare(page: Page, path: string) {
  await page.clock.install({ time: FIXED_TIME })
  await page.clock.pauseAt(new Date(FIXED_TIME.getTime() + 1_000))
  await page.goto(path)
  await page.evaluate(() => document.fonts.ready)

  // whileInView срабатывает на реальном IntersectionObserver — проезжаем страницу (реальные паузы).
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  const step = Math.floor((page.viewportSize()?.height ?? 800) * 0.7)
  for (let y = 0; y < height; y += step) {
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await page.waitForTimeout(30)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(50)

  await page.clock.runFor(3_000)

  await page.evaluate(() => {
    for (const img of Array.from(document.images)) img.loading = 'eager'
  })
  await expect
    .poll(() => page.evaluate(() => Array.from(document.images).every((i) => !i.isConnected || (i.complete && i.naturalWidth > 0))), {
      timeout: 30_000,
    })
    .toBe(true)
  await page.evaluate(() => document.fonts.ready)
  await page.clock.runFor(500)
}

for (const { name, path } of PAGES) {
  test(`страница ${name}`, async ({ page }) => {
    await prepare(page, path)
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, timeout: 20_000 })
  })
}

test('первый экран главной', async ({ page }) => {
  await prepare(page, '/')
  await expect(page).toHaveScreenshot('home-viewport.png')
})

test('мобильное меню открыто', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'меню есть только на узком экране')
  await prepare(page, '/')
  await page.getByRole('banner').getByRole('button', { name: 'Меню' }).click()
  await page.clock.runFor(1_000)
  await expect(page).toHaveScreenshot('mobile-menu-open.png')
})

test('форма: ошибка отправки', async ({ page }) => {
  await configureTelegram(page)
  await mockTelegram(page, (route) => route.abort('internetdisconnected'))
  await prepare(page, '/')
  await page.getByRole('button', { name: 'Отклонить' }).click()
  const form = page.locator('#contact form')
  await form.scrollIntoViewIfNeeded()
  await form.getByLabel('Ваше имя').fill('Анна')
  await form.getByLabel('Ваш телефон').fill('+7 999 123-45-67')
  await form.getByLabel('Ваш e-mail').fill('anna@example.com')
  await form.getByRole('checkbox').check()
  await form.getByRole('button', { name: 'ЗАПИСАТЬСЯ' }).click()
  await expect(page.getByText('Произошла ошибка')).toBeVisible()
  await page.clock.runFor(1_000)
  await expect(form).toHaveScreenshot('form-error.png')
})

test('форма: успешная отправка', async ({ page }) => {
  await configureTelegram(page)
  await mockTelegram(page)
  await prepare(page, '/')
  await page.getByRole('button', { name: 'Отклонить' }).click()
  const form = page.locator('#contact form')
  await form.scrollIntoViewIfNeeded()
  await form.getByLabel('Ваше имя').fill('Анна')
  await form.getByLabel('Ваш телефон').fill('+7 999 123-45-67')
  await form.getByLabel('Ваш e-mail').fill('anna@example.com')
  await form.getByRole('checkbox').check()
  await form.getByRole('button', { name: 'ЗАПИСАТЬСЯ' }).click()
  await expect(page.getByText('Спасибо! Ваша заявка отправлена')).toBeVisible()
  await page.clock.runFor(1_000)
  await expect(form).toHaveScreenshot('form-success.png')
})

test('модалка таблицы пакетов', async ({ page }) => {
  await prepare(page, '/')
  const open = page.getByRole('button', { name: /Ознакомиться с полным/ })
  await open.scrollIntoViewIfNeeded()
  await open.click()
  await page.clock.runFor(1_000)
  await expect(page).toHaveScreenshot('services-table-modal.png')
})
