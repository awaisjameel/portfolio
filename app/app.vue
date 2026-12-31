<script setup lang="ts">
import { siteSchema, toJsonLd } from '#shared/utils/social'

const { public: config } = useRuntimeConfig()

useHead({
  meta: [
    {
      name: 'robots',
      content: config.indexable ? 'max-image-preview:large, max-snippet:-1' : 'noindex, nofollow'
    }
  ],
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
