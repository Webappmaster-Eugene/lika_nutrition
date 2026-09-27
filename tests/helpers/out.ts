import fs from 'node:fs'
import path from 'node:path'
import { parse, type HTMLElement } from 'node-html-parser'
import { APP_ROOT } from './content'

export const OUT_DIR = path.join(APP_ROOT, 'out')

/** Домен, с которым собрана статика. В CI сборка идёт с тем же значением. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://likanutrition.ru').replace(/\/$/, '')

export function assertOutExists(): void {
  if (!fs.existsSync(path.join(OUT_DIR, 'index.html'))) {
    throw new Error('Нет out/index.html — сначала `npm run build` (с NEXT_PUBLIC_SITE_URL)')
  }
}

export function routeToFile(route: string): string {
  const clean = route.split(/[?#]/)[0]
  return path.join(OUT_DIR, clean, clean.endsWith('/') ? 'index.html' : '')
}

const cache = new Map<string, HTMLElement>()

export function page(route: string): HTMLElement {
  const cached = cache.get(route)
  if (cached) return cached
  const html = fs.readFileSync(routeToFile(route), 'utf8')
  const root = parse(html, { comment: false })
  cache.set(route, root)
  return root
}

export function pageFile(file: string): HTMLElement {
  return parse(fs.readFileSync(path.join(OUT_DIR, file), 'utf8'))
}

export function meta(root: HTMLElement, key: string): string | undefined {
  const el =
    root.querySelector(`meta[name="${key}"]`) ?? root.querySelector(`meta[property="${key}"]`)
  return el?.getAttribute('content')
}

export function metaAll(root: HTMLElement, key: string): string[] {
  return root
    .querySelectorAll(`meta[name="${key}"], meta[property="${key}"]`)
    .map((m) => m.getAttribute('content') ?? '')
}

export type JsonLd = Record<string, unknown> & { '@type'?: string | string[] }

export function jsonLd(root: HTMLElement): JsonLd[] {
  return root
    .querySelectorAll('script[type="application/ld+json"]')
    .flatMap((s): JsonLd[] => {
      const data = JSON.parse(s.textContent) as JsonLd & { '@graph'?: JsonLd[] }
      return data['@graph'] ? data['@graph'].map((g): JsonLd => ({ '@context': data['@context'], ...g })) : [data]
    })
}

/** Видимый текст страницы без скриптов, стилей и RSC-пейлоада. */
export function visibleText(root: HTMLElement): string {
  const clone = parse(root.toString())
  clone.querySelectorAll('script, style, noscript, template').forEach((n) => n.remove())
  return (clone.querySelector('body') ?? clone).textContent.replace(/\s+/g, ' ').trim()
}

/** Все внутренние адреса, на которые ссылается страница (ссылки и ассеты). */
export function internalRefs(root: HTMLElement): { attr: string; url: string }[] {
  const refs: { attr: string; url: string }[] = []
  const add = (attr: string, url: string | undefined) => {
    if (!url) return
    if (url.startsWith('/') && !url.startsWith('//')) refs.push({ attr, url })
    else if (url.startsWith(SITE_URL)) refs.push({ attr, url: url.slice(SITE_URL.length) || '/' })
  }
  root.querySelectorAll('a[href]').forEach((a) => add('a[href]', a.getAttribute('href')))
  root.querySelectorAll('link[href]').forEach((l) => add('link[href]', l.getAttribute('href')))
  root.querySelectorAll('img[src], script[src], source[src]').forEach((e) => add('src', e.getAttribute('src')))
  root.querySelectorAll('img[srcset], source[srcset], link[imagesrcset]').forEach((e) => {
    const set = e.getAttribute('srcset') ?? e.getAttribute('imagesrcset') ?? ''
    set.split(',').forEach((part) => add('srcset', part.trim().split(/\s+/)[0]))
  })
  return refs
}

export function outFileExists(urlPath: string): boolean {
  const clean = decodeURIComponent(urlPath.split(/[?#]/)[0])
  const full = path.join(OUT_DIR, clean)
  if (!full.startsWith(OUT_DIR)) return false
  if (clean.endsWith('/')) return fs.existsSync(path.join(full, 'index.html'))
  return fs.existsSync(full) && fs.statSync(full).isFile()
}

export function listFiles(dir: string, ext: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) return listFiles(full, ext)
    return full.endsWith(ext) ? [path.relative(OUT_DIR, full)] : []
  })
}
