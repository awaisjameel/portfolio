<script setup lang="ts">
import { caseStudies as generated } from '#content/body'
import { flows } from '#shared/data/flows'
import type { CaseStudy } from '#shared/types/content'
import { caseStudyCard } from '#shared/utils/social'

// The generated module is plain JSON, so its inferred type loses the block union.
const caseStudies = generated as unknown as CaseStudy[]

const route = useRoute()
const index = caseStudies.findIndex((candidate) => candidate.slug === route.params.slug)
const study = caseStudies[index]

if (!study) {
  throw createError({ statusCode: 404, statusMessage: 'Case study not found', fatal: true })
}

usePageSeo({
  title: study.seoTitle,
  crumb: study.title,
  description: study.description,
  path: `/work/${study.slug}`,
  kind: 'case-study',
  card: caseStudyCard(study),
  published: study.published,
  updated: study.updated,
  detail: { label: 'Role', value: study.role },
  software: study.software &&
    study.link && { ...study.software, name: study.title, url: study.link.href }
})

const next = caseStudies[(index + 1) % caseStudies.length]
</script>

<template>
  <main v-if="study" id="content">
    <div class="wrap">
      <div class="study-head">
        <p class="crumb mono"><NuxtLink to="/#work">~/work</NuxtLink> / {{ study.slug }}</p>
        <h1>{{ study.title }}</h1>
        <p class="lede">{{ study.lede }}</p>
        <dl class="meta">
          <div>
            <dt class="mono">role</dt>
            <dd>{{ study.role }}</dd>
          </div>
          <div v-for="detail in study.details" :key="detail.label">
            <dt class="mono">{{ detail.label }}</dt>
            <dd>{{ detail.value }}</dd>
          </div>
        </dl>
        <p v-if="study.link">
          <a class="more" :href="study.link.href">{{ study.link.label }}</a>
        </p>
      </div>

      <figure v-if="study.image" class="study-image">
        <img
          :src="study.image.src"
          :alt="study.image.alt"
          :width="study.image.width"
          :height="study.image.height"
          fetchpriority="high"
        />
      </figure>

      <div class="prose study-prose">
        <template v-for="(block, i) in study.body" :key="i">
          <div v-if="block.diagram" class="study-diagram">
            <SpeedBars v-if="block.diagram === 'quote-speed'" />
            <template v-else>
              <FlowDiagram :spec="flows[block.diagram]" />
              <p class="note">Simplified. Provider, carrier, and server details are left out.</p>
            </template>
          </div>
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div v-else v-html="block.html"></div>
        </template>
      </div>

      <div class="study-block study-results">
        <SectionLabel>Results</SectionLabel>
        <ProofStrip :items="study.stats" />
        <p class="note">{{ study.statsNote }}</p>
      </div>

      <ShareRow :title="`${study.title} case study`" :path="`/work/${study.slug}`" />

      <div class="study-block next">
        <NuxtLink class="btn primary" to="/#contact">Discuss a project or role</NuxtLink>
        <NuxtLink v-if="next" class="more" :to="`/work/${next.slug}`">
          Next: {{ next.title }}
        </NuxtLink>
      </div>
    </div>
  </main>
</template>
