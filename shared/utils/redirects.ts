/**
 * Old addresses that Google still shows, sent to the section that now covers the same subject.
 * Pages with no equivalent, such as /testimonials and /pricing, stay 404 so they leave the index.
 */
export const legacyRedirects: Record<string, string> = {
  '/work': '/#work',
  '/services': '/#ways',
  '/tech': '/#capabilities',
  '/about': '/#about'
}

export const redirectRules = () =>
  Object.fromEntries(
    Object.entries(legacyRedirects).map(([from, to]) => [
      from,
      { redirect: { to, statusCode: 301 as const } }
    ])
  )
