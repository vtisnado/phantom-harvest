<script setup lang="ts">
import type { Zone } from '../../data/report-types';

// Risk is always a word on a colored pill, never color alone.
// A null zone is a faint pill for "no data".
defineProps<{ zone: Zone | null; text: string }>();
</script>

<template>
  <span class="pill" :class="zone ? `z-${zone}` : 'z-none'">{{ text }}</span>
</template>

<style scoped>
.pill {
  display: inline-block;
  padding: 0.22rem 0.65rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.4;
}
.z-low { color: var(--teal); background: var(--teal-dim); }
.z-mod { color: var(--amber); background: var(--amber-dim); }
.z-high { color: var(--red); background: var(--red-dim); }
.z-none { color: var(--ink-soft); background: var(--bg-soft); border: 1px dashed var(--line); }
</style>
