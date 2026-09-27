import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { allRoutes } from '../helpers/content'
import { expect, gotoReady, scrollThrough, test } from '../helpers/pw'

// Блокирующий уровень — serious и critical (WCAG 2.1 A/AA). moderate/minor пишем в отчёт.
const BLOCKING = new Set(['serious', 'critical'])

// Известные нарушения: [маршрут|*] → id правила → причина. Тест с ними помечен test.fail;
// когда нарушение исправят, test.fail «не упадёт» и напомнит удалить запись.
// Остаток - фирменные цвета, решает владелец: белый текст на золотом accent-400 #daa520 (2.23:1,
// все CTA-кнопки и бейджи) и декоративные номера FAQ sage-200 на белом (1.59:1). Нужно 4.5:1.
const CONTRAST =
  'контраст: белый текст на accent-400 #daa520 — 2.23:1 (CTA-кнопки), номера FAQ sage-200 — 1.59:1 (нужно 4.5:1; фирменные цвета — решение владельца)'
const KNOWN: Record<string, Record<string, string>> = {
  '/': { 'color-contrast': CONTRAST },
  '/about/': { 'color-contrast': CONTRAST },
  '/services/': { 'color-contrast': CONTRAST },
  ...Object.fromEntries(allRoutes().filter((r) => r.startsWith('/blog/') && r !== '/blog/').map((r) => [r, { 'color-contrast': CONTRAST }])),
}

async function audit(page: Page) {
  // Входные анимации (opacity 0 → 1) дают ложные нарушения контраста: сначала всё проявляем.
  await scrollThrough(page)
  await page.waitForTimeout(2_500) // fallback AnimatedSection — 2 с
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? 'unknown',
    help: v.help,
    nodes: v.nodes.length,
    targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
  }))
}

function knownFor(route: string): Record<string, string> {
  return { ...(KNOWN['*'] ?? {}), ...(KNOWN[route] ?? {}) }
}

for (const viewport of [
  { name: '1440', width: 1440, height: 900, isMobile: false },
  { name: '375', width: 375, height: 812, isMobile: true },
]) {
  test.describe(`axe ${viewport.name}px`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height }, isMobile: viewport.isMobile, hasTouch: viewport.isMobile })

    for (const route of [...allRoutes(), '/404.html']) {
      test(`${route}: нет serious/critical нарушений`, async ({ page }, testInfo) => {
        await gotoReady(page, route)
        const violations = await audit(page)
        await testInfo.attach('axe-violations.json', {
          body: JSON.stringify(violations, null, 2),
          contentType: 'application/json',
        })
        const known = knownFor(route)
        const blocking = violations.filter((v) => BLOCKING.has(v.impact))
        const unexpected = blocking.filter((v) => !known[v.id])
        const stillKnown = blocking.filter((v) => known[v.id])
        expect(unexpected, 'новые serious/critical нарушения').toEqual([])
        if (Object.keys(known).length > 0) {
          test.fail(true, Object.values(known).join('; '))
          expect(stillKnown).toEqual([])
        }
      })
    }
  })
}

/** Новые (не из KNOWN главной) serious/critical нарушения в текущем состоянии страницы. */
async function newBlocking(page: Page, include?: string): Promise<string[]> {
  await page.waitForTimeout(800) // дождаться конца анимаций появления
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa'])
  if (include) builder = builder.include(include)
  const r = await builder.analyze()
  const known = knownFor('/')
  return r.violations.filter((v) => BLOCKING.has(v.impact ?? '') && !known[v.id]).map((v) => v.id)
}

test.describe('axe: состояния (только новые нарушения сверх известных)', () => {
  test('открытое мобильное меню', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await gotoReady(page, '/')
    await page.getByRole('banner').getByRole('button', { name: 'Меню' }).click()
    expect(await newBlocking(page, 'header')).toEqual([])
  })

  test('открытая модалка дипломов', async ({ page }) => {
    await gotoReady(page, '/')
    const open = page.getByRole('button', { name: 'Моё образование' })
    await open.scrollIntoViewIfNeeded()
    await open.click()
    expect(await newBlocking(page)).toEqual([])
  })

  test('форма в состоянии ошибки', async ({ page }) => {
    await gotoReady(page, '/#contact')
    const f = page.locator('#contact form')
    await f.getByLabel('Ваше имя').fill('Анна')
    await f.getByLabel('Ваш телефон').fill('123')
    await f.getByLabel('Ваш e-mail').fill('a@b.ru')
    await f.getByRole('checkbox').check()
    await f.getByRole('button', { name: 'ЗАПИСАТЬСЯ' }).click()
    await expect(page.getByText('Произошла ошибка')).toBeVisible()
    expect(await newBlocking(page, '#contact')).toEqual([])
  })
})
