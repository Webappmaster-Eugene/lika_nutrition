type Goal = 'consultation_sent' | 'contact_sent' | 'telegram_click'
type Tracker = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number }

declare global {
  interface Window {
    ym?: Tracker
    dataLayer?: IArguments[]
    gtag?: Tracker
    [key: `ga-disable-${string}`]: boolean | undefined
  }
}

const counter = 115242545
const measurementId = 'G-QVHLCLP84H'
const disableKey = `ga-disable-${measurementId}` as const
const adsOff = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }
let active = false
let previous = ''

function appendTag(src: string) {
  if (document.querySelector(`script[src="${src}"]`)) return
  const script = document.createElement('script')
  script.async = true
  script.src = src
  script.referrerPolicy = 'origin'
  document.head.appendChild(script)
}

function track(fn: () => void) {
  try {
    fn()
  } catch {
    // Блокировщик статистики не должен превращать успешную заявку в ошибку.
    console.warn('Статистика недоступна')
  }
}

function initYandex() {
  const queue: Tracker = (...args) => { queue.a?.push(args) }
  queue.a = []
  queue.l = Date.now()
  window.ym ??= queue
  window.ym(counter, 'init', { defer: true, webvisor: false, clickmap: false, trackLinks: false, sendTitle: false })
  appendTag('https://mc.yandex.ru/metrika/tag.js')
}

function initGoogle(url: string, referrer: string) {
  window[disableKey] = false
  window.dataLayer ??= []
  const initial = !window.gtag
  window.gtag ??= function () {
    window.dataLayer?.push(arguments)
  }
  window.gtag('consent', initial ? 'default' : 'update', { ...adsOff, analytics_storage: 'granted' })
  if (initial) window.gtag('js', new Date())
  window.gtag('config', measurementId, {
    send_page_view: initial, allow_google_signals: false, allow_ad_personalization_signals: false,
    page_location: url, page_referrer: referrer,
  })
  appendTag('https://www.googletagmanager.com/gtag/js?id=' + measurementId)
}

export function recordView(path: string) {
  if (active && previous === path) return
  const url = location.origin + path
  const referrer = previous
    ? location.origin + previous
    : document.referrer ? new URL(document.referrer).origin : ''

  // При первой загрузке тег сам отправляет просмотр. На SPA-переходах и после
  // повторного согласия скрипт уже загружен, поэтому отправляем событие вручную.
  const firstView = !active && !window.gtag
  if (!active) {
    track(initYandex)
    track(() => initGoogle(url, referrer))
    active = true
  }

  track(() => window.ym?.(counter, 'hit', url, { referer: referrer }))
  if (!firstView) {
    track(() => window.gtag?.('event', 'page_view', {
      send_to: measurementId, page_location: url, page_referrer: referrer,
    }))
  }
  previous = path
}

export function stopTracking() {
  if (!active) return
  active = false
  previous = ''
  window[disableKey] = true
  track(() => window.gtag?.('consent', 'update', { ...adsOff, analytics_storage: 'denied' }))
  track(() => window.ym?.(counter, 'destruct'))
}

export function recordGoal(goal: Goal) {
  if (!active) return
  track(() => window.ym?.(counter, 'reachGoal', goal))
  track(() => window.gtag?.('event', goal === 'telegram_click' ? 'telegram_click' : 'generate_lead', {
    send_to: measurementId, source_action: goal, page_location: location.origin + previous,
  }))
}
