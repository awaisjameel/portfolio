import { createError, defineEventHandler, setHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { articles } from '#content/meta'
import { rssXml } from '#shared/utils/rss'
import { isWritingEnabled } from '#shared/utils/writing'

export default defineEventHandler((event) => {
  if (!isWritingEnabled(articles.length)) throw createError({ statusCode: 404 })
  setHeader(event, 'Content-Type', 'application/rss+xml; charset=utf-8')
  return rssXml(useRuntimeConfig(event).public.siteUrl, articles)
})
