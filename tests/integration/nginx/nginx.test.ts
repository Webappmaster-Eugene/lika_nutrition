import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { allRoutes } from '../../helpers/content'
import { OUT_DIR } from '../../helpers/out'

// Продовый образ (Dockerfile + nginx.conf), поднятый scripts/test/nginx.sh на 8090.
const BASE = (process.env.LIKA_BASE_URL || 'http://localhost:8090').replace(/\/$/, '')

async function get(p: string, init: RequestInit = {}) {
  return fetch(`${BASE}${p}`, { redirect: 'manual', ...init })
}

let homeHtml = ''

/** Адрес ассета берём из главной, которую отдаёт сервер: образ собран отдельно от локального out/. */
function firstAsset(re: RegExp): string {
  const m = homeHtml.match(re)
  if (!m) throw new Error(`ассет ${re} не найден на главной`)
  return m[0]
}

/** Сырой HTTP-запрос: fetch не даёт подменить Host, а он нужен, чтобы изобразить Traefik. */
function rawGet(p: string, headers: Record<string, string>): Promise<{ status: number; location?: string }> {
  const url = new URL(`${BASE}${p}`)
  return new Promise((resolve, reject) => {
    http
      .get({ hostname: url.hostname, port: url.port, path: url.pathname, headers }, (res) => {
        res.resume()
        resolve({ status: res.statusCode ?? 0, location: res.headers.location })
      })
      .on('error', reject)
  })
}

const SECURITY_HEADERS: Record<string, RegExp> = {
  'x-frame-options': /^DENY$/,
  'x-content-type-options': /^nosniff$/,
  'referrer-policy': /\S/,
  'permissions-policy': /geolocation=\(\)/,
}

beforeAll(async () => {
  try {
    homeHtml = await (await fetch(`${BASE}/`)).text()
  } catch {
    throw new Error(`nginx недоступен на ${BASE} — запусти scripts/test/nginx.sh up`)
  }
})

describe('маршруты', () => {
  it.each(allRoutes())('%s → 200 text/html с HTML страницы', async (route) => {
    const res = await get(route)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/text\/html/)
    // Образ собирается отдельно (свой buildId), поэтому сравниваем не байты, а <title>.
    const title = (html: string) => html.match(/<title>([^<]*)<\/title>/)?.[1]
    const expected = fs.readFileSync(path.join(OUT_DIR, route, 'index.html'), 'utf8')
    expect(title(await res.text())).toBe(title(expected))
  })

  it.each(['/robots.txt', '/sitemap.xml', '/favicon.ico', '/images/logo.png'])('%s → 200', async (p) => {
    expect((await get(p)).status).toBe(200)
  })

  it('robots.txt — text/plain, sitemap.xml — XML', async () => {
    expect((await get('/robots.txt')).headers.get('content-type')).toMatch(/text\/plain/)
    expect((await get('/sitemap.xml')).headers.get('content-type')).toMatch(/xml/)
  })

  it('адрес без слэша → 301 на тот же путь со слэшем', async () => {
    const res = await get('/about')
    expect(res.status).toBe(301)
    expect(new URL(res.headers.get('location') ?? '', BASE).pathname).toBe('/about/')
  })

  it('за HTTPS-прокси редирект на слэш не уводит на http://', async () => {
    const res = await rawGet('/about', { Host: 'likanutrition.ru', 'X-Forwarded-Proto': 'https' })
    expect(res.status).toBe(301)
    expect(res.location ?? '').not.toMatch(/^http:\/\//)
  })

  it('отсутствующий файл → 404 со страницей 404', async () => {
    const res = await get('/images/nope.jpg')
    expect(res.status).toBe(404)
    expect(await res.text()).toContain('Страница не найдена')
  })

  // Без фолбэка try_files на /index.html: мусорный URL не должен становиться дублем главной
  it.each(['/no-such-page/', '/blog/no-such-post/', '/services/old-price/', '/404/'])(
    'несуществующая страница %s → 404',
    async (p) => {
      const res = await get(p)
      expect(res.status).toBe(404)
    },
  )

  it.each(['/.env', '/.git/config', '/.well-known-hidden/.htpasswd'])('скрытый файл %s закрыт', async (p) => {
    expect([403, 404]).toContain((await get(p)).status)
  })
})

describe('заголовки безопасности', () => {
  it.each(['/', '/blog/', '/robots.txt', '/images/nope.jpg'])('%s: полный набор', async (p) => {
    const res = await get(p)
    for (const [name, re] of Object.entries(SECURITY_HEADERS)) {
      expect(res.headers.get(name), `${p}: ${name}`).toMatch(re)
    }
  })

  it('те же заголовки на статике (JS, CSS, картинки)', async () => {
    const assets = [
      firstAsset(/\/_next\/static\/chunks\/[^"]+\.js/),
      firstAsset(/\/_next\/static\/css\/[^"]+\.css/),
      '/images/logo.png',
    ]
    for (const a of assets) {
      const res = await get(a)
      expect(res.headers.get('x-content-type-options'), a).toBe('nosniff')
    }
  })

  // Наблюдение уровня hardening: версия nginx в заголовке Server (server_tokens off не задан).
  it('Server не раскрывает версию nginx', async () => {
    expect((await get('/')).headers.get('server') ?? '').not.toMatch(/\d/)
  })
})

describe('кэширование', () => {
  it('хешированные ассеты /_next/static — на год и immutable', async () => {
    for (const a of [firstAsset(/\/_next\/static\/chunks\/[^"]+\.js/), firstAsset(/\/_next\/static\/css\/[^"]+\.css/)]) {
      const cc = (await get(a)).headers.get('cache-control') ?? ''
      expect(cc, a).toMatch(/max-age=31536000/)
      expect(cc, a).toMatch(/immutable/)
    }
  })

  it('HTML не кэшируется надолго (иначе новые цены и статьи не доедут)', async () => {
    for (const p of ['/', '/blog/', '/sitemap.xml']) {
      const res = await get(p)
      const cc = res.headers.get('cache-control') ?? ''
      const maxAge = Number(cc.match(/max-age=(\d+)/)?.[1] ?? 0)
      expect(maxAge, p).toBeLessThanOrEqual(3600)
      expect(cc).not.toMatch(/immutable/)
    }
  })

  it('нехешированные файлы public/ не помечены immutable на год', async () => {
    for (const p of ['/images/photos/photo-1.jpg', '/images/logo.png', '/favicon.svg']) {
      expect((await get(p)).headers.get('cache-control') ?? '', p).not.toMatch(/immutable/)
    }
  })
})

describe('gzip', () => {
  const gz = { headers: { 'Accept-Encoding': 'gzip' } }

  it.each(['/', '/blog/defitsit-zheleza-simptomy/', '/sitemap.xml'])('%s сжимается', async (p) => {
    expect((await get(p, gz)).headers.get('content-encoding')).toBe('gzip')
  })

  it('JS и CSS сжимаются, Vary: Accept-Encoding выставлен', async () => {
    for (const a of [firstAsset(/\/_next\/static\/chunks\/[^"]+\.js/), firstAsset(/\/_next\/static\/css\/[^"]+\.css/)]) {
      const res = await get(a, gz)
      expect(res.headers.get('content-encoding'), a).toBe('gzip')
      expect(res.headers.get('vary') ?? '', a).toMatch(/Accept-Encoding/i)
    }
  })

  it('JPEG не пережимается gzip (бессмысленная нагрузка)', async () => {
    expect((await get('/images/photos/photo-1.jpg', gz)).headers.get('content-encoding')).toBeNull()
  })

  it('без Accept-Encoding ответ не сжат', async () => {
    const res = await get('/', { headers: { 'Accept-Encoding': 'identity' } })
    expect(res.headers.get('content-encoding')).toBeNull()
  })
})
