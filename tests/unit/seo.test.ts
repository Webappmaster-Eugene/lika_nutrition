import { describe, expect, it } from 'vitest'
import {
  getArticleStructuredData,
  getBreadcrumbListStructuredData,
  getFAQPageStructuredData,
  getServiceStructuredDataExtended,
  getStructuredDataGraph,
} from '@/lib/utils/seo'
import { siteConfig } from '@/lib/constants/seo'
import sitemap from '@/app/sitemap'
import robots from '@/app/robots'
import { allRoutes } from '../helpers/content'

describe('getBreadcrumbListStructuredData', () => {
  it('строит абсолютные URL со слэшем на конце и нумерацию с 1', () => {
    const data = getBreadcrumbListStructuredData([
      { name: 'Главная', url: '/' },
      { name: 'Блог', url: '/blog/' },
      { name: 'Статья' },
    ])
    expect(data.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Главная', item: 'https://likanutrition.ru/' },
      { '@type': 'ListItem', position: 2, name: 'Блог', item: 'https://likanutrition.ru/blog/' },
      { '@type': 'ListItem', position: 3, name: 'Статья' },
    ])
  })

  it('абсолютный URL без слэша дополняется слэшем', () => {
    const data = getBreadcrumbListStructuredData([{ name: 'Главная', url: 'https://likanutrition.ru' }])
    expect(data.itemListElement[0].item).toBe('https://likanutrition.ru/')
  })
})

describe('getArticleStructuredData', () => {
  it('картинка становится абсолютной, дата публикации = дата изменения', () => {
    const a = getArticleStructuredData('Заголовок', 'Описание', '2026-04-05', '/images/a.jpg')
    expect(a.image).toBe('https://likanutrition.ru/images/a.jpg')
    expect(a.datePublished).toBe('2026-04-05')
    expect(a.dateModified).toBe('2026-04-05')
    expect(a.author.name).toBe(siteConfig.person.name)
    expect(a.author.url).toBe(siteConfig.url + '/about/')
  })
  it('без картинки поля image нет в JSON', () => {
    const a = getArticleStructuredData('З', 'О', '2026-04-05')
    expect(JSON.parse(JSON.stringify(a))).not.toHaveProperty('image')
  })
})

describe('getFAQPageStructuredData', () => {
  it('каждый вопрос — Question с Answer', () => {
    const d = getFAQPageStructuredData([{ question: 'В?', answer: 'О.' }])
    expect(d.mainEntity).toEqual([
      { '@type': 'Question', name: 'В?', acceptedAnswer: { '@type': 'Answer', text: 'О.' } },
    ])
  })
})

describe('JSON-LD не выдумывает фактов', () => {
  const graph = JSON.stringify(getStructuredDataGraph())

  it('в общем графе нет рейтингов и отзывов (их нет на сайте в виде оценок)', () => {
    expect(graph).not.toMatch(/AggregateRating|"Review"|ratingValue/)
  })

  it('контакты в графе совпадают с siteConfig', () => {
    expect(graph).toContain(siteConfig.person.email)
    expect(graph).toContain(siteConfig.social.telegram)
  })

  it('Offer услуги содержит priceCurrency', () => {
    const s = getServiceStructuredDataExtended('Консультация', 'Описание', '3500')
    expect(s.offers).toMatchObject({ '@type': 'Offer', price: '3500', priceCurrency: 'RUB' })
  })

  it('в WebSite нет SearchAction на несуществующий поиск', () => {
    expect(graph).not.toContain('SearchAction')
  })
})

describe('sitemap.ts и robots.ts', () => {
  const entries = sitemap()

  it('содержит ровно все публичные маршруты, каждый со слэшем на конце', () => {
    const paths = entries.map((e) => new URL(e.url).pathname).sort()
    expect(paths).toEqual(allRoutes().sort())
  })

  it('lastModified статей — дата статьи, а не время сборки', () => {
    const post = entries.find((e) => e.url.includes('/blog/defitsit-zheleza-simptomy/'))
    expect(post?.lastModified).toEqual(new Date('2026-12-21'))
  })

  it('priority в диапазоне 0–1, главная — максимальная', () => {
    for (const e of entries) expect(e.priority).toBeGreaterThanOrEqual(0)
    expect(entries[0].url).toMatch(/\/$/)
    expect(entries[0].priority).toBe(1)
  })

  it('robots не закрывает публичные страницы и указывает sitemap', () => {
    const r = robots()
    const rules = Array.isArray(r.rules) ? r.rules : [r.rules]
    for (const rule of rules) {
      const disallow = ([] as string[]).concat(rule.disallow ?? [])
      for (const route of [...allRoutes(), '/_next/static/css/test.css', '/_next/static/chunks/app.js']) {
        expect(disallow.some((d) => route.startsWith(d)), `${route} закрыт для ${rule.userAgent}`).toBe(false)
      }
    }
    expect(r.sitemap).toMatch(/\/sitemap\.xml$/)
  })
})
