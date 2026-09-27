import { describe, expect, it } from 'vitest'
import {
  validateEmail,
  validateForm,
  validateMessage,
  validateName,
  validatePhone,
} from '@/lib/utils/formValidation'

describe('validateEmail', () => {
  it.each(['a@b.ru', 'lika_k96@mail.ru', 'first.last+tag@sub.example.com'])('принимает %s', (v) => {
    expect(validateEmail(v)).toBe(true)
  })
  it.each(['', 'plain', 'a@b', '@mail.ru', 'a b@mail.ru', 'a@mail .ru'])('отклоняет «%s»', (v) => {
    expect(validateEmail(v)).toBe(false)
  })
})

describe('validatePhone', () => {
  it.each(['+7 999 604-94-65', '+7 (999) 604-94-65', '89996049465', '+79996049465', '8 999 604 94 65'])(
    'принимает %s',
    (v) => {
      expect(validatePhone(v)).toBe(true)
    },
  )

  it.each(['', '123', '+7 999', '1234567890123'])('отклоняет «%s» по длине', (v) => {
    expect(validatePhone(v)).toBe(false)
  })

  it.each(['abcdefghij', 'телефон-нет', '+7abcdefghi'])('отклоняет нецифровой ввод «%s»', (v) => {
    expect(validatePhone(v)).toBe(false)
  })
})

describe('validateName', () => {
  it('2–100 символов после trim', () => {
    expect(validateName('Ли')).toBe(true)
    expect(validateName('  Анна  ')).toBe(true)
    expect(validateName('Я')).toBe(false)
    expect(validateName('   ')).toBe(false)
    expect(validateName('а'.repeat(100))).toBe(true)
    expect(validateName('а'.repeat(101))).toBe(false)
  })
})

describe('validateMessage', () => {
  it('необязательное пустое сообщение допустимо', () => {
    expect(validateMessage('')).toBe(true)
    expect(validateMessage('   ')).toBe(true)
  })
  it('обязательное пустое — нет', () => {
    expect(validateMessage('', true)).toBe(false)
  })
  it('границы 10 и 2000 символов', () => {
    expect(validateMessage('123456789')).toBe(false)
    expect(validateMessage('1234567890')).toBe(true)
    expect(validateMessage('x'.repeat(2000))).toBe(true)
    expect(validateMessage('x'.repeat(2001))).toBe(false)
  })
})

describe('validateForm', () => {
  const valid = { name: 'Анна', phone: '+7 999 604-94-65', email: 'anna@mail.ru' }

  it('валидные данные без сообщения проходят', () => {
    expect(validateForm(valid)).toEqual({ isValid: true, errors: {} })
  })

  it('возвращает понятные русские тексты по каждому полю', () => {
    const { isValid, errors } = validateForm({ name: 'A', phone: '1', email: 'x', message: 'коротко' })
    expect(isValid).toBe(false)
    expect(errors).toEqual({
      name: 'Имя должно содержать от 2 до 100 символов',
      phone: 'Введите корректный номер телефона',
      email: 'Введите корректный email',
      message: 'Сообщение должно содержать от 10 до 2000 символов',
    })
  })

  it('пустое сообщение не считается ошибкой', () => {
    expect(validateForm({ ...valid, message: '' }).isValid).toBe(true)
  })
})
