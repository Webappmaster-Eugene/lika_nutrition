#!/usr/bin/env node
// Проверка внешних ссылок из готовой сборки out/ (href, src и URL в JSON-LD).
// Не блокирующая: сторонние сайты бывают недоступны или режут ботов.
// Код выхода 1 — только с --strict. Формы и API (api.telegram.org) не вызываются.
import fs from 'node:fs'
import path from 'node:path'

const OUT = path.resolve('out')
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://likanutrition.ru').replace(/\/$/, '')
const strict = process.argv.includes('--strict')
const TIMEOUT = 15_000
// Адреса, которые нельзя «пинговать»: API и шаблоны.
const SKIP = [/api\.telegram\.org/, /\{/, /schema\.org/, /sitemaps\.org/, /w3\.org/]

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? walk(full) : full.endsWith('.html') ? [full] : []
  })
}

if (!fs.existsSync(OUT)) {
  console.error('нет out/ — сначала npm run build')
  process.exit(strict ? 1 : 0)
}

const found = new Map() // url → Set(страниц)
for (const file of walk(OUT)) {
  const html = fs.readFileSync(file, 'utf8')
  const page = '/' + path.relative(OUT, file).replace(/index\.html$/, '')
  const urls = [
    ...[...html.matchAll(/(?:href|src)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]),
    ...[...html.matchAll(/"(https?:\/\/[^"\\]+)"/g)].map((m) => m[1]),
  ]
  for (const raw of urls) {
    const url = raw.replace(/&amp;/g, '&')
    if (url.startsWith(SITE) || SKIP.some((re) => re.test(url))) continue
    if (!found.has(url)) found.set(url, new Set())
    found.get(url).add(page)
  }
}

async function check(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT)
  try {
    // Многие сайты не отвечают на HEAD — сразу GET, тело не читаем.
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (link-check; likanutrition.ru)' },
    })
    await res.body?.cancel()
    return { status: res.status, final: res.url }
  } catch (e) {
    return { status: 0, error: e.name === 'AbortError' ? 'timeout' : e.message }
  } finally {
    clearTimeout(timer)
  }
}

const results = []
for (const [url, pages] of found) {
  let r = await check(url)
  // Сетевой сбой (не HTTP-ответ) — повторяем один раз.
  if (!r.status) {
    await new Promise((res) => setTimeout(res, 2_000))
    r = await check(url)
  }
  results.push({ url, status: r.status || r.error, final: r.final && r.final !== url ? r.final : '', pages: [...pages].join(' ') })
}

console.table(results)
const bad = results.filter((r) => typeof r.status !== 'number' || r.status >= 400)
console.log(`Внешних ссылок: ${results.length}, проблемных: ${bad.length}`)
if (bad.length && strict) process.exit(1)
