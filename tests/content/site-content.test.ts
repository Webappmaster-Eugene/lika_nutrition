import fs from 'node:fs'
import path from 'node:path'
import * as lucide from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { aboutContent } from '@/lib/content/about'
import { benefits } from '@/lib/content/benefits'
import { processSteps } from '@/lib/content/process'
import { services } from '@/lib/content/services'
import { serviceTableColumns, serviceTableRows } from '@/lib/content/servicesTable'
import { testimonials } from '@/lib/content/testimonials'
import { siteConfig, META_DESCRIPTION_SHORT } from '@/lib/constants/seo'
import { socialLinks } from '@/lib/constants/social'
import {
  APP_ROOT,
  collectStrings,
  duplicates,
  findPlaceholders,
  isValidIsoDate,
  publicFileExists,
  todayIso,
} from '../helpers/content'

const CONTENT = { aboutContent, benefits, processSteps, services, serviceTableColumns, serviceTableRows, testimonials }

/** Ключи иконок из `const iconMap = { A, B }` в исходнике компонента. */
function iconMapKeys(relFile: string): string[] {
  const src = fs.readFileSync(path.join(APP_ROOT, relFile), 'utf8')
  const block = src.match(/const iconMap[^=]*=\s*\{([\s\S]*?)\}/)
  if (!block) throw new Error(`iconMap не найден в ${relFile}`)
  return block[1].split(',').map((s) => s.trim()).filter(Boolean)
}

/** «3 500 ₽» → 3500 */
function priceToNumber(price: string): number {
  return Number(price.replace(/[^\d]/g, ''))
}

/** Название пакета в «ёлочках»: одинаково в карточке и в таблице. */
function quotedName(label: string): string {
  const m = label.match(/«([^»]+)»/)
  return m ? m[1] : label
}

describe('весь контент: общие инварианты', () => {
  const strings = collectStrings(CONTENT)

  it('строк контента достаточно, чтобы проверка что-то значила', () => {
    expect(strings.length).toBeGreaterThan(100)
  })

  it('нет пустых строк', () => {
    const empty = strings.filter((s) => s.value.trim() === '').map((s) => s.path)
    expect(empty).toEqual([])
  })

  it('нет плейсхолдеров (TODO, lorem, XXX, {{…}} и т.п.)', () => {
    const found = strings
      .map((s) => ({ path: s.path, hits: findPlaceholders(s.value) }))
      .filter((s) => s.hits.length > 0)
    expect(found).toEqual([])
  })

  it('нет двойных пробелов и пробелов перед знаками препинания', () => {
    const bad = strings
      .filter((s) => !s.value.includes('\n'))
      .filter((s) => /\S {2,}\S| [,.!?:;]/.test(s.value))
      .map((s) => `${s.path}: «${s.value}»`)
    expect(bad).toEqual([])
  })
})

describe('услуги и цены (services.ts)', () => {
  it('шесть услуг', () => {
    expect(services).toHaveLength(6)
  })

  it('id — уникальные положительные целые', () => {
    for (const s of services) expect(Number.isInteger(s.id) && s.id > 0).toBe(true)
    expect(duplicates(services.map((s) => s.id))).toEqual([])
  })

  it('названия уникальны', () => {
    expect(duplicates(services.map((s) => s.title))).toEqual([])
  })

  it('обязательные тексты заполнены содержательно', () => {
    for (const s of services) {
      expect(s.title.length, s.title).toBeGreaterThan(5)
      expect(s.description.length, s.title).toBeGreaterThan(30)
      expect(s.targetAudience.length, s.title).toBeGreaterThan(30)
      expect(s.highlight.length, s.title).toBeGreaterThan(30)
    }
  })

  it('цена в формате «3 500 ₽» (неразрывность не важна, разряды через пробел)', () => {
    for (const s of services) expect(s.price, s.title).toMatch(/^\d{1,3}(?: \d{3})* ₽$/)
  })

  it('цены положительные и услуги упорядочены по возрастанию цены', () => {
    const prices = services.map((s) => priceToNumber(s.price))
    for (const p of prices) expect(p).toBeGreaterThan(0)
    expect(prices).toEqual([...prices].sort((a, b) => a - b))
  })

  it('slug и image (если заданы) корректны', () => {
    for (const s of services) {
      if (s.slug !== undefined) expect(s.slug).toMatch(/^[a-z0-9-]+$/)
      if (s.image !== undefined) expect(publicFileExists(s.image), s.image).toBe(true)
    }
  })

  it('«Цены от …» в meta description страницы услуг совпадает с минимальной ценой', () => {
    const src = fs.readFileSync(path.join(APP_ROOT, 'src/app/services/page.tsx'), 'utf8')
    const m = src.match(/Цены от ([\d\s]+₽)/)
    expect(m, 'в description нет «Цены от»').not.toBeNull()
    const min = Math.min(...services.map((s) => priceToNumber(s.price)))
    expect(priceToNumber(m ? m[1] : '')).toBe(min)
  })
})

describe('таблица сравнения пакетов (servicesTable.ts)', () => {
  it('колонки соответствуют услугам: тот же порядок, название и цена', () => {
    expect(serviceTableColumns).toHaveLength(services.length)
    serviceTableColumns.forEach((col, i) => {
      expect(quotedName(col.label), `колонка ${col.key}`).toBe(quotedName(services[i].title))
      expect(col.price, `цена колонки ${col.key}`).toBe(services[i].price)
    })
  })

  it('ключи колонок уникальны, строки-фичи уникальны', () => {
    expect(duplicates(serviceTableColumns.map((c) => c.key))).toEqual([])
    expect(duplicates(serviceTableRows.map((r) => r.feature))).toEqual([])
  })

  it('каждая строка задаёт boolean для каждой колонки и не содержит лишних ключей', () => {
    const keys = serviceTableColumns.map((c) => c.key as string).sort()
    for (const row of serviceTableRows) {
      const { feature, ...cells } = row
      expect(Object.keys(cells).sort(), feature).toEqual(keys)
      for (const v of Object.values(cells)) expect(typeof v).toBe('boolean')
    }
  })

  it('каждая колонка что-то включает, каждая строка кому-то доступна', () => {
    for (const col of serviceTableColumns) {
      expect(serviceTableRows.some((r) => r[col.key]), col.key).toBe(true)
    }
    for (const row of serviceTableRows) {
      expect(serviceTableColumns.some((c) => row[c.key]), row.feature).toBe(true)
    }
  })

  it('пакет дороже включает всё, что есть в более дешёвом (текущая модель тарифов)', () => {
    // Если владелец намеренно введёт «параллельные» тарифы — этот инвариант нужно снять.
    for (const row of serviceTableRows) {
      const flags = serviceTableColumns.map((c) => row[c.key])
      const firstTrue = flags.indexOf(true)
      expect(flags.slice(firstTrue).every(Boolean), row.feature).toBe(true)
    }
  })
})

describe('отзывы (testimonials.ts)', () => {
  it('есть хотя бы три отзыва, id уникальны', () => {
    expect(testimonials.length).toBeGreaterThanOrEqual(3)
    expect(duplicates(testimonials.map((t) => t.id))).toEqual([])
  })

  it('скриншот каждого отзыва существует и не повторяется', () => {
    for (const t of testimonials) {
      expect(t.screenshot.startsWith('/images/testimonials/'), t.screenshot).toBe(true)
      expect(publicFileExists(t.screenshot), t.screenshot).toBe(true)
    }
    expect(duplicates(testimonials.map((t) => t.screenshot))).toEqual([])
  })

  it('дата валидна и не в будущем, рейтинг (если есть) 1–5', () => {
    for (const t of testimonials) {
      if (t.date !== undefined) {
        expect(isValidIsoDate(t.date), t.date).toBe(true)
        expect(t.date <= todayIso(), t.date).toBe(true)
      }
      if (t.rating !== undefined) expect(t.rating >= 1 && t.rating <= 5).toBe(true)
    }
  })
})

describe('процесс работы и «кому помогу»', () => {
  it('шаги процесса: заголовки уникальны, описания содержательны', () => {
    expect(processSteps.length).toBeGreaterThanOrEqual(3)
    expect(duplicates(processSteps.map((s) => s.title))).toEqual([])
    for (const s of processSteps) expect(s.description.length, s.title).toBeGreaterThan(40)
  })

  it('каждая иконка benefits объявлена в iconMap компонента (иначе карточка без иконки)', () => {
    const keys = iconMapKeys('src/components/sections/Benefits.tsx')
    for (const b of benefits) expect(keys, b.title).toContain(b.icon)
    expect(duplicates(benefits.map((b) => b.title))).toEqual([])
  })
})

describe('страница «Обо мне» (about.ts)', () => {
  it('id этапов истории уникальны', () => {
    expect(duplicates(aboutContent.story.timeline.map((t) => t.id))).toEqual([])
  })

  it('каждая иконка этапа есть в iconMap страницы и в lucide-react (иначе молча AlertCircle)', () => {
    const keys = iconMapKeys('src/app/about/page.tsx')
    for (const item of aboutContent.story.timeline) {
      expect(keys, item.id).toContain(item.icon)
      expect(item.icon in lucide, item.icon).toBe(true)
    }
  })

  it('highlight — либо null, либо непустая короткая плашка', () => {
    for (const item of aboutContent.story.timeline) {
      if (item.highlight !== null) {
        expect(item.highlight.trim().length).toBeGreaterThan(3)
        expect(item.highlight.length).toBeLessThanOrEqual(60)
      }
    }
  })

  it('список анализов: категории непустые, пунктов без дублей', () => {
    const flat = aboutContent.recommendedTests.tests.flatMap((t) =>
      typeof t === 'string' ? [t] : t.items,
    )
    expect(flat.length).toBeGreaterThan(5)
    expect(duplicates(flat.map((s) => s.toLowerCase()))).toEqual([])
    for (const t of aboutContent.recommendedTests.tests) {
      if (typeof t !== 'string') expect(t.items.length, t.category).toBeGreaterThan(0)
    }
  })
})

describe('константы SEO и контактов', () => {
  it('META_DESCRIPTION_SHORT в пределах 120–160 символов', () => {
    expect(META_DESCRIPTION_SHORT.length).toBeGreaterThanOrEqual(120)
    expect(META_DESCRIPTION_SHORT.length).toBeLessThanOrEqual(160)
  })

  it('контакты в siteConfig и socialLinks совпадают (дублирующиеся константы)', () => {
    expect(siteConfig.social.telegram).toBe(socialLinks.telegram)
    expect(siteConfig.social.whatsapp).toBe(socialLinks.whatsapp)
    expect(siteConfig.person.email).toBe(socialLinks.email)
    expect(siteConfig.person.telephone).toBe(socialLinks.phone)
  })

  it('форматы контактов корректны', () => {
    expect(socialLinks.telegram).toMatch(/^https:\/\/t\.me\/[A-Za-z0-9_]{5,}$/)
    expect(socialLinks.whatsapp).toMatch(/^https:\/\/wa\.me\/\d{11}$/)
    expect(socialLinks.email).toMatch(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/)
    expect(socialLinks.phone).toMatch(/^\+7 \d{3} \d{3}-\d{2}-\d{2}$/)
    // WhatsApp и телефон — один номер
    expect(socialLinks.whatsapp.replace(/\D/g, '')).toBe(socialLinks.phone.replace(/\D/g, ''))
  })

  it('картинки из siteConfig существуют', () => {
    const img = new URL(siteConfig.person.image)
    expect(publicFileExists(img.pathname)).toBe(true)
  })
})
