import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { describe, expect, it } from 'vitest'
import { getAllPosts, getPostBySlug, getPostContentHtml } from '@/lib/utils/blog'
import {
  BLOG_DIR,
  allRoutes,
  blogSlugs,
  duplicates,
  findPlaceholders,
  isValidIsoDate,
  publicFileExists,
  todayIso,
} from '../helpers/content'
import { checkLinks, headingLevelSkips, parseMarkdown } from '../helpers/markdown'

// Схема frontmatter по факту кода (src/lib/utils/blog.ts) и CLAUDE.md:
// title, excerpt (он же meta description), date, image, tags.
// Slug берётся из имени файла; поле slug во frontmatter код игнорирует.
const ALLOWED_KEYS = new Set(['title', 'excerpt', 'date', 'updated', 'image', 'tags'])
const TITLE_MAX = 70 // + суффикс шаблона « | Нутрициолог Лика Надточеева»
const EXCERPT_MIN = 50
const EXCERPT_MAX = 160

// Известные дефекты контента. Тест помечен it.fails: он «зелёный», пока дефект есть,
// и упадёт, когда дефект исправят, — тогда запись отсюда нужно удалить.
type CaseKey = 'noBodyH1' | 'image' | 'notDemo' | 'thin'

const KNOWN: Record<string, Partial<Record<CaseKey, string>>> = {
  'example-article': {
    notDemo: 'сохранены исходный URL example-article и дата публикации 2024-01-15',
  },
}

function caseFor(slug: string, key: CaseKey) {
  return KNOWN[slug]?.[key] ? it.fails : it
}

const files = fs.readdirSync(BLOG_DIR)
const slugs = blogSlugs()

function read(slug: string) {
  const raw = fs.readFileSync(path.join(BLOG_DIR, `${slug}.md`), 'utf8')
  return { raw, ...matter(raw) }
}

describe('блог: каталог статей', () => {
  it('в каталоге есть статьи', () => {
    expect(slugs.length).toBeGreaterThan(0)
  })

  it('в каталоге только .md (иначе файл молча не попадёт в блог)', () => {
    const foreign = files.filter((f) => !f.endsWith('.md') && !f.startsWith('.'))
    expect(foreign).toEqual([])
  })

  it('имена файлов — латиница в kebab-case (это URL статьи)', () => {
    const bad = slugs.filter((s) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s))
    expect(bad).toEqual([])
  })

  it('slug уникальны без учёта регистра (macOS/Windows не различают регистр)', () => {
    expect(duplicates(slugs.map((s) => s.toLowerCase()))).toEqual([])
  })

  it('заголовки и описания статей уникальны', () => {
    const posts = slugs.map((s) => read(s).data)
    expect(duplicates(posts.map((p) => String(p.title).trim().toLowerCase()))).toEqual([])
    expect(duplicates(posts.map((p) => String(p.excerpt).trim().toLowerCase()))).toEqual([])
  })
})

describe.each(slugs)('статья %s', (slug) => {
  const { data, content } = read(slug)

  it('frontmatter содержит только известные поля', () => {
    const unknown = Object.keys(data).filter((k) => !ALLOWED_KEYS.has(k))
    expect(unknown, `неизвестные поля (опечатка?): ${unknown.join(', ')}`).toEqual([])
  })

  it(`title — непустая строка ≤ ${TITLE_MAX} символов`, () => {
    expect(typeof data.title).toBe('string')
    expect(data.title.trim().length).toBeGreaterThan(10)
    expect(data.title.length).toBeLessThanOrEqual(TITLE_MAX)
    expect(data.title).toBe(data.title.trim())
  })

  it(`excerpt (meta description) — ${EXCERPT_MIN}–${EXCERPT_MAX} символов`, () => {
    expect(typeof data.excerpt).toBe('string')
    const len = data.excerpt.trim().length
    expect(len).toBeGreaterThanOrEqual(EXCERPT_MIN)
    expect(len).toBeLessThanOrEqual(EXCERPT_MAX)
  })

  it('date — строка в кавычках формата YYYY-MM-DD и реальная дата', () => {
    // Без кавычек gray-matter вернёт объект Date: сортировка и <time dateTime> сломаются.
    expect(typeof data.date, 'дата без кавычек парсится YAML как Date').toBe('string')
    expect(isValidIsoDate(data.date)).toBe(true)
  })

  it('date не в будущем (отложенной публикации в коде нет: статья выходит сразу)', () => {
    expect(data.date <= todayIso()).toBe(true)
  })

  it('дата обновления и ссылки на услугу и источники', () => {
    expect(isValidIsoDate(data.updated)).toBe(true)
    expect(data.updated >= data.date && data.updated <= todayIso()).toBe(true)
    expect(content).toContain('](/services/)')
    expect(content.split('](https://').length).toBeGreaterThanOrEqual(3)
  })

  it('tags — непустой массив уникальных непустых строк', () => {
    expect(Array.isArray(data.tags)).toBe(true)
    expect(data.tags.length).toBeGreaterThan(0)
    for (const tag of data.tags) {
      expect(typeof tag).toBe('string')
      expect(tag.trim()).not.toBe('')
    }
    expect(duplicates(data.tags.map((t: string) => t.toLowerCase()))).toEqual([])
  })

  caseFor(slug, 'image')('image — либо отсутствует, либо существующий файл в public/images/', () => {
    if (!('image' in data)) return
    expect(typeof data.image).toBe('string')
    expect(data.image, 'пустая строка').not.toBe('')
    expect(data.image.startsWith('/images/')).toBe(true)
    expect(publicFileExists(data.image), `нет файла public${data.image}`).toBe(true)
  })

  it('нет плейсхолдеров и незаполненного текста', () => {
    expect(findPlaceholders(`${data.title}\n${data.excerpt}\n${content}`)).toEqual([])
  })

  caseFor(slug, 'notDemo')('это не демо-контент шаблона', () => {
    expect(slug).not.toMatch(/example|sample|test|demo/)
    expect(data.date >= '2025-01-01', 'дата раньше запуска практики').toBe(true)
  })

  caseFor(slug, 'thin')('тело статьи содержательно (≥ 1500 символов, ≥ 2 разделов h2)', () => {
    const { headings } = parseMarkdown(content)
    expect(content.trim().length).toBeGreaterThanOrEqual(1500)
    expect(headings.filter((h) => h.depth === 2).length).toBeGreaterThanOrEqual(2)
  })

  caseFor(slug, 'noBodyH1')('в теле нет h1 — его рисует страница из title', () => {
    const { headings } = parseMarkdown(content)
    expect(headings.filter((h) => h.depth === 1).map((h) => h.text)).toEqual([])
  })

  it('заголовки внутри статьи не повторяются', () => {
    const { headings } = parseMarkdown(content)
    expect(duplicates(headings.map((h) => `${h.depth}:${h.text.toLowerCase()}`))).toEqual([])
  })

  it('уровни заголовков идут без пропусков', () => {
    const { headings } = parseMarkdown(content)
    expect(headingLevelSkips(headings)).toEqual([])
  })

  it('внутренние ссылки и картинки ведут на существующие маршруты и файлы', () => {
    const { links } = parseMarkdown(content)
    const problems = checkLinks(links, { routes: allRoutes(), fileExists: publicFileExists })
    expect(problems).toEqual([])
  })

  it('markdown рендерится в HTML без ошибок', async () => {
    const html = await getPostContentHtml(content)
    expect(html.length).toBeGreaterThan(content.length / 2)
    expect(html).toContain('<h2>')
    expect(html).not.toMatch(/<script/i)
  })
})

describe('логика публикации (src/lib/utils/blog.ts)', () => {
  it('getAllPosts публикует ровно все .md файлы, slug = имя файла', () => {
    expect(getAllPosts().map((p) => p.slug).sort()).toEqual(slugs)
  })

  it('статьи отсортированы от новых к старым', () => {
    const dates = getAllPosts().map((p) => p.date)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('getPostBySlug возвращает те же данные, что getAllPosts', () => {
    for (const post of getAllPosts()) {
      expect(getPostBySlug(post.slug)).toEqual(post)
    }
  })

  it('getPostBySlug для несуществующей статьи возвращает null', () => {
    expect(getPostBySlug('no-such-post-404')).toBeNull()
  })
})

describe('проверка ссылок статей сама ловит ошибки (самопроверка хелпера)', () => {
  const md = [
    '## Раздел',
    '[ok](/services/) [нет-слэша](/about) [нет-маршрута](/prices/) [http](http://example.com)',
    '![img](/images/logo.png) ![нет](/images/nope.jpg) [отн](images/a.jpg) [свой](https://likanutrition.ru/blog/)',
    '#### Пропуск уровня',
  ].join('\n')
  const { links, headings } = parseMarkdown(md)
  const problems = checkLinks(links, { routes: allRoutes(), fileExists: publicFileExists })

  it('находит все шесть дефектов и не трогает корректные ссылки', () => {
    expect(problems.map((p) => p.url).sort()).toEqual(
      ['/about', '/prices/', 'http://example.com', '/images/nope.jpg', 'images/a.jpg', 'https://likanutrition.ru/blog/'].sort(),
    )
  })

  it('находит пропуск уровня заголовка', () => {
    expect(headingLevelSkips(headings).map((h) => h.text)).toEqual(['Пропуск уровня'])
  })
})
