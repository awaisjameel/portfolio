import { site } from '../data/site.ts'

interface FeedArticle {
  slug: string
  title: string
  description: string
  date: string
}

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The feed at /rss.xml. Entries carry the summary, and link to the site for the full article. */
export function rssXml(siteUrl: string, articles: FeedArticle[]): string {
  const items = articles.map((article) => {
    const url = `${siteUrl}/writing/${article.slug}`
    return `    <item>
      <title>${escapeXml(article.title)}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <pubDate>${new Date(article.date).toUTCString()}</pubDate>
      <description>${escapeXml(article.description)}</description>
    </item>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(site.name)}</title>
    <link>${siteUrl}/writing</link>
    <atom:link href="${siteUrl}/rss.xml" rel="self" type="application/rss+xml" />
    <description>${escapeXml(site.writingDescription)}</description>
    <language>en</language>
${items.join('\n')}
  </channel>
</rss>
`
}
