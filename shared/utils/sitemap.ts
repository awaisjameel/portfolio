export interface SitemapEntry {
  path: string
  /** A real content date. Leave it out when unknown, because Google ignores dates it can't trust. */
  lastmod?: string
  images?: string[]
}

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function sitemapXml(siteUrl: string, entries: SitemapEntry[]): string {
  const urls = entries.map(({ path, lastmod, images = [] }) =>
    [
      '  <url>',
      `    <loc>${escapeXml(siteUrl + path)}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
      ...images.map(
        (src) => `    <image:image><image:loc>${escapeXml(siteUrl + src)}</image:loc></image:image>`
      ),
      '  </url>'
    ].join('\n')
  )
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join('\n')}
</urlset>
`
}
