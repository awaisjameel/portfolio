<script setup lang="ts">
import { articles as generated } from '#content/body'
import { site } from '#shared/data/site'
import type { Article } from '#shared/types/content'
import { formatDate } from '#shared/utils/registry'
import { articleCard, blocksHtml, readingMinutes } from '#shared/utils/social'
import { isWritingEnabled } from '#shared/utils/writing'

// The generated module is plain JSON, so its inferred type loses the block union.
const articles = generated as unknown as Article[]

const route = useRoute()
const index = articles.findIndex((candidate) => candidate.slug === route.params.slug)
const article = articles[index]

if (!article || !isWritingEnabled(articles.length)) {
  throw createError({ statusCode: 404, statusMessage: 'Article not found', fatal: true })
}

const readingTime = `${readingMinutes(blocksHtml(article.body))} min read`

usePageSeo({
  title: article.title,
  description: article.description,
  path: `/writing/${article.slug}`,
  kind: 'article',
  card: articleCard(article),
  published: article.date,
  updated: article.updated,
  tags: article.tags,
  detail: { label: 'Reading time', value: readingTime }
})

const next = articles[(index + 1) % articles.length]
</script>

<template>
  <main v-if="article" id="content">
    <div class="wrap">
      <div class="study-head">
        <p class="crumb mono"><NuxtLink to="/writing">~/writing</NuxtLink> / {{ article.slug }}</p>
        <h1>{{ article.title }}</h1>
        <p class="mono muted">
          By <NuxtLink to="/#about">{{ site.name }}</NuxtLink> ·
          <time :datetime="article.date">{{ formatDate(article.date) }}</time> · {{ readingTime }}
        </p>
      </div>
      <ProseBlocks class="article-prose" :blocks="article.body" />
      <ShareRow :title="article.title" :path="`/writing/${article.slug}`" />
      <div class="study-block next">
        <NuxtLink class="btn primary" to="/#contact">Discuss a project or role</NuxtLink>
        <NuxtLink v-if="next" class="more" :to="`/writing/${next.slug}`">
          Next: {{ next.title }}
        </NuxtLink>
      </div>
    </div>
  </main>
</template>
