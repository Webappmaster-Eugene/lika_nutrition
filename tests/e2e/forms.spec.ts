import type { Page } from '@playwright/test'
import { configureTelegram, expect, gotoReady, mockTelegram, test } from '../helpers/pw'

// Форма заявки на главной (ConsultationForm, #contact). Отправка идёт напрямую в Telegram Bot API
// из браузера; здесь api.telegram.org всегда перехвачен page.route — реальных заявок нет.
const VALID = { name: 'Анна Тестова', phone: '+7 999 123-45-67', email: 'anna.test@example.com' }
const SUCCESS = 'Спасибо! Ваша заявка отправлена'
const ERROR = 'Произошла ошибка'

function form(page: Page) {
  const root = page.locator('#contact form')
  return {
    root,
    name: root.getByLabel('Ваше имя'),
    phone: root.getByLabel('Ваш телефон'),
    email: root.getByLabel('Ваш e-mail'),
    consent: root.getByRole('checkbox'),
    submit: root.getByRole('button', { name: /ЗАПИСАТЬСЯ|Отправка/ }),
  }
}

async function openForm(page: Page) {
  await gotoReady(page, '/#contact')
  const f = form(page)
  await f.root.scrollIntoViewIfNeeded()
  return f
}

async function fill(page: Page, data: Partial<typeof VALID> = VALID) {
  const f = form(page)
  if (data.name !== undefined) await f.name.fill(data.name)
  if (data.phone !== undefined) await f.phone.fill(data.phone)
  if (data.email !== undefined) await f.email.fill(data.email)
}

test.describe('форма заявки: разметка и валидация', () => {
  test('поля подписаны, обязательны и имеют правильные типы', async ({ page }) => {
    const f = await openForm(page)
    await expect(f.name).toHaveAttribute('required', '')
    await expect(f.phone).toHaveAttribute('type', 'tel')
    await expect(f.email).toHaveAttribute('type', 'email')
    await expect(f.consent).toHaveAttribute('required', '')
  })

  test('кнопка неактивна без согласия на обработку данных', async ({ page }) => {
    await configureTelegram(page)
    const calls = await mockTelegram(page)
    const f = await openForm(page)
    await fill(page)
    await expect(f.submit).toBeDisabled()
    await f.consent.check()
    await expect(f.submit).toBeEnabled()
    await f.consent.uncheck()
    await expect(f.submit).toBeDisabled()
    expect(calls).toHaveLength(0)
  })

  test('пустые поля: браузер блокирует отправку, запрос не уходит', async ({ page }) => {
    await configureTelegram(page)
    const calls = await mockTelegram(page)
    const f = await openForm(page)
    await f.consent.check()
    await f.submit.click()
    expect(await f.name.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true)
    await expect(page.getByText(SUCCESS)).toBeHidden()
    expect(calls).toHaveLength(0)
  })

  test('некорректный email: браузер блокирует отправку', async ({ page }) => {
    await configureTelegram(page)
    const calls = await mockTelegram(page)
    const f = await openForm(page)
    await fill(page, { ...VALID, email: 'anna@' })
    await f.consent.check()
    await f.submit.click()
    expect(await f.email.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false)
    expect(calls).toHaveLength(0)
  })

  test('короткий телефон: JS-валидация не пускает запрос, показывается ошибка, ввод сохранён', async ({ page }) => {
    await configureTelegram(page)
    const calls = await mockTelegram(page)
    const f = await openForm(page)
    await fill(page, { ...VALID, phone: '123' })
    await f.consent.check()
    await f.submit.click()
    await expect(page.getByText(ERROR)).toBeVisible()
    expect(calls).toHaveLength(0)
    await expect(f.name).toHaveValue(VALID.name)
    await expect(f.phone).toHaveValue('123')
  })

  test('ошибка валидации называет поле («Введите корректный номер телефона»)', async ({ page }) => {
    await configureTelegram(page)
    await mockTelegram(page)
    const f = await openForm(page)
    await fill(page, { ...VALID, phone: '123' })
    await f.consent.check()
    await f.submit.click()
    await expect(page.getByText('Введите корректный номер телефона')).toBeVisible({ timeout: 2_000 })
  })

  test('буквы вместо телефона не принимаются', async ({ page }) => {
    await configureTelegram(page)
    const calls = await mockTelegram(page)
    const f = await openForm(page)
    await fill(page, { ...VALID, phone: 'телефон-нет' })
    await f.consent.check()
    await f.submit.click()
    await expect(page.getByText(ERROR)).toBeVisible({ timeout: 2_000 })
    expect(calls).toHaveLength(0)
  })
})

test.describe('форма заявки: отправка (Telegram API замокан)', () => {
  test('успех: корректный запрос в Bot API, сообщение об успехе, форма очищена', async ({ page }) => {
    await configureTelegram(page)
    const calls = await mockTelegram(page)
    const f = await openForm(page)
    await fill(page)
    await f.consent.check()
    await f.submit.click()

    await expect(page.getByText(SUCCESS)).toBeVisible()
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.telegram.org/bote2e-fake-token/sendMessage')
    expect(calls[0].body.chat_id).toBe('-100000000')
    expect(calls[0].body.parse_mode).toBe('HTML')
    for (const v of Object.values(VALID)) expect(calls[0].body.text).toContain(v)

    await expect(f.name).toHaveValue('')
    await expect(f.phone).toHaveValue('')
    await expect(f.email).toHaveValue('')
    await expect(f.consent).not.toBeChecked()
    await expect(f.submit).toBeDisabled()
  })

  test('во время отправки кнопка заблокирована и показывает «Отправка...», повторный клик не шлёт дубль', async ({ page }) => {
    await configureTelegram(page)
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    const calls = await mockTelegram(page, async (route) => {
      await gate
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
    })
    const f = await openForm(page)
    await fill(page)
    await f.consent.check()
    await f.submit.click()
    await expect(f.submit).toHaveText('Отправка...')
    await expect(f.submit).toBeDisabled()
    await f.submit.click({ force: true })
    release()
    await expect(page.getByText(SUCCESS)).toBeVisible()
    expect(calls).toHaveLength(1)
  })

  test('сетевая ошибка: понятное сообщение, введённые данные и согласие сохранены, повтор успешен', async ({ page }) => {
    await configureTelegram(page)
    let fail = true
    const calls = await mockTelegram(page, async (route) => {
      if (fail) return route.abort('internetdisconnected')
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
    })
    const f = await openForm(page)
    await fill(page)
    await f.consent.check()
    await f.submit.click()

    await expect(page.getByText(ERROR)).toBeVisible()
    await expect(page.getByText(/свяжитесь со мной напрямую/)).toBeVisible()
    await expect(f.name).toHaveValue(VALID.name)
    await expect(f.phone).toHaveValue(VALID.phone)
    await expect(f.email).toHaveValue(VALID.email)
    await expect(f.consent).toBeChecked()
    await expect(f.submit).toBeEnabled()

    fail = false
    await f.submit.click()
    await expect(page.getByText(SUCCESS)).toBeVisible()
    await expect(page.getByText(ERROR)).toBeHidden()
    expect(calls).toHaveLength(2)
  })

  test('ошибка Bot API (400): сообщение об ошибке, данные не потеряны', async ({ page }) => {
    await configureTelegram(page)
    await mockTelegram(page, (route) =>
      route.fulfill({ status: 400, contentType: 'application/json', body: '{"ok":false,"description":"Bad Request: chat not found"}' }),
    )
    const f = await openForm(page)
    await fill(page)
    await f.consent.check()
    await f.submit.click()
    await expect(page.getByText(ERROR)).toBeVisible()
    await expect(f.email).toHaveValue(VALID.email)
  })

  test('бот не настроен (нет NEXT_PUBLIC_TELEGRAM_*): ошибка, запрос не уходит', async ({ page }) => {
    const calls = await mockTelegram(page)
    const f = await openForm(page)
    await fill(page)
    await f.consent.check()
    await f.submit.click()
    await expect(page.getByText(ERROR)).toBeVisible()
    expect(calls).toHaveLength(0)
  })

  test('сообщение о результате объявляется скринридеру (aria-live)', async ({ page }) => {
    await configureTelegram(page)
    await mockTelegram(page)
    const f = await openForm(page)
    await fill(page)
    await f.consent.check()
    await f.submit.click()
    await expect(f.root.locator('[aria-live="polite"]')).toContainText(SUCCESS)
  })

  test('заполнение и отправка только клавиатурой', async ({ page }) => {
    await configureTelegram(page)
    const calls = await mockTelegram(page)
    const f = await openForm(page)
    await f.name.focus()
    await page.keyboard.type(VALID.name)
    await page.keyboard.press('Tab')
    await page.keyboard.type(VALID.phone)
    await page.keyboard.press('Tab')
    await page.keyboard.type(VALID.email)
    await page.keyboard.press('Tab')
    await expect(f.consent).toBeFocused()
    await page.keyboard.press('Space')
    await expect(f.consent).toBeChecked()
    await f.email.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText(SUCCESS)).toBeVisible()
    expect(calls).toHaveLength(1)
  })

  test('ссылки на положение и оферту в согласии открываются в новой вкладке', async ({ page }) => {
    const f = await openForm(page)
    const privacy = f.root.getByRole('link', { name: 'Положением о персональных данных' })
    const offer = f.root.getByRole('link', { name: 'Публичной оферты' })
    await expect(privacy).toHaveAttribute('href', '/privacy/')
    await expect(offer).toHaveAttribute('href', '/offer/')
    await expect(privacy).toHaveAttribute('target', '_blank')
    const [tab] = await Promise.all([page.context().waitForEvent('page'), privacy.click()])
    await expect(tab).toHaveURL(/\/privacy\/$/)
    // Форма на исходной вкладке не сброшена
    await expect(f.submit).toBeVisible()
  })

  test('введённое не теряется при переходе по ссылке согласия (новая вкладка)', async ({ page }) => {
    const f = await openForm(page)
    await fill(page)
    const [tab] = await Promise.all([
      page.context().waitForEvent('page'),
      f.root.getByRole('link', { name: 'Публичной оферты' }).click(),
    ])
    await tab.close()
    await expect(f.name).toHaveValue(VALID.name)
    await expect(f.email).toHaveValue(VALID.email)
  })
})

test('Метрика и GA4 только с разрешения, цель после подтверждения без данных формы', async ({ page }) => {
  await configureTelegram(page)
  let success = false
  await mockTelegram(page, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: success }) }),
  )
  let googleLoaded = 0
  await page.route('https://www.googletagmanager.com/gtag/js?id=G-QVHLCLP84H', (route) => {
    googleLoaded++
    return route.fulfill({ contentType: 'application/javascript', body: '/* локальная очередь GA4 */' })
  })
  const google = () => page.evaluate(() => (window.dataLayer ?? []).map(row => Array.from(row)))
  let loaded = 0
  await page.route('https://mc.yandex.ru/metrika/tag.js', (route) => {
    loaded++
    return route.fulfill({ contentType: 'application/javascript', body: '/* локальная очередь */' })
  })
  const f = await openForm(page)
  await page.getByRole('button', { name: 'Отклонить' }).click()
  await expect(page.getByRole('button', { name: 'Настроить аналитику' })).toBeVisible()
  expect(loaded).toBe(0)
  expect(googleLoaded).toBe(0)
  expect(await google()).toEqual([])
  await page.getByRole('button', { name: 'Настроить аналитику' }).click()
  await page.getByRole('button', { name: 'Разрешить' }).click()
  await expect.poll(() => loaded).toBe(1)
  await expect.poll(() => googleLoaded).toBe(1)
  expect((await google()).filter(row => row[1] === 'page_view')).toHaveLength(0)
  expect((await google()).find(row => row[0] === 'config')?.[2]).toMatchObject({
    send_page_view: true, allow_google_signals: false,
  })
  const events = () => page.evaluate(() => (window.ym?.a ?? []).filter((row) => row[1] === 'reachGoal'))
  await fill(page)
  await f.consent.check()
  await f.submit.click()
  await expect(page.getByText(ERROR)).toBeVisible()
  expect(await events()).toEqual([])
  expect((await google()).filter(row => row[1] === 'generate_lead')).toHaveLength(0)
  success = true
  await f.submit.click()
  await expect(page.getByText(SUCCESS)).toBeVisible()
  expect(await events()).toEqual([[115242545, 'reachGoal', 'consultation_sent']])
  const leads = (await google()).filter(row => row[1] === 'generate_lead')
  expect(leads).toHaveLength(1)
  expect(leads[0][2]).toMatchObject({ send_to: 'G-QVHLCLP84H', source_action: 'consultation_sent' })
  for (const value of Object.values(VALID)) expect(JSON.stringify(await google())).not.toContain(value)
  await page.getByRole('button', { name: 'Настроить аналитику' }).click()
  await page.getByRole('button', { name: 'Отклонить' }).click()
  await expect.poll(() => page.evaluate(() => window['ga-disable-G-QVHLCLP84H'])).toBe(true)
  await page.reload()
  expect(googleLoaded).toBe(1)
  await expect(page.getByRole('button', { name: 'Настроить аналитику' })).toBeVisible()
  expect(loaded).toBe(1)
})

test('GA4 учитывает начальный просмотр и переход ровно по одному разу', async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', route =>
    route.fulfill({ contentType: 'application/javascript', body: '/* тег загружен */' }))
  await page.route('https://mc.yandex.ru/**', route =>
    route.fulfill({ contentType: 'application/javascript', body: '/* тег загружен */' }))
  await gotoReady(page, '/blog/')
  await page.getByRole('button', { name: 'Разрешить' }).click()
  const views = () => page.evaluate(() => (window.dataLayer ?? []).map(row => Array.from(row)).filter(row =>
    (row[0] === 'config' && row[2]?.send_page_view) || (row[0] === 'event' && row[1] === 'page_view')
  ).map(row => new URL(row[2].page_location).pathname))
  await expect.poll(views).toEqual(['/blog/'])
  await page.locator('a[href^="/blog/"][href$="/"]').filter({ has: page.locator('h2, h3') }).first().click()
  await expect(page).toHaveURL(/\/blog\/[^/]+\/$/)
  await expect.poll(views).toEqual(['/blog/', new URL(page.url()).pathname])
})
