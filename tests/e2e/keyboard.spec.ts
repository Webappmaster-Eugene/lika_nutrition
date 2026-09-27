import type { Page } from '@playwright/test'
import { expect, gotoReady, test } from '../helpers/pw'

async function focusedInfo(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el) return null
    const s = getComputedStyle(el)
    return {
      tag: el.tagName.toLowerCase(),
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60),
      href: el.getAttribute('href'),
      // Видимый индикатор фокуса: outline или кольцо box-shadow
      indicator: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none',
    }
  })
}

test.describe('клавиатура', () => {
  test('первый Tab — ссылка «Перейти к основному содержимому», она видна и переводит в main', async ({ page }) => {
    await gotoReady(page, '/')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Перейти к основному содержимому' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#main-content$/)
  })

  test('Tab проходит шапку по порядку: логотип → пункты меню', async ({ page }) => {
    await gotoReady(page, '/')
    await page.keyboard.press('Tab') // skip-link
    const seen: string[] = []
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab')
      const info = await focusedInfo(page)
      seen.push(`${info?.tag}:${info?.href}`)
    }
    expect(seen).toEqual(['a:/', 'a:/#about', 'a:/#services', 'a:/#testimonials', 'a:/#faq'])
  })

  test('после пунктов меню фокус сразу попадает на Telegram, без пустых остановок', async ({ page }) => {
    await gotoReady(page, '/')
    for (let i = 0; i < 8; i++) await page.keyboard.press('Tab') // skip-link, логотип, 5 пунктов меню
    const info = await focusedInfo(page)
    expect(`${info?.tag}:${info?.href}`).toBe('a:https://t.me/likanadtocheeva')
  })

  test('на странице нет фокусируемых неинтерактивных обёрток', async ({ page }) => {
    await gotoReady(page, '/')
    const wrappers = await page.locator('div[tabindex="0"]:not([role])').count()
    expect(wrappers).toBe(0)
  })

  test('у ссылок и кнопок при фокусе с клавиатуры есть видимый индикатор', async ({ page }) => {
    test.slow() // 25 нажатий Tab с замером стилей
    await gotoReady(page, '/')
    const missing: string[] = []
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab')
      const info = await focusedInfo(page)
      if (info && !info.indicator) missing.push(`${info.tag} «${info.text}»`)
    }
    expect(missing).toEqual([])
  })

  test('Enter на пункте меню прокручивает к секции', async ({ page }) => {
    await gotoReady(page, '/')
    await page.getByRole('banner').getByRole('link', { name: 'Услуги', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#services h2').first()).toBeInViewport()
  })

  test('FAQ открывается с клавиатуры (Enter и Space)', async ({ page }) => {
    await gotoReady(page, '/')
    const q = page.locator('#faq button').first()
    await q.scrollIntoViewIfNeeded()
    await q.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#faq').getByText('Вы описываете запрос')).toBeVisible()
    await page.keyboard.press('Space')
    await expect(page.locator('#faq').getByText('Вы описываете запрос')).toBeHidden()
  })

  test('модалка дипломов закрывается по Escape', async ({ page }) => {
    await gotoReady(page, '/')
    const open = page.getByRole('button', { name: 'Моё образование' })
    await open.scrollIntoViewIfNeeded()
    await open.focus()
    await page.keyboard.press('Enter')
    const close = page.getByRole('button', { name: 'Закрыть' })
    await expect(close).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(close).toBeHidden()
  })

  test('при открытии модалки фокус переходит внутрь, после закрытия — возвращается', async ({ page }) => {
    await gotoReady(page, '/')
    const open = page.getByRole('button', { name: 'Моё образование' })
    await open.scrollIntoViewIfNeeded()
    await open.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1_000 })
    const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))
    expect(inside).toBe(true)
    await page.keyboard.press('Escape')
    await expect(open).toBeFocused()
  })
})
