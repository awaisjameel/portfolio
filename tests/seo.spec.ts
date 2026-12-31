import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../modules/content/load'
import { site } from '../shared/data/site'
import { legacyRedirects, redirectRules } from '../shared/utils/redirects'
import { sitemapXml } from '../shared/utils/sitemap'
import { pageSchema, siteSchema } from '../shared/utils/social'

const content = loadContent(resolve(import.meta.dirname, '../content'))
const siteUrl = 'https://example.com'

describe('sitemap', () => {
  const xml = sitemapXml(siteUrl, [
    { path: '/' },
    { path: '/work/a', lastmod: '2026-10-30', images: ['/images/a.webp'] }
  ])

  it('lists each page, with a date only when one is known', () => {
    expect(xml).toContain('<loc>https://example.com/</loc>')
    expect(xml.match(/<lastmod>/g)).toHaveLength(1)
    expect(xml).toContain('<lastmod>2026-10-30</lastmod>')
  })

  it('lists page images by full address', () => {
    expect(xml).toContain('<image:loc>https://example.com/images/a.webp</image:loc>')
  })

  it('escapes characters XML reserves', () => {
    expect(sitemapXml(siteUrl, [{ path: '/?a=1&b=2' }])).toContain('/?a=1&amp;b=2')
  })
})

describe('legacy redirects', () => {
  it('moves permanently and never points at another redirect', () => {
    for (const [from, rule] of Object.entries(redirectRules())) {
      expect(rule.redirect.statusCode).toBe(301)
      expect(rule.redirect.to).not.toBe(from)
      expect(Object.keys(legacyRedirects)).not.toContain(rule.redirect.to)
    }
  })
})

describe('site identity', () => {
  const [person, website] = siteSchema(siteUrl)['@graph'] as Record<string, unknown>[]

  it('names the site and its brand, for the site name in search results', () => {
    expect(website).toMatchObject({
      '@type': 'WebSite',
      name: site.name,
      alternateName: [site.brand, 'afoxtech.com'],
      url: `${siteUrl}/`,
      publisher: { '@id': `${siteUrl}/#person` }
    })
  })

  it('ties the person to their public profiles', () => {
    expect(person).toMatchObject({
      '@type': 'Person',
      '@id': `${siteUrl}/#person`,
      sameAs: site.links.map((link) => link.href)
    })
  })
})

describe('case study search titles', () => {
  it('says what each product is, not only its name', () => {
    const titles = content.caseStudies.map((study) => study.seoTitle)
    expect(new Set(titles).size).toBe(titles.length)
    for (const study of content.caseStudies) {
      expect(study.seoTitle.length).toBeGreaterThan(study.title.length + 10)
    }
  })

  it('describes a public product as software', () => {
    const lumen = content.caseStudies.find((study) => study.slug === 'lumen')!
    const [main, crumbs] = pageSchema({
      kind: 'case-study',
      siteUrl,
      url: `${siteUrl}/work/lumen`,
      title: lumen.seoTitle,
      crumb: lumen.title,
      description: lumen.description,
      image: `${siteUrl}/og/work-lumen.png`,
      software: { name: lumen.title, url: lumen.link!.href, ...lumen.software! }
    })['@graph'] as Record<string, any>[]
    expect(main!.about).toMatchObject({
      '@type': 'SoftwareApplication',
      name: 'Lumen',
      author: { '@id': `${siteUrl}/#person` }
    })
    expect(crumbs!.itemListElement.at(-1).name).toBe('Lumen')
  })
})
