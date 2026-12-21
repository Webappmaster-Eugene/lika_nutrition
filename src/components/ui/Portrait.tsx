type Props = {
  photo: 1 | 2 | 3
  alt: string
  priority?: boolean
}

export function Portrait({ photo, alt, priority = false }: Props) {
  const base = '/images/fast/lika-' + photo
  return (
    <picture>
      <source
        type="image/webp"
        srcSet={base + '-480.webp 480w, ' + base + '-896.webp 896w'}
        sizes="(max-width: 480px) 94vw, 448px"
      />
      <img
        src={'/images/photos/photo-' + photo + '.jpg'}
        width={1200}
        height={1600}
        alt={alt}
        className="absolute inset-0 w-full h-full object-cover"
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        {...(priority ? { fetchpriority: 'high' } : {})}
      />
    </picture>
  )
}
