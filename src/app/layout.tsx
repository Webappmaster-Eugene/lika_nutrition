import AnalyticsConsent from '@/components/AnalyticsConsent'
import type { Metadata } from 'next'
import { Inter, Playfair_Display } from 'next/font/google'
import './globals.css'
import Header from '@/components/layout/Header'
import { META_DESCRIPTION_SHORT, siteConfig } from '@/lib/constants/seo'
import { getStructuredDataGraph } from '@/lib/utils/seo'
import { DEFAULT_OG_IMAGE } from '@/lib/utils/metadata'

const inter = Inter({
  subsets: ['cyrillic', 'latin'],
  variable: '--font-inter',
  display: 'swap',
})

const playfair = Playfair_Display({
  subsets: ['cyrillic', 'latin'],
  variable: '--font-playfair',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: 'Превентивный нутрициолог Лика Надточеева | Восстановление энергии и ЖКТ',
    template: '%s | Нутрициолог Лика Надточеева'
  },
  description: META_DESCRIPTION_SHORT,
  keywords: [
    'превентивный нутрициолог',
    'нутрициолог онлайн',
    'консультация нутрициолога',
    'восстановление энергии',
    'нормализация ЖКТ',
    'здоровый вес без диет',
    'индивидуальная программа питания',
    'персональное питание',
    'хроническая усталость',
    'низкий ферритин',
    'железодефицитная анемия',
    'дефициты витаминов',
    'изжога вздутие',
    'проблемы с пищеварением',
    'нутрициолог для женщин',
    'здоровое питание',
    'правильное питание',
    'нутрициология',
    'консультация диетолога онлайн',
    'программа питания',
    'восстановление здоровья',
    'повышение энергии',
    'нормализация веса',
  ],
  authors: [{ name: 'Нутрициолог Лика Надточеева' }],
  creator: 'Нутрициолог Лика Надточеева',
  publisher: 'Нутрициолог Лика Надточеева',
  // url и canonical задаёт каждая страница (buildPageMetadata): иначе 404 наследует canonical главной
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    siteName: 'Нутрициолог Лика Надточеева',
    title: 'Превентивный нутрициолог Лика Надточеева | Восстановление энергии и ЖКТ',
    description: META_DESCRIPTION_SHORT,
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Превентивный нутрициолог Лика Надточеева | Восстановление энергии и ЖКТ',
    description: META_DESCRIPTION_SHORT,
    images: [DEFAULT_OG_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION && { google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION }),
    ...(process.env.NEXT_PUBLIC_YANDEX_VERIFICATION && { yandex: process.env.NEXT_PUBLIC_YANDEX_VERIFICATION }),
  },
  category: 'Health & Wellness',
  classification: 'Nutritionist Services',
  referrer: 'origin-when-cross-origin',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const structuredDataGraph = getStructuredDataGraph()

  return (
    <html lang="ru">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredDataGraph) }}
        />
        <meta name="referrer" content="origin-when-cross-origin" />
      </head>
      <body className={`${inter.variable} ${playfair.variable} font-sans w-full max-w-full overflow-x-hidden`}>
        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-0 focus:left-0 focus:z-50 focus:p-4 focus:bg-sage-700 focus:text-white">
          Перейти к основному содержимому
        </a>
        <Header />
        <main id="main-content" className="min-h-screen w-full max-w-full overflow-x-hidden" role="main">{children}</main>
        <AnalyticsConsent />
      </body>
    </html>
  )
}
