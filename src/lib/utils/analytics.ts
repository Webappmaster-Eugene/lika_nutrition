type Goal = 'consultation_sent' | 'contact_sent' | 'telegram_click'
type Tracker = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number }

declare global {
  interface Window { ym?: Tracker }
}

const counter = 115242545
let active = false
let previous = ''

function send(method: string, ...args: unknown[]) {
  try {
    window.ym?.(counter, method, ...args)
  } catch {
    // Блокировщик статистики не должен превращать успешную заявку в ошибку.
    console.warn('Метрика недоступна')
  }
}

export function recordView(path: string) {
  if (!active) {
    const queue: Tracker = (...args) => { queue.a?.push(args) }
    queue.a = []
    queue.l = Date.now()
    window.ym ??= queue
    const script = document.createElement('script')
    script.async = true
    script.src = 'https://mc.yandex.ru/metrika/tag.js'
    document.head.appendChild(script)
    send('init', { defer: true, webvisor: false, clickmap: false, trackLinks: false, sendTitle: false })
    active = true
  }
  // Передаём только путь без строки запроса, якоря и содержимого форм.
  if (previous === path) return
  const referrer = previous || (document.referrer ? new URL(document.referrer).origin : '')
  send('hit', location.origin + path, { referer: referrer })
  previous = path
}

export function stopTracking() {
  if (active) send('destruct')
  active = false
  previous = ''
}

export function recordGoal(goal: Goal) {
  if (active) send('reachGoal', goal)
}
