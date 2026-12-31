<script setup lang="ts">
import { articles } from '#content/meta'
import { site } from '#shared/data/site'
import { siteSchema, toJsonLd } from '#shared/utils/social'
import { isWritingEnabled } from '#shared/utils/writing'

const { public: config } = useRuntimeConfig()

useHead({
  meta: [
    {
      name: 'robots',
      content: config.indexable ? 'max-image-preview:large, max-snippet:-1' : 'noindex, nofollow'
    }
  ],
  link: isWritingEnabled(articles.length)
    ? [{ rel: 'alternate', type: 'application/rss+xml', title: site.name, href: '/rss.xml' }]
    : [],
  script: [{ type: 'application/ld+json', innerHTML: toJsonLd(siteSchema(config.siteUrl)) }]
})
</script>

<template>
  <a class="skip" href="#content">Skip to content</a>
  <SiteHeader />
  <NuxtPage />
  <SiteFooter />
  <CommandPalette />
</template>
