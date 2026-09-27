import { services } from '@/lib/content/services'
import { serviceTableRows } from '@/lib/content/servicesTable'
import { testimonials } from '@/lib/content/testimonials'
import { expect, gotoReady, test } from '../helpers/pw'

test.describe('интерактивные блоки главной', () => {
  test('FAQ: вопрос раскрывается и сворачивается, открыт только один', async ({ page }) => {
    await gotoReady(page, '/')
    const faq = page.locator('#faq')
    const buttons = faq.getByRole('button')
    await buttons.nth(0).scrollIntoViewIfNeeded()
    await buttons.nth(0).click()
    await expect(faq.getByText('Вы описываете запрос')).toBeVisible()
    await buttons.nth(1).click()
    await expect(faq.getByText('Да, я работаю онлайн по всей России.')).toBeVisible()
    await expect(faq.getByText('Вы описываете запрос')).toBeHidden()
    await buttons.nth(1).click()
    await expect(faq.getByText('Да, я работаю онлайн по всей России.')).toBeHidden()
  })

  test('кнопки FAQ сообщают состояние (aria-expanded)', async ({ page }) => {
    await gotoReady(page, '/')
    await expect(page.locator('#faq button').first()).toHaveAttribute('aria-expanded', 'false', { timeout: 1_000 })
  })

  test('отзывы: стрелки и точки листают карусель', async ({ page }) => {
    await gotoReady(page, '/')
    const section = page.locator('#testimonials')
    await section.scrollIntoViewIfNeeded()
    const img = section.locator('img').first()
    await expect(img).toHaveAttribute('src', /review-1\.jpg/)
    await section.getByRole('button', { name: 'Следующий отзыв' }).click()
    await expect(section.locator('img').last()).toHaveAttribute('src', /review-2\.jpg/)
    await section.getByRole('button', { name: `Отзыв ${testimonials.length}` }).click()
    await expect(section.locator('img').last()).toHaveAttribute('src', new RegExp(`review-${testimonials.length}\\.jpg`))
    await section.getByRole('button', { name: 'Следующий отзыв' }).click()
    await expect(section.locator('img').last()).toHaveAttribute('src', /review-1\.jpg/)
  })

  test('таблица пакетов открывается в модалке и содержит все строки', async ({ page }) => {
    await gotoReady(page, '/')
    const open = page.getByRole('button', { name: /Ознакомиться с полным/ })
    await open.scrollIntoViewIfNeeded()
    await open.click()
    for (const row of serviceTableRows) await expect(page.getByText(row.feature, { exact: true }).last()).toBeVisible()
    await page.getByRole('button', { name: 'Закрыть' }).click()
    await expect(page.getByText(serviceTableRows[0].feature, { exact: true })).toHaveCount(0)
  })

  test('галерея дипломов: листание и закрытие кликом по фону', async ({ page }) => {
    await gotoReady(page, '/')
    const open = page.getByRole('button', { name: 'Моё образование' })
    await open.scrollIntoViewIfNeeded()
    await open.click()
    await expect(page.getByRole('img', { name: 'Сертификат 1' })).toBeVisible()
    await page.getByRole('button', { name: 'Следующий', exact: true }).click()
    await expect(page.getByRole('img', { name: 'Сертификат 2' })).toBeVisible()
    await page.mouse.click(5, 5)
    await expect(page.getByRole('button', { name: 'Закрыть' })).toBeHidden()
  })

  test('галерея процесса открывается и закрывается по Escape', async ({ page }) => {
    await gotoReady(page, '/')
    const open = page.getByRole('button', { name: 'Подсмотреть процесс работы' })
    await open.scrollIntoViewIfNeeded()
    await open.click()
    await expect(page.getByRole('img', { name: 'Процесс работы 1' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('img', { name: 'Процесс работы 1' })).toBeHidden()
  })

  test('при открытой модалке страница под ней не прокручивается', async ({ page }) => {
    await gotoReady(page, '/')
    const open = page.getByRole('button', { name: 'Моё образование' })
    await open.scrollIntoViewIfNeeded()
    await open.click()
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden')
    await page.keyboard.press('Escape')
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden')
  })

  test('карточки услуг на главной показывают все 6 цен', async ({ page }) => {
    await gotoReady(page, '/')
    const section = page.locator('#services')
    for (const s of services) await expect(section.getByText(s.price, { exact: true }).first()).toBeAttached()
  })
})
