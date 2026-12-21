import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { beforeAll, describe, expect, it } from 'vitest'
import { services } from '@/lib/content/services'
import { socialLinks } from '@/lib/constants/social'
import { BLOG_DIR, allRoutes, blogSlugs, duplicates, findPlaceholders } from '../../helpers/content'
import {
  OUT_DIR,
  SITE_URL,
  assertOutExists,
  internalRefs,
  jsonLd,
  listFiles,
  meta,
  metaAll,
  outFileExists,
  page,
  pageFile,
  visibleText,
  type JsonLd,
} from '../../helpers/out'

beforeAll(() => assertOutExists())

const ROUTES = allRoutes()
const POSTS = blogSlugs().map((slug) => ({ slug, route: `/blog/${slug}/`, ...matter(fs.readFileSync(path.join(BLOG_DIR, `${slug}.md`), 'utf8')) }))
const BRAND = 'Нутрициолог Лика Надточеева'

type Check =
  | 'titleBrand'
  | 'ogUrl'
  | 'ogImage'
  | 'twitter'
  | 'singleH1'
  | 'offers'
  | 'noFakeRating'
  | 'anchors'
  | 'descLen'
  | 'breadcrumbs'

// Известные дефекты, подтверждённые на сборке. it.fails держит их видимыми: когда дефект
// исправят, тест упадёт с «expected to fail» — строку нужно удалить.
const KNOWN: Partial<Record<Check, Record<string, string>>> = {}

function check(route: string, name: Check) {
  return KNOWN[name]?.[route] ? it.fails : it
}

function types(item: JsonLd): string[] {
  return ([] as string[]).concat(item['@type'] ?? [])
}

describe('состав out/', () => {
  it('сгенерированы все страницы и статьи', () => {
    const missing = ROUTES.filter((r) => !outFileExists(r))
    expect(missing).toEqual([])
  })

  it('нет лишних HTML-страниц (забытых маршрутов, черновиков)', () => {
    const expected = new Set([...ROUTES.map((r) => path.join(r.slice(1), 'index.html')), '404.html', '404/index.html'])
    const proofs = fs.readdirSync('public').filter((file) => /^(google[a-f0-9]+|yandex_[a-f0-9]+)\.html$/.test(file))
    expect(proofs).toHaveLength(2)
    for (const file of proofs) {
      const html = fs.readFileSync(path.join(OUT_DIR, file), 'utf8')
      if (file.startsWith('google')) expect(html.trim()).toBe('google-site-verification: ' + file)
      else expect(html).toContain('Verification: ' + file.slice(7, -5))
      expect(html).not.toContain('<script')
      expected.add(file)
    }
    const extra = listFiles(OUT_DIR, '.html').filter((f) => !expected.has(f))
    expect(extra).toEqual([])
  })

  it('есть robots.txt, sitemap.xml, favicon', () => {
    for (const f of ['robots.txt', 'sitemap.xml', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png']) {
      expect(fs.existsSync(path.join(OUT_DIR, f)), f).toBe(true)
    }
  })

  it('title и description уникальны между страницами', () => {
    const titles = ROUTES.map((r) => page(r).querySelector('title')?.textContent ?? '')
    const descs = ROUTES.map((r) => meta(page(r), 'description') ?? '')
    expect(duplicates(titles)).toEqual([])
    expect(duplicates(descs)).toEqual([])
  })
})

describe.each(ROUTES)('страница %s', (route) => {
  const root = () => page(route)
  const canonicalUrl = `${SITE_URL}${route}`

  it('html lang="ru", есть viewport и charset', () => {
    expect(root().querySelector('html')?.getAttribute('lang')).toBe('ru')
    expect(meta(root(), 'viewport')).toMatch(/width=device-width/)
    expect(root().querySelector('meta[charset]')).not.toBeNull()
  })

  it('title непустой и не длиннее 100 символов', () => {
    const title = root().querySelector('title')?.textContent ?? ''
    expect(title.length).toBeGreaterThan(10)
    expect(title.length).toBeLessThanOrEqual(100)
  })

  check(route, 'titleBrand')('бренд в title не повторяется', () => {
    const title = root().querySelector('title')?.textContent ?? ''
    expect(title.split(BRAND).length - 1).toBeLessThanOrEqual(1)
  })

  check(route, 'descLen')('meta description 50–160 символов', () => {
    const d = meta(root(), 'description') ?? ''
    expect(d.length).toBeGreaterThanOrEqual(50)
    expect(d.length).toBeLessThanOrEqual(160)
  })

  it('canonical абсолютный, https, на эту же страницу со слэшем', () => {
    const links = root().querySelectorAll('link[rel="canonical"]')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe(canonicalUrl)
  })

  it('индексация разрешена и robots-мета одна', () => {
    const robots = metaAll(root(), 'robots')
    expect(robots).toHaveLength(1)
    expect(robots[0]).not.toMatch(/noindex|nofollow/)
  })

  it('og:title, og:description, og:type заполнены', () => {
    expect(meta(root(), 'og:title')?.length).toBeGreaterThan(5)
    expect(meta(root(), 'og:description')?.length).toBeGreaterThan(20)
    expect(['website', 'article']).toContain(meta(root(), 'og:type') ?? 'website')
  })

  check(route, 'ogUrl')('og:url совпадает с canonical', () => {
    expect(meta(root(), 'og:url')).toBe(canonicalUrl)
  })

  check(route, 'ogImage')('og:image абсолютный и файл существует', () => {
    const img = meta(root(), 'og:image')
    expect(img, 'нет og:image').toBeTruthy()
    expect(img?.startsWith(`${SITE_URL}/`)).toBe(true)
    expect(outFileExists(new URL(img ?? '').pathname)).toBe(true)
  })

  check(route, 'twitter')('twitter:title совпадает с og:title', () => {
    expect(meta(root(), 'twitter:title')).toBe(meta(root(), 'og:title'))
  })

  check(route, 'singleH1')('ровно один заголовок первого уровня', () => {
    const h1 = root().querySelectorAll('h1, [role="heading"][aria-level="1"]')
    expect(h1.map((h) => h.textContent.trim().slice(0, 60))).toHaveLength(1)
  })

  it('JSON-LD парсится, у каждого блока schema.org и @type', () => {
    const items = jsonLd(root())
    expect(items.length).toBeGreaterThan(0)
    for (const item of items) {
      expect(item['@context']).toBe('https://schema.org')
      expect(types(item).length).toBeGreaterThan(0)
    }
  })

  it('общий граф layout на месте: Organization, Person, ProfessionalService, WebSite', () => {
    const all = jsonLd(root()).flatMap(types)
    for (const t of ['Organization', 'Person', 'ProfessionalService', 'WebSite']) expect(all).toContain(t)
  })

  it('URL в JSON-LD ведут на существующие страницы и файлы сайта', () => {
    const urls = JSON.stringify(jsonLd(root())).match(/https?:\/\/[^"\s]+/g) ?? []
    const own = urls.filter((u) => u.startsWith(SITE_URL) && !u.includes('{'))
    const broken = own.filter((u) => {
      const p = new URL(u).pathname
      return !outFileExists(p === '' ? '/' : p) && !outFileExists(`${p}/`)
    })
    expect(broken).toEqual([])
  })

  check(route, 'breadcrumbs')('есть BreadcrumbList', () => {
    expect(jsonLd(root()).filter((i) => types(i).includes('BreadcrumbList')).length).toBeGreaterThanOrEqual(1)
  })

  it('BreadcrumbList (если есть): последовательные позиции, ссылки на существующие маршруты', () => {
    const crumbs = jsonLd(root()).filter((i) => types(i).includes('BreadcrumbList'))
    for (const c of crumbs) {
      const items = c.itemListElement as { position: number; item?: string }[]
      items.forEach((it, i) => expect(it.position).toBe(i + 1))
      for (const it of items.filter((x) => x.item)) {
        expect(it.item?.endsWith('/'), it.item).toBe(true)
        expect(ROUTES).toContain(new URL(it.item ?? '').pathname)
      }
    }
  })

  check(route, 'offers')('Offer в JSON-LD: числовая цена и priceCurrency', () => {
    const offers = jsonLd(root())
      .filter((i) => types(i).includes('Service'))
      .map((s) => s.offers as { price?: string; priceCurrency?: string } | undefined)
      .filter(Boolean)
    for (const o of offers) {
      expect(o?.price).toMatch(/^\d+(\.\d+)?$/)
      expect(o?.priceCurrency).toBe('RUB')
    }
  })

  check(route, 'noFakeRating')('нет выдуманных рейтингов (AggregateRating/Review)', () => {
    const all = jsonLd(root()).flatMap(types)
    expect(all).not.toContain('AggregateRating')
    expect(all).not.toContain('Review')
  })

  it('все внутренние ссылки и ассеты существуют в out/', () => {
    const broken = internalRefs(root())
      .filter(({ url }) => !url.startsWith('/#') && !outFileExists(url))
      .map(({ attr, url }) => `${attr} ${url}`)
    expect([...new Set(broken)]).toEqual([])
  })

  it('ссылки на страницы — со слэшем на конце (иначе редирект nginx)', () => {
    const noSlash = root()
      .querySelectorAll('a[href^="/"]')
      .map((a) => a.getAttribute('href') ?? '')
      .map((h) => h.split('#')[0])
      .filter((h) => h && !h.endsWith('/') && !/\.[a-z0-9]{2,5}$/i.test(h))
    expect([...new Set(noSlash)]).toEqual([])
  })

  check(route, 'anchors')('якорные ссылки ведут на существующие id', () => {
    const ids = new Set(root().querySelectorAll('[id]').map((e) => e.id))
    const homeIds = new Set(page('/').querySelectorAll('[id]').map((e) => e.id))
    const broken = root()
      .querySelectorAll('a[href*="#"]')
      .map((a) => a.getAttribute('href') ?? '')
      .filter((h) => {
        const [p, id] = h.split('#')
        if (!id) return false
        if (p === '') return !ids.has(id)
        if (p === '/') return !homeIds.has(id)
        return false
      })
    expect([...new Set(broken)]).toEqual([])
  })

  it('внешние ссылки: https, target=_blank только с rel=noopener', () => {
    for (const a of root().querySelectorAll('a[href^="http"]')) {
      const href = a.getAttribute('href') ?? ''
      if (href.startsWith(SITE_URL)) continue
      expect(href, href).toMatch(/^https:\/\//)
      if (a.getAttribute('target') === '_blank') expect(a.getAttribute('rel') ?? '', href).toMatch(/noopener/)
    }
  })

  it('контакты (tel, mailto, Telegram, WhatsApp) совпадают с socialLinks', () => {
    const hrefs = root().querySelectorAll('a[href]').map((a) => a.getAttribute('href') ?? '')
    const phone = `tel:${socialLinks.phone.replace(/[\s-]/g, '')}`
    for (const h of hrefs.filter((x) => x.startsWith('tel:'))) expect(h).toBe(phone)
    for (const h of hrefs.filter((x) => x.startsWith('mailto:'))) expect(h).toBe(`mailto:${socialLinks.email}`)
    for (const h of hrefs.filter((x) => x.includes('t.me/'))) expect(h).toBe(socialLinks.telegram)
    for (const h of hrefs.filter((x) => x.includes('wa.me/'))) expect(h).toBe(socialLinks.whatsapp)
  })

  it('в видимом тексте нет плейсхолдеров и артефактов рендера (undefined, NaN, [object Object])', () => {
    expect(findPlaceholders(visibleText(root()))).toEqual([])
  })
})

describe('главная: контент в HTML совпадает с данными', () => {
  const text = () => visibleText(page('/'))

  it('все секции-якоря есть', () => {
    const ids = page('/').querySelectorAll('[id]').map((e) => e.id)
    for (const id of ['hero', 'about', 'services', 'testimonials', 'faq', 'contact']) expect(ids).toContain(id)
  })

  it('каждая услуга и её цена видны на главной и на /services/', () => {
    for (const r of ['/', '/services/']) {
      const t = visibleText(page(r))
      for (const s of services) {
        expect(t, `${r}: ${s.title}`).toContain(s.title)
        expect(t, `${r}: ${s.price}`).toContain(s.price)
      }
    }
  })

  it('вопросы FAQPage в JSON-LD видны на странице (разметка не расходится с текстом)', () => {
    const faq = jsonLd(page('/')).find((i) => types(i).includes('FAQPage'))
    const questions = (faq?.mainEntity as { name: string }[]).map((q) => q.name)
    expect(questions.length).toBeGreaterThan(3)
    for (const q of questions) expect(text()).toContain(q)
  })

  it('форма заявки отрендерена статически с обязательными полями', () => {
    const form = page('/').querySelector('form')
    expect(form).not.toBeNull()
    for (const name of ['name', 'phone', 'email']) {
      expect(form?.querySelector(`input[name="${name}"][required]`), name).not.toBeNull()
    }
    expect(form?.querySelector('input[type="checkbox"][required]')).not.toBeNull()
  })
})

describe('блог в HTML', () => {
  it('список /blog/ содержит карточку и ссылку на каждую статью', () => {
    const root = page('/blog/')
    const hrefs = root.querySelectorAll('a').map((a) => a.getAttribute('href'))
    for (const p of POSTS) {
      expect(hrefs, p.slug).toContain(p.route)
      expect(visibleText(root)).toContain(p.data.title)
    }
  })

  describe.each(POSTS)('статья $slug', (post) => {
    it('h1 = title из frontmatter, <title> начинается с него', () => {
      const root = page(post.route)
      expect(root.querySelector('h1')?.textContent.trim()).toBe(post.data.title)
      expect(root.querySelector('title')?.textContent.startsWith(post.data.title)).toBe(true)
      expect(meta(root, 'description')).toBe(post.data.excerpt)
    })

    it('Article JSON-LD соответствует frontmatter', () => {
      const article = jsonLd(page(post.route)).find((i) => types(i).includes('Article'))
      expect(article).toMatchObject({
        author: { name: 'Лика Надточеева', url: SITE_URL + '/about/' },
        dateModified: post.data.updated,
      })
      expect(article).toMatchObject({ headline: post.data.title, description: post.data.excerpt, datePublished: post.data.date })
    })

    it('<time datetime> = дата статьи, og:type = article', () => {
      const root = page(post.route)
      expect(root.querySelector('time')?.getAttribute('datetime')).toBe(post.data.date)
      expect(meta(root, 'og:type')).toBe('article')
    })

    it('последняя «хлебная крошка» — заголовок статьи', () => {
      const crumbs = jsonLd(page(post.route)).find((i) => types(i).includes('BreadcrumbList'))
      const items = crumbs?.itemListElement as { name: string }[]
      expect(items.map((i) => i.name)).toEqual(['Главная', 'Блог', post.data.title])
    })

    it('тело статьи отрендерено из markdown', () => {
      const article = page(post.route).querySelector('article')
      expect(article?.querySelectorAll('h2').length).toBeGreaterThanOrEqual(2)
      expect(article?.textContent.length).toBeGreaterThan(500)
    })
  })
})

describe('страница 404', () => {
  const root = () => pageFile('404.html')

  it('текст «Страница не найдена» и ссылка на главную', () => {
    expect(visibleText(root())).toContain('Страница не найдена')
    expect(root().querySelectorAll('a').map((a) => a.getAttribute('href'))).toContain('/')
  })

  it('есть noindex', () => {
    expect(metaAll(root(), 'robots').some((r) => r.includes('noindex'))).toBe(true)
  })

  it('нет противоречащих robots «index» и canonical на главную', () => {
    expect(metaAll(root(), 'robots').filter((r) => /(^|,\s*)index/.test(r))).toEqual([])
    expect(root().querySelector('link[rel="canonical"]')).toBeNull()
  })
})

describe('sitemap.xml', () => {
  const xml = () => fs.readFileSync(path.join(OUT_DIR, 'sitemap.xml'), 'utf8')
  const locs = () => [...xml().matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])

  it('валидный urlset по схеме sitemaps.org', () => {
    expect(xml()).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/)
    expect(xml()).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
  })

  it('содержит все публичные URL и только их, без дублей', () => {
    expect(duplicates(locs())).toEqual([])
    expect([...locs()].sort()).toEqual(ROUTES.map((r) => `${SITE_URL}${r}`).sort())
  })

  it('каждый URL существует в out/ и индексируем', () => {
    for (const loc of locs()) {
      const route = new URL(loc).pathname
      expect(outFileExists(route), loc).toBe(true)
      expect(metaAll(page(route), 'robots').join(' '), loc).not.toMatch(/noindex/)
    }
  })

  it('lastmod — валидные даты не из будущего', () => {
    const dates = [...xml().matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => new Date(m[1]))
    expect(dates.length).toBe(locs().length)
    for (const d of dates) {
      expect(Number.isNaN(d.getTime())).toBe(false)
      expect(d.getTime()).toBeLessThanOrEqual(Date.now() + 60_000)
    }
  })
})

describe('robots.txt', () => {
  const txt = () => fs.readFileSync(path.join(OUT_DIR, 'robots.txt'), 'utf8')

  it('указывает sitemap на домен сборки', () => {
    expect(txt()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`)
  })

  it('не закрывает сайт целиком ни для одного робота', () => {
    expect(txt()).not.toMatch(/^Disallow:\s*\/\s*$/m)
  })

  it('Host совпадает с доменом сборки', () => {
    expect(txt()).toContain(`Host: ${SITE_URL}`)
  })
})

describe('CSS', () => {
  it('url(...) в собранных стилях ведут на существующие файлы', () => {
    const cssFiles = listFiles(path.join(OUT_DIR, '_next'), '.css')
    expect(cssFiles.length).toBeGreaterThan(0)
    const broken: string[] = []
    for (const f of cssFiles) {
      const css = fs.readFileSync(path.join(OUT_DIR, f), 'utf8')
      for (const m of css.matchAll(/url\(([^)]+)\)/g)) {
        const u = m[1].replace(/['"]/g, '')
        if (u.startsWith('data:') || u.startsWith('#')) continue
        if (u.startsWith('/') && !outFileExists(u)) broken.push(`${f}: ${u}`)
      }
    }
    expect(broken).toEqual([])
  })
})

describe('первый экран главной', () => {
  it('показывает слоган сразу и отдаёт фотографии подходящей ширины', () => {
    const hero = page('/').querySelector('#hero')
    expect(hero?.querySelector('p')?.getAttribute('style') ?? '').not.toContain('opacity:0')
    const portrait = hero?.querySelector('picture img')
    expect(portrait?.getAttribute('loading')).toBe('eager')
    expect(portrait?.getAttribute('fetchpriority')).toBe('high')
    const variants = hero?.querySelector('picture source')?.getAttribute('srcset')?.split(', ') ?? []
    expect(variants).toHaveLength(2)
    for (const variant of variants) {
      const [file, width] = variant.split(' ')
      const buf = fs.readFileSync(path.join(OUT_DIR, file))
      expect(buf.toString('ascii', 8, 12)).toBe('WEBP')
      expect(buf.length).toBeLessThan(width === '480w' ? 75000 : 150000)
    }
  })
})
