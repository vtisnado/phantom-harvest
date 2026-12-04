<script setup lang="ts">
import { computed } from 'vue';
import type { SourceId } from '../../data/types';
import { describeSource } from '../../lib/source-view';
import { store } from '../../lib/season-store';

const COLOR: Record<SourceId, string> = {
  weather: 'var(--src-weather)',
  market: 'var(--src-market)',
  news: 'var(--src-news)',
};

// Read from the store, so a changed source status redraws its row.
const rows = computed(() => store.sources.map((s) => ({ source: s, view: describeSource(s), color: COLOR[s.id] })));
</script>

<template>
  <div class="board">
    <details v-for="r in rows" :key="r.source.id" class="src">
      <summary>
        <span class="plug" aria-hidden="true">
          <span class="cable" :class="{ dashed: r.view.cableDashed }" :style="{ '--c': r.color }"></span>
          <svg class="plugicon" viewBox="0 0 24 24" width="18" height="18" fill="var(--card-hi)" :stroke="r.color" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">
            <path d="M5 8h10a4 4 0 010 8H5z" />
            <path d="M15 10h5M15 14h5" fill="none" />
          </svg>
        </span>
        <span class="name">{{ r.source.name }}</span>
        <span class="status" :class="r.view.statusTone">{{ r.view.statusLabel }}</span>
        <svg class="chev" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </summary>
      <div class="body">
        <template v-if="r.source.status === 'retrieved'">
          <p class="provides">{{ r.source.provides }}</p>
          <code class="endpoint">{{ r.source.endpoint }}</code>
        </template>
        <p v-else class="provides">{{ r.view.unavailableCopy }}</p>
      </div>
    </details>
  </div>
</template>

<style scoped>
.board {
  display: grid;
  gap: 0.7rem;
}
.src {
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
}

summary {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.85rem 1rem 0.85rem 0.6rem;
  font-weight: 600;
  list-style: none;
  cursor: pointer;
}
summary::-webkit-details-marker {
  display: none;
}

.plug {
  display: flex;
  flex: none;
  align-items: center;
}
.cable {
  width: 26px;
  height: 3px;
  border-radius: 2px;
  background: var(--c);
  box-shadow: 0 0 8px var(--c);
}
.cable.dashed {
  background: repeating-linear-gradient(90deg, var(--c) 0 5px, transparent 5px 9px);
  box-shadow: none;
  opacity: 0.6;
}
.plugicon {
  margin-left: -2px;
}

/* The name wraps on narrow screens; the status always stays on one line. */
.name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.status {
  flex: none;
  white-space: nowrap;
  margin-left: 0.4rem;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 700;
}
.status.teal { color: var(--teal); }
.status.red { color: var(--red); }

.chev {
  flex: none;
  margin-left: auto;
  color: var(--ink-faint);
  transition: transform 0.18s ease, color 0.18s ease;
}
.src[open] .chev {
  color: var(--lab);
  transform: rotate(90deg);
}

.body {
  padding: 0 1rem 1rem 2.4rem;
  font-size: 0.88rem;
  color: var(--ink-soft);
}
.provides {
  margin: 0;
}
.endpoint {
  display: block;
  margin-top: 0.5rem;
  padding: 0.5rem 0.6rem;
  border-radius: 8px;
  background: var(--bg-soft);
  font-family: var(--font-mono);
  font-size: 0.74rem;
  font-weight: 500;
  color: var(--ink-faint);
  word-break: break-all;
}

@media (prefers-reduced-motion: reduce) {
  .chev {
    transition: none;
  }
}
</style>
