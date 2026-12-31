<script setup lang="ts">
import { articles } from '#content/meta'
import { site } from '#shared/data/site'
import { formatDate } from '#shared/utils/registry'
import { writingCard } from '#shared/utils/social'
import { isWritingEnabled } from '#shared/utils/writing'

if (!isWritingEnabled(articles.length)) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
}

usePageSeo({
  title: 'Laravel and integration engineering articles',
  crumb: 'Writing',
  description: site.writingDescription,
  path: '/writing',
  kind: 'collection',
  card: writingCard()
})
</script>

<template>
  <main id="content">
    <div class="wrap">
      <div class="study-head">
        <p class="crumb mono"><NuxtLink to="/">~</NuxtLink> / writing</p>
        <h1>Writing</h1>
        <p class="lede">Notes on Laravel, integrations, and shipping software safely.</p>
      </div>
      <ul class="article-list page-end">
        <li v-for="article in articles" :key="article.slug">
          <span class="mono muted">{{ formatDate(article.date) }}</span>
          <h2>
            <NuxtLink :to="`/writing/${article.slug}`">{{ article.title }}</NuxtLink>
          </h2>
          <p class="muted">{{ article.description }}</p>
        </li>
      </ul>
    </div>
  </main>
</template>
