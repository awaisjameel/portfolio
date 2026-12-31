import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import matter from 'gray-matter'
import { Marked, type Tokens } from 'marked'
import { flows } from '../../shared/data/flows.ts'
import type { CaseStudy, ContentBlock, DiagramName, SiteContent } from '../../shared/types/content'

const DIAGRAM_MARKER = /<!-- diagram:([a-z-]+) -->/
const DIAGRAMS: string[] = [...Object.keys(flows), 'quote-speed']

/** YAML turns dates into Date objects, which a generated JSON module can't keep. */
const isoDate = (value: unknown) => new Date(value as string).toISOString().slice(0, 10)

const kebab = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Section headings get the `#` label style, but keep real words for search and screen readers. */
const sectionMarkdown = new Marked({
  gfm: true,
  renderer: {
    // Code can be wider than a phone, and a focusable block scrolls from the keyboard.
    code({ text, lang }: Tokens.Code) {
      const label = lang ? ` data-lang="${escapeHtml(lang)}"` : ''
      return `<pre tabindex="0"${label}><code>${escapeHtml(text)}</code></pre>\n`
    },
    heading(this: { parser: { parseInline(tokens: Tokens.Heading['tokens']): string } }, token) {
      const html = this.parser.parseInline(token.tokens)
      if (token.depth !== 2) return `<h${token.depth}>${html}</h${token.depth}>\n`
      return `<h2 id="${kebab(token.text)}" class="label"><span aria-hidden="true">#</span> ${html}</h2>\n`
    }
  }
})

const plainMarkdown = new Marked({ gfm: true })

function markdownFiles(directory: string): string[] {
  if (!existsSync(directory)) return []
  return readdirSync(directory)
    .filter((file) => file.endsWith('.md') && !file.startsWith('_'))
    .sort()
    .map((file) => join(directory, file))
}

function requireFields(file: string, data: Record<string, unknown>, fields: string[]): void {
  const missing = fields.filter((field) => data[field] === undefined || data[field] === '')
  if (missing.length > 0) {
    throw new Error(`${file} is missing front matter: ${missing.join(', ')}`)
  }
}

/** Splitting on a capture group alternates Markdown and diagram names: html, name, html, ... */
function contentBlocks(file: string, html: string): ContentBlock[] {
  return html.split(DIAGRAM_MARKER).flatMap((part, i): ContentBlock[] => {
    if (i % 2 === 0) return part.trim() ? [{ html: part }] : []
    if (!DIAGRAMS.includes(part)) throw new Error(`${file} uses an unknown diagram: ${part}`)
    return [{ diagram: part as DiagramName }]
  })
}

export function loadCaseStudy(file: string): CaseStudy {
  const { data, content } = matter(readFileSync(file, 'utf8'))
  requireFields(file, data, [
    'title',
    'seoTitle',
    'order',
    'size',
    'role',
    'tagline',
    'published',
    'summary',
    'description',
    'lede',
    'details',
    'stats',
    'statsNote'
  ])
  const html = sectionMarkdown.parse(content, { async: false })
  return {
    ...data,
    published: isoDate(data.published),
    ...(data.updated && { updated: isoDate(data.updated) }),
    slug: basename(file, '.md'),
    body: contentBlocks(file, html)
  } as CaseStudy
}

export function loadContent(contentDir: string): SiteContent {
  const caseStudies = markdownFiles(join(contentDir, 'work'))
    .map(loadCaseStudy)
    .sort((a, b) => a.order - b.order)

  const articles = markdownFiles(join(contentDir, 'writing'))
    .map((file) => {
      const { data, content } = matter(readFileSync(file, 'utf8'))
      requireFields(file, data, ['title', 'description', 'date'])
      return {
        slug: basename(file, '.md'),
        title: String(data.title),
        description: String(data.description),
        date: isoDate(data.date),
        ...(data.updated && { updated: isoDate(data.updated) }),
        ...(data.tags && { tags: (data.tags as unknown[]).map(String) }),
        draft: Boolean(data.draft),
        body: contentBlocks(file, sectionMarkdown.parse(content, { async: false }))
      }
    })
    .filter((article) => !article.draft)
    .sort((a, b) => b.date.localeCompare(a.date))

  const resume = plainMarkdown.parse(readFileSync(join(contentDir, 'resume.md'), 'utf8'), {
    async: false
  })

  return { caseStudies, articles, resume }
}
