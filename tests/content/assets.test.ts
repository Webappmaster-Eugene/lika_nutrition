import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { PUBLIC_DIR } from '../helpers/content'

// images.unoptimized: true — Next картинки не пережимает, посетитель качает файл как есть.
const MAX_BYTES = 500 * 1024
const MAX_SIDE = 2560

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? walk(full) : [full]
  })
}

/** Размеры JPEG/PNG из заголовка файла — без зависимостей. */
export function imageSize(file: string): { width: number; height: number } | null {
  const buf = fs.readFileSync(file)
  if (buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i < buf.length) {
      if (buf[i] !== 0xff) return null
      const marker = buf[i + 1]
      const len = buf.readUInt16BE(i + 2)
      // SOF0..SOF15, кроме DHT(C4), JPG(C8), DAC(CC)
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }
      }
      i += 2 + len
    }
  }
  return null
}

const images = walk(path.join(PUBLIC_DIR, 'images'))
  .filter((f) => /\.(jpe?g|png)$/i.test(f))
  .map((f) => path.relative(PUBLIC_DIR, f))
  .sort()

// Известные тяжёлые файлы (пока пусто). Пережатый файл — тест начнёт падать на it.fails, строку удалить.
const KNOWN_HEAVY: Record<string, string> = {}

// Файл с расширением .jpg, внутри — текст data:image/svg+xml (заглушка). В коде не используется,
// но DOKPLOY_SETUP.md называет его OG-картинкой.
const KNOWN_BROKEN: Record<string, string> = {
  'images/about/nutritionist.jpg': 'не JPEG: текстовая data-URI заглушка 594 байта',
}

describe('картинки в public/images', () => {
  it('картинки найдены', () => {
    expect(images.length).toBeGreaterThan(10)
  })

  describe.each(images)('%s', (img) => {
    const readable = KNOWN_BROKEN[img] ? it.fails : it
    readable('файл — настоящая картинка с читаемым заголовком', () => {
      expect(imageSize(path.join(PUBLIC_DIR, img))).not.toBeNull()
    })

    const t = KNOWN_HEAVY[img] ? it.fails : it
    t(`не тяжелее ${MAX_BYTES / 1024} КБ и не больше ${MAX_SIDE}px по стороне`, () => {
      const full = path.join(PUBLIC_DIR, img)
      const size = imageSize(full)
      expect(fs.statSync(full).size).toBeLessThanOrEqual(MAX_BYTES)
      expect(Math.max(size?.width ?? 0, size?.height ?? 0)).toBeLessThanOrEqual(MAX_SIDE)
    })
  })

  it('самопроверка: размер logo.png читается верно', () => {
    expect(imageSize(path.join(PUBLIC_DIR, 'images/logo.png'))).toEqual({ width: 647, height: 391 })
  })
})
