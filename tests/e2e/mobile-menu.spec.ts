import { expect, gotoReady, test } from '../helpers/pw'

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })

const ITEMS = [
  { label: 'Обо мне', id: 'about' },
  { label: 'Услуги', id: 'services' },
  { label: 'Отзывы', id: 'testimonials' },
  { label: 'FAQ', id: 'faq' },
]

test.describe('мобильное меню (375px)', () => {
  test('десктопная навигация скрыта, кнопка меню видна', async ({ page }) => {
    await gotoReady(page, '/')
    const banner = page.getByRole('banner')
    await expect(banner.getByRole('button', { name: 'Меню' })).toBeVisible()
    await expect(banner.getByRole('link', { name: 'Обо мне', exact: true })).toBeHidden()
  })

  test('открывается и закрывается повторным нажатием', async ({ page }) => {
    await gotoReady(page, '/')
    const banner = page.getByRole('banner')
    const toggle = banner.getByRole('button', { name: 'Меню' })
    await toggle.click()
    for (const { label } of ITEMS) await expect(banner.getByRole('link', { name: label, exact: true })).toBeVisible()
    await expect(banner.getByRole('link', { name: 'Telegram' })).toBeVisible()
    await toggle.click()
    await expect(banner.getByRole('link', { name: 'Обо мне', exact: true })).toBeHidden()
  })

  for (const { label, id } of ITEMS) {
    test(`«${label}»: меню закрывается и страница доезжает до #${id}`, async ({ page }) => {
      await gotoReady(page, '/')
      const banner = page.getByRole('banner')
      await banner.getByRole('button', { name: 'Меню' }).click()
      await banner.getByRole('link', { name: label, exact: true }).tap()
      await expect(banner.getByRole('link', { name: label, exact: true })).toBeHidden()
      const heading = page.locator(`#${id} h2`).first()
      await expect
        .poll(async () => {
          const box = await heading.boundingBox()
          const headerH = (await banner.boundingBox())?.height ?? 0
          return box ? box.y >= headerH - 2 && box.y < 812 / 2 : false
        })
        .toBe(true)
    })
  }

  test('кнопка меню сообщает состояние (aria-expanded)', async ({ page }) => {
    await gotoReady(page, '/')
    const toggle = page.getByRole('banner').getByRole('button', { name: 'Меню' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false', { timeout: 1_000 })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1_000 })
  })

  test('контент не уезжает за правый край при открытом меню', async ({ page }) => {
    await gotoReady(page, '/')
    await page.getByRole('banner').getByRole('button', { name: 'Меню' }).click()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('кнопка меню — не меньше 44×44 (зона касания)', async ({ page }) => {
    await gotoReady(page, '/')
    const box = await page.getByRole('banner').getByRole('button', { name: 'Меню' }).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  })
})
