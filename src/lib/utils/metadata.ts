import type { Metadata } from 'next'
import { siteConfig } from '@/lib/constants/seo'

/** Картинка соцсетей по умолчанию; размеры — реальные размеры файла */
export const DEFAULT_OG_IMAGE = {
  url: '/images/photos/photo-1.jpg',
  width: 1200,
  height: 1600,
  alt: 'Превентивный нутрициолог Лика Надточеева',
}

interface PageMetadataInput {
  /** Заголовок страницы; бренд добавит template из layout */
  title: string
  /** Заголовок без template (главная) */
  absoluteTitle?: boolean
  description: string
  /** Путь со слэшем на конце, как в sitemap.ts */
  path: string
  /** Заголовок и описание для соцсетей, если отличаются от title/description */
  socialTitle?: string
  socialDescription?: string
  image?: { url: string; width?: number; height?: number; alt?: string }
  keywords?: string[]
  article?: { publishedTime: string }
}

/**
 * Next сливает openGraph и twitter страницы с layout поверхностно: свой openGraph без images
 * стирает картинку layout. Поэтому каждая страница собирает полный набор здесь.
 */
export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const url = new URL(input.path, siteConfig.url).href
  const image = input.image ?? DEFAULT_OG_IMAGE
  const socialTitle = input.socialTitle ?? (input.absoluteTitle ? input.title : `${input.title} | ${siteConfig.name}`)
  const socialDescription = input.socialDescription ?? input.description

  return {
    title: input.absoluteTitle ? { absolute: input.title } : input.title,
    description: input.description,
    ...(input.keywords && { keywords: input.keywords }),
    alternates: { canonical: url },
    openGraph: {
      type: input.article ? 'article' : 'website',
      locale: 'ru_RU',
      siteName: siteConfig.name,
      url,
      title: socialTitle,
      description: socialDescription,
      images: [image],
      ...(input.article && { publishedTime: input.article.publishedTime }),
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description: socialDescription,
      images: [image.url],
    },
  }
}
