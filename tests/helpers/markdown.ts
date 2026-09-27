import { remark } from 'remark'

// Минимальная форма узла mdast — пакет типов mdast не в зависимостях проекта.
interface MdNode {
  type: string
  depth?: number
  url?: string
  value?: string
  children?: MdNode[]
  position?: { start: { line: number } }
}

export interface Heading {
  depth: number
  text: string
  line: number
}

export interface MdLink {
  kind: 'link' | 'image'
  url: string
  line: number
}

function textOf(node: MdNode): string {
  if (typeof node.value === 'string') return node.value
  return (node.children ?? []).map(textOf).join('')
}

function walk(node: MdNode, visit: (n: MdNode) => void): void {
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

export function parseMarkdown(markdown: string): { headings: Heading[]; links: MdLink[] } {
  const tree = remark().parse(markdown) as unknown as MdNode
  const headings: Heading[] = []
  const links: MdLink[] = []
  walk(tree, (n) => {
    const line = n.position?.start.line ?? 0
    if (n.type === 'heading' && n.depth) {
      headings.push({ depth: n.depth, text: textOf(n).trim(), line })
    }
    if ((n.type === 'link' || n.type === 'image') && n.url !== undefined) {
      links.push({ kind: n.type, url: n.url, line })
    }
    // Сырой HTML в markdown: <a href> и <img src> тоже считаем ссылками.
    if (n.type === 'html' && n.value) {
      for (const m of n.value.matchAll(/<a\s[^>]*href="([^"]*)"/gi)) links.push({ kind: 'link', url: m[1], line })
      for (const m of n.value.matchAll(/<img\s[^>]*src="([^"]*)"/gi)) links.push({ kind: 'image', url: m[1], line })
    }
  })
  return { headings, links }
}

/** Пропуски уровней заголовков: h2 → h4 без h3. Первый заголовок статьи — h2 (h1 — заголовок страницы). */
export function headingLevelSkips(headings: Heading[]): Heading[] {
  const skips: Heading[] = []
  let prev = 1
  for (const h of headings) {
    if (h.depth > prev + 1) skips.push(h)
    prev = h.depth
  }
  return skips
}

export type LinkProblem = { url: string; line: number; reason: string }

/**
 * Проверка ссылок статьи: внутренние — на существующий маршрут со слэшем,
 * картинки — на файл в public/, внешние — только https.
 */
export function checkLinks(
  links: MdLink[],
  opts: { routes: string[]; fileExists: (p: string) => boolean },
): LinkProblem[] {
  const problems: LinkProblem[] = []
  for (const { kind, url, line } of links) {
    if (!url.trim()) {
      problems.push({ url, line, reason: 'пустой адрес' })
      continue
    }
    if (url.startsWith('#') || url.startsWith('mailto:') || url.startsWith('tel:')) continue
    if (/^https?:\/\//.test(url)) {
      if (url.startsWith('http://')) problems.push({ url, line, reason: 'внешняя ссылка без https' })
      if (/likanutrition\.ru/.test(url)) {
        problems.push({ url, line, reason: 'ссылка на свой домен абсолютной — используйте относительную' })
      }
      continue
    }
    if (!url.startsWith('/')) {
      problems.push({ url, line, reason: 'относительный путь без / в начале ломается на вложенных URL' })
      continue
    }
    const pathname = url.split(/[?#]/)[0]
    if (kind === 'image' || /\.[a-z0-9]{2,5}$/i.test(pathname)) {
      if (!opts.fileExists(pathname)) problems.push({ url, line, reason: 'файл не найден в public/' })
      continue
    }
    if (!pathname.endsWith('/')) {
      problems.push({ url, line, reason: 'нет слэша на конце (trailingSlash: true → лишний редирект)' })
      continue
    }
    if (!opts.routes.includes(pathname)) problems.push({ url, line, reason: 'маршрут не существует' })
  }
  return problems
}
