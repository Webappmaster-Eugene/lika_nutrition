#!/usr/bin/env node
// Lighthouse по ключевым страницам статической сборки за nginx (scripts/test/nginx.sh up).
// Не блокирующая проверка: в CI идёт с continue-on-error. Пороги — ниже.
//
//   node scripts/test/lighthouse.mjs                 # mobile, код выхода 1 при провале порогов
//   node scripts/test/lighthouse.mjs --desktop
//   node scripts/test/lighthouse.mjs --no-fail       # только отчёт
//
// Lighthouse запускается через npx закреплённой версии, чтобы не тянуть его
// (и ~100 транзитивных пакетов) в devDependencies ради необязательной проверки.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const LIGHTHOUSE = 'lighthouse@13.5.0'
const BASE = (process.env.LIKA_BASE_URL || 'http://localhost:8090').replace(/\/$/, '')
const OUT = path.resolve('lighthouse-report')
const desktop = process.argv.includes('--desktop')
const noFail = process.argv.includes('--no-fail')

const PAGES = ['/', '/about/', '/services/', '/blog/', '/blog/defitsit-zheleza-simptomy/']

// Пороги (0–1). Performance на мобильном профиле мягче: эмуляция медленного 4G.
const THRESHOLDS = {
  performance: desktop ? 0.9 : 0.7,
  accessibility: 0.9,
  'best-practices': 0.9,
  seo: 0.9,
}

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ]
  return candidates.find((p) => fs.existsSync(p))
}

fs.mkdirSync(OUT, { recursive: true })
const chrome = chromePath()
if (!chrome) {
  console.error('Chrome не найден: задайте CHROME_PATH')
  process.exit(noFail ? 0 : 1)
}

const rows = []
let failed = false
for (const route of PAGES) {
  const slug = route === '/' ? 'home' : route.replace(/^\/|\/$/g, '').replace(/\//g, '_')
  const file = path.join(OUT, `${slug}${desktop ? '-desktop' : ''}`)
  const args = [
    '--yes',
    LIGHTHOUSE,
    `${BASE}${route}`,
    '--quiet',
    '--output=json',
    '--output=html',
    `--output-path=${file}`,
    '--only-categories=performance,accessibility,best-practices,seo',
    '--chrome-flags=--headless=new --no-sandbox',
    ...(desktop ? ['--preset=desktop'] : []),
  ]
  try {
    execFileSync('npx', args, { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CHROME_PATH: chrome } })
  } catch (e) {
    console.error(`Lighthouse упал на ${route}: ${e.message}`)
    failed = true
    continue
  }
  const report = JSON.parse(fs.readFileSync(`${file}.report.json`, 'utf8'))
  const row = { route }
  for (const [cat, min] of Object.entries(THRESHOLDS)) {
    const score = report.categories[cat]?.score ?? 0
    row[cat] = Math.round(score * 100)
    if (score < min) failed = true
  }
  row.LCP = report.audits['largest-contentful-paint']?.displayValue
  row.CLS = report.audits['cumulative-layout-shift']?.displayValue
  row.weight = report.audits['total-byte-weight']?.displayValue
  // SEO-аудиты с провалом — самое полезное для владельца
  row.seoFails = Object.values(report.audits)
    .filter((a) => report.categories.seo.auditRefs.some((r) => r.id === a.id) && a.score === 0)
    .map((a) => a.id)
    .join(',')
  rows.push(row)
}

console.log(`\nLighthouse (${desktop ? 'desktop' : 'mobile'}), пороги: ${JSON.stringify(THRESHOLDS)}`)
console.table(rows)
fs.writeFileSync(path.join(OUT, `summary${desktop ? '-desktop' : ''}.json`), JSON.stringify({ thresholds: THRESHOLDS, rows }, null, 2))
console.log(`HTML-отчёты: ${OUT}`)
if (failed && !noFail) {
  console.error('Есть страницы ниже порогов')
  process.exit(1)
}
