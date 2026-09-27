import fs from 'node:fs'
import path from 'node:path'

export const APP_ROOT = path.resolve(__dirname, '../..')
export const PUBLIC_DIR = path.join(APP_ROOT, 'public')
export const BLOG_DIR = path.join(APP_ROOT, 'src/lib/content/blog')

// Маркеры незаполненного контента. Слово «пример» не включено: оно законно
// встречается в русском тексте («например»), а «example» в slug ловит отдельный тест.
const PLACEHOLDER_PATTERNS: RegExp[] = [
  /\bTODO\b/i,
  /\bFIXME\b/i,
  /\bTBD\b/i,
  /\bXXX\b/,
  /lorem/i,
  /ipsum/i,
  /placeholder/i,
  /\{\{.*\}\}/,
  /\[\s*(вставить|заполнить|текст|название)[^\]]*\]/i,
  /заглушк/i,
  /undefined|null|NaN|\[object Object\]/,
]

export function findPlaceholders(text: string): string[] {
  return PLACEHOLDER_PATTERNS.filter((re) => re.test(text)).map((re) => re.source)
}

export interface StringEntry {
  path: string
  value: string
}

/** Все строковые значения объекта с путями вида `services[2].title`. */
export function collectStrings(value: unknown, prefix = ''): StringEntry[] {
  if (typeof value === 'string') return [{ path: prefix, value }]
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => collectStrings(item, `${prefix}[${i}]`))
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) =>
      collectStrings(item, prefix ? `${prefix}.${key}` : key),
    )
  }
  return []
}

/** Путь из `public/`: `/images/a.jpg` → абсолютный путь файла, если он существует. */
export function publicFileExists(urlPath: string): boolean {
  const clean = decodeURIComponent(urlPath.split(/[?#]/)[0])
  if (!clean.startsWith('/')) return false
  const full = path.join(PUBLIC_DIR, clean)
  return full.startsWith(PUBLIC_DIR) && fs.existsSync(full) && fs.statSync(full).isFile()
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** «Сегодня» в UTC: сборка идёт в CI в UTC, дата в будущем относительно неё — ошибка. */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function duplicates<T>(items: T[]): T[] {
  const seen = new Set<T>()
  const dup = new Set<T>()
  for (const item of items) {
    if (seen.has(item)) dup.add(item)
    seen.add(item)
  }
  return [...dup]
}

/** Публичные маршруты сайта (со слэшем на конце, как в sitemap). */
export const STATIC_ROUTES = ['/', '/about/', '/services/', '/blog/', '/offer/', '/privacy/']

export function blogSlugs(): string[] {
  return fs
    .readdirSync(BLOG_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.replace(/\.md$/, ''))
    .sort()
}

export function allRoutes(): string[] {
  return [...STATIC_ROUTES, ...blogSlugs().map((s) => `/blog/${s}/`)]
}
