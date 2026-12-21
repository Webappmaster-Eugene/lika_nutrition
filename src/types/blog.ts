export interface BlogPost {
  slug: string
  title: string
  excerpt: string
  date: string
  updated?: string
  image?: string
  tags: string[]
  content: string
}
