'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'

interface SmoothScrollLinkProps {
  href: string
  children: ReactNode
  className?: string
  onClick?: () => void
  /** Для ссылок-иконок без текста */
  ariaLabel?: string
}

export default function SmoothScrollLink({
  href,
  children,
  className = '',
  onClick,
  ariaLabel,
}: SmoothScrollLinkProps) {
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Якорь главной («/#services») плавно прокручиваем только на самой главной;
    // на внутренних страницах ссылка работает как обычная и ведёт на главную к секции
    const hashIndex = href.indexOf('#')
    const path = hashIndex === -1 ? href : href.slice(0, hashIndex) || window.location.pathname
    const hash = hashIndex === -1 ? '' : href.slice(hashIndex + 1)
    const samePage = path === window.location.pathname
    if (!samePage) {
      onClick?.()
      return
    }

    e.preventDefault()

    // Закрываем мобильное меню сразу (если передан onClick)
    if (onClick) {
      onClick()
    }

    const scrollToTarget = () => {
      const element = hash ? document.getElementById(hash) : null
      if (hash && !element) return
      const headerOffset = 110
      const offsetPosition = element ? element.getBoundingClientRect().top + window.pageYOffset - headerOffset : 0

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth',
      })
    }

    if (onClick) {
      // Ждём завершения exit-анимации AnimatePresence (300ms + буфер),
      // чтобы framer-motion не сбросил scrollTo(0,0) во время анимации
      setTimeout(scrollToTarget, 350)
    } else {
      scrollToTarget()
    }
  }

  return (
    <motion.a
      href={href}
      onClick={handleClick}
      className={className}
      aria-label={ariaLabel}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      {children}
    </motion.a>
  )
}
