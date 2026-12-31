import { defineEventHandler, setHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { articles, caseStudies } from '#content/meta'
import { site } from '#shared/data/site'
import type { ArticleMeta, CaseStudyMeta } from '#shared/types/content'
import { sitemapXml } from '#shared/utils/sitemap'
import { isWritingEnabled } from '#shared/utils/writing'

export default defineEventHandler((event) => {
  const { siteUrl } = useRuntimeConfig(event).public
  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  return sitemapXml(siteUrl, [
    { path: '/', images: [site.photo] },
    { path: '/open-source' },
    { path: '/resume' },
    { path: '/contact' },
    ...(caseStudies as CaseStudyMeta[]).map((study) => ({
      path: `/work/${study.slug}`,
      lastmod: study.updated ?? study.published,
      images: study.image ? [study.image.src] : []
    })),
    ...(isWritingEnabled(articles.length)
      ? [
          { path: '/writing' },
          ...(articles as ArticleMeta[]).map((article) => ({
            path: `/writing/${article.slug}`,
            lastmod: article.updated ?? article.date
          }))
        ]
      : [])
  ])
})
