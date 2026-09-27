import fs from 'node:fs'
import path from 'node:path'
import { allRoutes } from '../helpers/content'
import { OUT_DIR } from '../helpers/out'
import { expect, relevantErrors, scrollThrough, test } from '../helpers/pw'

const ROUTES = allRoutes()

function expectedTitle(route: string): string {
  const html = fs.readFileSync(path.join(OUT_DIR, route, 'index.html'), 'utf8')
  return html.match(/<title>([^<]*)<\/title>/)?.[1].replace(/&amp;/g, '&') ?? ''
}

for (const viewport of [
  { name: 'десктоп', width: 1440, height: 900, isMobile: false },
  { name: 'мобильный', width: 375, height: 812, isMobile: true },
]) {
  test.describe(`все страницы (${viewport.name} ${viewport.width}px)`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height }, isMobile: viewport.isMobile, hasTouch: viewport.isMobile })

    for (const route of ROUTES) {
      test(`${route}: грузится без ошибок, все ресурсы и картинки на месте`, async ({ page, pageErrors, externalRequests }) => {
        const failed: string[] = []
        page.on('response', (r) => {
          if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`)
        })
        page.on('requestfailed', (r) => {
          if (!/ERR_BLOCKED_BY_CLIENT|ERR_ABORTED/.test(r.failure()?.errorText ?? '')) {
            failed.push(`FAILED ${r.url()} ${r.failure()?.errorText}`)
          }
        })

        const res = await page.goto(route, { waitUntil: 'load' })
        expect(res?.status()).toBe(200)
        await expect(page).toHaveTitle(expectedTitle(route))
        await expect(page.locator('h1').first()).toBeAttached()

        await scrollThrough(page)
        await page.waitForLoadState('networkidle')

        // Фото по 3–4 МБ (24 Мп) декодируются долго: ждём onload/onerror каждой картинки.
        // Lazy-картинку, мимо которой прокрутили слишком быстро, подводим в экран ещё раз.
        const broken = await page.locator('img').evaluateAll(async (imgs) => {
          const list = imgs as HTMLImageElement[]
          for (const img of list) {
            if (img.complete || !img.isConnected) continue
            img.scrollIntoView({ block: 'center' })
            await Promise.race([
              new Promise((r) => {
                img.addEventListener('load', r)
                img.addEventListener('error', r)
              }),
              new Promise((r) => setTimeout(r, 15_000)),
            ])
          }
          window.scrollTo(0, 0)
          // Карусель отзывов по автоплею удаляет слайд из DOM — такие картинки не считаем.
          return list
            .filter((img) => img.isConnected && (!img.complete || img.naturalWidth === 0))
            .map((img) => img.currentSrc || img.src)
        })
        expect(broken, 'картинки не загрузились').toEqual([])

        // Горизонтального скролла быть не должно ни на одной ширине.
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, 'горизонтальный скролл').toBeLessThanOrEqual(0)

        expect(failed, 'запросы с ошибкой').toEqual([])
        expect(relevantErrors(pageErrors), 'ошибки в консоли/JS').toEqual([])
        expect(externalRequests, 'сайт ходит во внешние сервисы').toEqual([])
      })
    }
  })
}
