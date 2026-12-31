import type { FlowName } from '../data/flows'

export type DiagramName = FlowName | 'quote-speed'

/** Rendered Markdown, or a diagram placed by a `<!-- diagram:name -->` marker. */
export type ContentBlock = { html: string; diagram?: never } | { diagram: DiagramName }

export interface SoftwareDetails {
  type: 'SoftwareApplication' | 'WebApplication'
  category: string
  os: string
}

export interface CaseStudyMeta {
  slug: string
  title: string
  /** The page title in search results: the product name plus what it is. */
  seoTitle: string
  order: number
  size: 'large' | 'compact'
  role: string
  tagline: string
  published: string
  updated?: string
  summary: string
  description: string
  lede: string
  visual?: 'tally' | 'speed'
  facts?: { value?: string; label: string }[]
  details: { label: string; value: string }[]
  image?: { src: string; alt: string; width: number; height: number }
  link?: { label: string; href: string }
  /** For public products only. Describes the product to search engines. */
  software?: SoftwareDetails
  stats: { value: string; label: string }[]
  statsNote: string
}

export interface CaseStudy extends CaseStudyMeta {
  body: ContentBlock[]
}

export interface ArticleMeta {
  slug: string
  title: string
  description: string
  date: string
  updated?: string
  tags?: string[]
  draft: boolean
}

export interface Article extends ArticleMeta {
  body: ContentBlock[]
}

export interface SiteContent {
  caseStudies: CaseStudy[]
  articles: Article[]
  resume: string
}
