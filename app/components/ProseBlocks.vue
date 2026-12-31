<script setup lang="ts">
import { flows } from '#shared/data/flows'
import type { ContentBlock } from '#shared/types/content'

defineProps<{ blocks: ContentBlock[] }>()
</script>

<template>
  <div class="prose">
    <template v-for="(block, i) in blocks" :key="i">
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
</template>
