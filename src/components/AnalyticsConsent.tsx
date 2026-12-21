'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { recordGoal, recordView, stopTracking } from '@/lib/utils/analytics'

const storageKey = 'lika-analytics-v2'
type Choice = 'yes' | 'no' | 'ask'

export default function AnalyticsConsent() {
  const path = usePathname()
  const [choice, setChoice] = useState<Choice>()

  useEffect(() => {
    function readChoice() {
      try {
        const saved = localStorage.getItem(storageKey)
        setChoice(saved === 'yes' || saved === 'no' ? saved : 'ask')
      } catch {
        setChoice('ask')
      }
    }
    readChoice()
    window.addEventListener('storage', readChoice)
    return () => window.removeEventListener('storage', readChoice)
  }, [])

  useEffect(() => {
    if (choice !== 'yes') {
      stopTracking()
      return
    }
    recordView(path)
    function onClick(event: MouseEvent) {
      const link = event.target instanceof Element && event.target.closest('a')
      if (link && link.hostname === 't.me') recordGoal('telegram_click')
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [choice, path])

  function choose(value: Choice) {
    setChoice(value)
    try {
      localStorage.setItem(storageKey, value)
    } catch {
      // При запрещённом хранилище выбор действует на текущей странице.
    }
  }

  if (!choice) return null
  if (choice !== 'ask') {
    return (
      <div className="bg-white py-3 text-center text-sm text-sage-900">
        <button type="button" className="underline" onClick={() => choose('ask')}>
          Настроить аналитику
        </button>
      </div>
    )
  }
  return (
    <aside aria-label="Аналитика сайта" className="fixed bottom-3 inset-x-3 z-[51] mx-auto max-w-2xl rounded-xl bg-white shadow-lg border border-sage-200 p-4 text-sage-900 text-sm sm:flex items-center gap-4">
      <p>Разрешить Яндекс Метрике и Google Analytics использовать cookie для подсчёта посещений и заявок? Поля форм не передаются.{' '}
        <Link className="underline" href="/privacy/">Подробнее</Link>
      </p>
      <div className="flex gap-2 mt-3 sm:mt-0">
        <button type="button" className="rounded-lg px-3 py-2 border border-sage-600" onClick={() => choose('no')}>Отклонить</button>
        <button type="button" className="rounded-lg px-3 py-2 bg-sage-800 text-white" onClick={() => choose('yes')}>Разрешить</button>
      </div>
    </aside>
  )
}
