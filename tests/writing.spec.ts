import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../modules/content/load'
import { site } from '../shared/data/site'
import { rssXml } from '../shared/utils/rss'
import { blocksHtml } from '../shared/utils/social'

const root = resolve(import.meta.dirname, '..')
const { articles, caseStudies } = loadContent(resolve(root, 'content'))
const htmlOf = (article: (typeof articles)[number]) => blocksHtml(article.body)

describe('articles', () => {
  it('have titles and descriptions that fit in search results', () => {
    for (const article of articles) {
      expect(`${article.title} | ${site.name}`.length, article.slug).toBeLessThanOrEqual(70)
      expect(article.description.length, article.slug).toBeLessThanOrEqual(160)
      expect(article.description.length, article.slug).toBeGreaterThanOrEqual(100)
    }
  })

  it('link only to pages that exist', () => {
    const pages = new Set([
      '/contact',
      '/open-source',
      '/resume',
      ...caseStudies.map((study) => `/work/${study.slug}`),
      ...articles.map((article) => `/writing/${article.slug}`)
    ])
    for (const article of articles) {
      for (const [, path] of htmlOf(article).matchAll(/href="(\/[^"#]*)/g)) {
        expect(pages, `${article.slug} links to ${path}`).toContain(path)
      }
    }
  })

  it('let keyboard users scroll wide code', () => {
    const code = articles.map(htmlOf).join('')
    expect(code).toContain('<pre tabindex="0"')
    expect(code).not.toContain('<pre>')
  })

  it('have a share image each', () => {
    for (const article of articles) {
      expect(existsSync(resolve(root, `public/og/writing-${article.slug}.png`))).toBe(true)
    }
  })
})

describe('feed', () => {
  it('lists each article with a full address and an RSS date', () => {
    const xml = rssXml('https://example.com', [
      { slug: 'a', title: 'A & B', description: 'About <it>.', date: '2026-12-31' }
    ])
    expect(xml).toContain('<title>A &amp; B</title>')
    expect(xml).toContain('<description>About &lt;it&gt;.</description>')
    expect(xml).toContain('<link>https://example.com/writing/a</link>')
    expect(xml).toContain('<pubDate>Thu, 31 Dec 2026 00:00:00 GMT</pubDate>')
  })
})
