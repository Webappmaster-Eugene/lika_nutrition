import type { Locator, Page } from '@playwright/test'
import { blogSlugs } from '../helpers/content'
import { expect, gotoReady, test } from '../helpers/pw'

/**
 * Секция доехала: её заголовок в верхней половине экрана и не спрятан под фиксированной шапкой.
 * Проверяем заголовок, а не верх секции: у секций с входной анимацией верх смещён transform'ом.
 */
async function expectScrolledTo(page: Page, section: Locator) {
  const heading = section.locator('h2').first()
  const headerBottom = async () => (await page.getByRole('banner').boundingBox())?.height ?? 0
  await expect
    .poll(
      async () => {
        const box = await heading.boundingBox()
        const vh = page.viewportSize()?.height ?? 0
        if (!box) return 'нет заголовка'
        if (box.y < (await headerBottom()) - 2) return `под шапкой (y=${Math.round(box.y)})`
        if (box.y > vh / 2) return `ниже середины экрана (y=${Math.round(box.y)})`
        return 'ok'
      },
      { timeout: 5_000 },
    )
    .toBe('ok')
}

test.describe('шапка на главной (десктоп)', () => {
  const items = [
    { label: 'Обо мне', id: 'about' },
    { label: 'Услуги', id: 'services' },
    { label: 'Отзывы', id: 'testimonials' },
    { label: 'FAQ', id: 'faq' },
  ]

  for (const { label, id } of items) {
    test(`«${label}» плавно прокручивает к #${id}`, async ({ page }) => {
      await gotoReady(page, '/')
      const nav = page.getByRole('banner').getByRole('navigation')
      await nav.getByRole('link', { name: label, exact: true }).click()
      await expectScrolledTo(page, page.locator(`#${id}`))
      // Адрес не меняется: SmoothScrollLink делает preventDefault.
      expect(new URL(page.url()).pathname).toBe('/')
    })
  }

  test('шапка остаётся видимой после прокрутки и получает тень', async ({ page }) => {
    await gotoReady(page, '/')
    const header = page.getByRole('banner')
    await page.mouse.wheel(0, 1500)
    await expect(header).toBeInViewport()
    await expect(header).toHaveClass(/shadow-lg/)
  })
})

test.describe('шапка на внутренних страницах', () => {
  // Пункты шапки ведут на секции главной («/#services»): на внутренней странице таких секций нет
  for (const route of ['/about/', '/blog/', `/blog/${blogSlugs()[0]}/`]) {
    test(`«Услуги» в шапке на ${route} ведёт к услугам`, async ({ page }) => {
      await gotoReady(page, route)
      await page.getByRole('banner').getByRole('navigation').getByRole('link', { name: 'Услуги', exact: true }).click()
      await expect(page).toHaveURL(/\/(#services|services\/)$/, { timeout: 3_000 })
    })
  }

  test('логотип на внутренней странице ведёт на главную', async ({ page }) => {
    await gotoReady(page, '/services/')
    await page.getByRole('banner').getByRole('link', { name: /Лика Надточеева/ }).click()
    await expect(page).toHaveURL('/', { timeout: 3_000 })
  })

  test('в шапке есть ссылка на блог (правило CLAUDE.md: новая страница — в навигации Header)', async ({ page }) => {
    await gotoReady(page, '/')
    await expect(page.getByRole('banner').getByRole('link', { name: 'Блог' })).toBeVisible({ timeout: 2_000 })
  })
})

test.describe('внутренние страницы: верх контента', () => {
  // Шапка fixed (≈128px на десктопе, ≈88px на 375px): верхний отступ контента должен быть больше
  for (const route of ['/about/', '/services/', '/blog/', '/offer/', `/blog/${blogSlugs()[0]}/`]) {
    test(`${route} — верхняя ссылка «назад» не перекрыта шапкой`, async ({ page }) => {
      await gotoReady(page, route) // ждёт, пока шапка въедет на место
      const back = page.locator('main a').first()
      await back.click({ timeout: 2_000 })
    })
  }

  test('h1 внутренних страниц не перекрыт шапкой', async ({ page }) => {
    for (const route of ['/about/', '/services/', '/blog/', '/offer/', '/privacy/', `/blog/${blogSlugs()[0]}/`]) {
      await gotoReady(page, route)
      const header = await page.getByRole('banner').boundingBox()
      const h1 = await page.locator('main h1').first().boundingBox()
      expect(h1?.y ?? 0, route).toBeGreaterThanOrEqual((header?.height ?? 0) - 2)
    }
  })
})

test.describe('подвал главной', () => {
  const pages = [
    { label: 'Подробнее обо мне', path: '/about/' },
    { label: 'Все услуги', path: '/services/' },
    { label: 'Блог', path: '/blog/' },
    { label: 'Политика конфиденциальности', path: '/privacy/' },
    { label: 'Публичная оферта', path: '/offer/' },
  ]
  for (const { label, path } of pages) {
    test(`«${label}» открывает ${path}`, async ({ page }) => {
      await gotoReady(page, '/')
      await page.getByRole('contentinfo').getByRole('link', { name: label, exact: true }).click()
      await expect(page).toHaveURL(path)
      await expect(page.locator('h1').first()).toBeVisible()
    })
  }

  test('якорные ссылки подвала прокручивают к секциям', async ({ page }) => {
    await gotoReady(page, '/')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Отзывы', exact: true }).click()
    await expectScrolledTo(page, page.locator('#testimonials'))
  })

  test('кнопка «Наверх» появляется после прокрутки и возвращает к началу', async ({ page }) => {
    await gotoReady(page, '/')
    const toTop = page.getByRole('button', { name: 'Прокрутить наверх' })
    await expect(toTop).toBeHidden()
    await page.evaluate(() => window.scrollTo(0, 2000))
    await expect(toTop).toBeVisible()
    await toTop.click()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5)
  })
})

test.describe('CTA', () => {
  test('герой: «ЕСТЬ ВОПРОС - НАПИШИ» ведёт к форме', async ({ page }) => {
    await gotoReady(page, '/')
    // Клик в верхнюю часть кнопки: нижнюю перекрывает стрелка «вниз» (см. дефект ниже).
    await page.getByRole('link', { name: 'ЕСТЬ ВОПРОС - НАПИШИ' }).click({ position: { x: 40, y: 8 } })
    await expectScrolledTo(page, page.locator('#contact'))
    await expect(page.locator('#contact form')).toBeInViewport()
  })

  test('нижняя часть кнопки героя не перекрыта стрелкой «вниз»', async ({ page }) => {
    await gotoReady(page, '/')
    const cta = page.getByRole('link', { name: 'ЕСТЬ ВОПРОС - НАПИШИ' })
    await cta.scrollIntoViewIfNeeded()
    const box = await cta.boundingBox()
    const hit = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href'),
      { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + (box?.height ?? 0) - 5 },
    )
    expect(hit).toBe('#contact')
  })

  test('кнопки записи в карточках услуг ведут к форме', async ({ page }) => {
    await gotoReady(page, '/')
    const cta = page.locator('#services a[href="#contact"]')
    expect(await cta.count()).toBeGreaterThan(0)
    await cta.first().scrollIntoViewIfNeeded()
    await cta.first().click()
    await expectScrolledTo(page, page.locator('#contact'))
  })

  for (const route of ['/services/', '/about/', `/blog/${blogSlugs()[0]}/`]) {
    test(`${route}: «Записаться на консультацию» открывает форму на главной`, async ({ page }) => {
      await gotoReady(page, route)
      await page.getByRole('link', { name: 'Записаться на консультацию' }).last().click()
      await expect(page).toHaveURL(/\/#contact$/)
      await expect(page.locator('#contact form')).toBeInViewport({ timeout: 5_000 })
    })
  }

  test('/services/: у каждой из 6 карточек есть «Записаться» на /#contact', async ({ page }) => {
    await gotoReady(page, '/services/')
    const links = page.getByRole('link', { name: 'Записаться', exact: true })
    await expect(links).toHaveCount(6)
    for (const href of await links.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) {
      expect(href).toBe('/#contact')
    }
  })
})

test.describe('блог', () => {
  test('из списка открывается каждая статья и «Все статьи» возвращает в список', async ({ page }) => {
    for (const slug of blogSlugs()) {
      await gotoReady(page, '/blog/')
      await page.locator(`a[href="/blog/${slug}/"]`).click()
      await expect(page).toHaveURL(`/blog/${slug}/`)
      await expect(page.locator('article h2').first()).toBeVisible()
      await page.getByRole('link', { name: 'Все статьи' }).last().click()
      await expect(page).toHaveURL('/blog/')
    }
  })

  test('статья: «Подробнее обо мне» ведёт на /about/', async ({ page }) => {
    await gotoReady(page, `/blog/${blogSlugs()[0]}/`)
    await page.getByRole('link', { name: /Подробнее обо мне/ }).click()
    await expect(page).toHaveURL('/about/')
  })

  test('кнопки «На главную»/«Вернуться на главную» на внутренних страницах', async ({ page }) => {
    for (const route of ['/about/', '/services/', '/blog/', '/offer/', '/privacy/']) {
      await gotoReady(page, route)
      await page.getByRole('link', { name: 'Вернуться на главную' }).click()
      await expect(page).toHaveURL('/')
    }
  })
})

test.describe('404 и редиректы', () => {
  test('страница 404 показывает текст и ведёт на главную', async ({ page }) => {
    await gotoReady(page, '/404.html')
    await expect(page.getByRole('heading', { name: 'Страница не найдена' })).toBeVisible()
    await page.getByRole('link', { name: 'Вернуться на главную' }).click()
    await expect(page).toHaveURL('/')
  })

  test('несуществующий адрес отдаёт 404 и страницу «не найдена»', async ({ page }) => {
    const res = await gotoReady(page, '/no-such-page/')
    expect(res?.status()).toBe(404)
    await expect(page.getByRole('heading', { name: 'Страница не найдена' })).toBeVisible()
  })
  // Редирект /about → /about/ проверяется в tests/integration/nginx (зависит от порта и прокси).
})
