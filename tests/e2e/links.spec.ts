import { socialLinks } from '@/lib/constants/social'
import { allRoutes } from '../helpers/content'
import { expect, gotoReady, test } from '../helpers/pw'

// Внешние адреса не открываем: проверяем href/target/rel. Реальные мессенджеры не трогаем.
const PHONE_HREF = `tel:${socialLinks.phone.replace(/[\s-]/g, '')}`

test.describe('соцсети и мессенджеры', () => {
  for (const route of allRoutes()) {
    test(`${route}: внешние ссылки открываются в новой вкладке безопасно`, async ({ page }) => {
      await gotoReady(page, route)
      const external = await page.locator('a[href^="http"]').evaluateAll((els) =>
        els
          .map((a) => ({
            href: a.getAttribute('href') ?? '',
            target: a.getAttribute('target'),
            rel: a.getAttribute('rel') ?? '',
          }))
          .filter((l) => !l.href.startsWith(location.origin)),
      )
      for (const l of external) {
        expect(l.href, l.href).toMatch(/^https:\/\//)
        expect(l.target, l.href).toBe('_blank')
        expect(l.rel, l.href).toMatch(/noopener/)
        expect(l.rel, l.href).toMatch(/noreferrer/)
      }
    })
  }

  test('Telegram в шапке ведёт на профиль из socialLinks', async ({ page }) => {
    await gotoReady(page, '/')
    const tg = page.getByRole('banner').getByRole('link', { name: 'Telegram' })
    await expect(tg).toHaveAttribute('href', socialLinks.telegram)
    await expect(tg).toHaveAttribute('target', '_blank')
  })

  test('контакты в подвале: телефон, почта, Telegram', async ({ page }) => {
    await gotoReady(page, '/')
    const footer = page.getByRole('contentinfo')
    await expect(footer.getByRole('link', { name: socialLinks.phone })).toHaveAttribute('href', PHONE_HREF)
    await expect(footer.getByRole('link', { name: socialLinks.email })).toHaveAttribute('href', `mailto:${socialLinks.email}`)
    await expect(footer.getByRole('link', { name: 'Telegram' })).toHaveAttribute('href', socialLinks.telegram)
  })

  test('контакты в оферте совпадают с socialLinks', async ({ page }) => {
    await gotoReady(page, '/offer/')
    const main = page.locator('main')
    await expect(main.getByRole('link', { name: socialLinks.email })).toHaveAttribute('href', `mailto:${socialLinks.email}`)
    await expect(main.getByRole('link', { name: socialLinks.phone })).toHaveAttribute('href', PHONE_HREF)
    await expect(main.getByRole('link', { name: /@likanadtocheeva/ })).toHaveAttribute('href', socialLinks.telegram)
  })

  test('клик по Telegram открывает новую вкладку с нужным адресом (без выхода в сеть)', async ({ page, context, externalRequests }) => {
    await gotoReady(page, '/')
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('banner').getByRole('link', { name: 'Telegram' }).click(),
    ])
    // Запрос в t.me обрывается фикстурой (вкладка покажет chrome-error) — проверяем, куда он шёл.
    await expect.poll(() => externalRequests).toContainEqual(expect.stringContaining('t.me/likanadtocheeva'))
    // noopener: у новой вкладки нет доступа к window.opener
    expect(await popup.evaluate(() => window.opener)).toBeNull()
  })

  test('ДЕФЕКТ: WhatsApp из socialLinks доступен посетителю', async ({ page }) => {
    test.fail(true, 'wa.me указан в socialLinks и в JSON-LD sameAs, но на страницах ссылки нет')
    await gotoReady(page, '/')
    await expect(page.locator(`a[href="${socialLinks.whatsapp}"]`).first()).toBeAttached({ timeout: 1_000 })
  })
})
