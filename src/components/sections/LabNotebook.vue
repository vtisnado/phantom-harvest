<script setup lang="ts">
import { computed, useId } from 'vue';
import type { SourceId } from '../../data/types';
import { store } from '../../lib/season-store';

const gradientId = `clip-${useId()}`;

const SOURCE: Record<SourceId, { letter: string; word: string }> = {
  weather: { letter: 'W', word: 'Weather' },
  market: { letter: 'M', word: 'Market' },
  news: { letter: 'N', word: 'News' },
};

/** "domain: title" for an article link. */
function linkText(link: { title: string; url: string }): string {
  let host = link.url;
  try {
    host = new URL(link.url).hostname.replace(/^www\./, '');
  } catch {
    // the parser already checked the address
  }
  return `${host}: ${link.title}`;
}

// Everything is computed from the store, so a new year redraws the notebook.
const entries = computed(() =>
  store.season.observations.map((o, i) => ({
    ...o,
    label: `OBS ${String(i + 1).padStart(2, '0')}`,
    letter: SOURCE[o.source].letter,
    word: SOURCE[o.source].word,
  })),
);
</script>

<template>
  <div class="notebook">
    <svg class="clip" viewBox="0 0 130 40" width="130" height="40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f4f4f5" />
          <stop offset="0.45" stop-color="#a1a1aa" />
          <stop offset="1" stop-color="#3f3f46" />
        </linearGradient>
      </defs>
      <rect x="32" y="2" width="66" height="16" rx="8" fill="none" :stroke="`url(#${gradientId})`" stroke-width="4" />
      <rect x="8" y="12" width="114" height="24" rx="6" :fill="`url(#${gradientId})`" stroke="#18181b" />
      <circle cx="22" cy="24" r="3.2" fill="#27272a" />
      <circle cx="108" cy="24" r="3.2" fill="#27272a" />
    </svg>

    <details v-for="(o, i) in entries" :key="`${store.year}-${i}`" class="entry" :open="i === 0">
      <summary>
        <span class="obs" aria-hidden="true">{{ o.label }}</span>
        <span class="badge" :class="o.source" role="img" :aria-label="`${o.word} source`">{{ o.letter }}</span>
        <span class="headline">{{ o.headline }}</span>
        <svg class="chev" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </summary>
      <div class="body">
        <p class="detail">{{ o.detail }}</p>
        <p class="cite">{{ o.citation }}</p>
        <ul v-if="o.links && o.links.length" class="links">
          <li v-for="l in o.links" :key="l.url">
            <a :href="l.url" target="_blank" rel="noopener noreferrer">{{ linkText(l) }}</a>
          </li>
        </ul>
      </div>
    </details>
  </div>
</template>

<style scoped>
.notebook {
  position: relative;
  margin-top: 1.6rem;
  padding: 2.4rem 1.1rem 0.8rem 3.6rem;
  border: 1px solid var(--line);
  border-radius: 6px 6px 16px 16px;
  background: #14162b;
  box-shadow: var(--shadow);
}
/* The red margin line. No ruled lines. */
.notebook::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 2.7rem;
  width: 1px;
  background: rgba(251, 113, 133, 0.4);
}
.clip {
  position: absolute;
  top: -20px;
  left: 50%;
  width: 130px;
  height: 40px;
  transform: translateX(-50%);
  filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.6));
}

.entry + .entry {
  border-top: 1px solid rgba(109, 114, 160, 0.2);
}
.entry[open] {
  background: linear-gradient(90deg, rgba(132, 204, 22, 0.06), transparent 70%);
}

summary {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.85rem 0.4rem;
  font-weight: 600;
  list-style: none;
  cursor: pointer;
}
summary::-webkit-details-marker {
  display: none;
}

.obs {
  position: absolute;
  top: 50%;
  left: -3.2rem;
  width: 2.6rem;
  text-align: center;
  font-family: var(--font-mono);
  font-size: 0.56rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: rgba(251, 113, 133, 0.7);
  transform: translateY(-50%) rotate(-90deg);
}

.badge {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 1.45rem;
  height: 1.45rem;
  border-radius: 50%;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 800;
}
.badge.weather { color: var(--src-weather); background: var(--src-weather-dim); }
.badge.market { color: var(--src-market); background: var(--src-market-dim); }
.badge.news { color: var(--src-news); background: var(--src-news-dim); }

.headline {
  min-width: 0;
}

.chev {
  flex: none;
  margin-left: auto;
  color: var(--ink-faint);
  transition: transform 0.18s ease, color 0.18s ease;
}
.entry[open] .chev {
  color: var(--lab);
  transform: rotate(90deg);
}

.body {
  padding: 0 0.4rem 1rem 2.6rem;
}
.detail {
  margin: 0;
  font-size: 0.92rem;
  color: var(--ink-soft);
}
.cite {
  margin: 0.5rem 0 0;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--ink-faint);
}

/* Article links: mono .75rem, soft ink, underline on hover. They open in a new tab. */
.links {
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}
.links li + li {
  margin-top: 0.3rem;
}
.links a {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--ink-soft);
  text-decoration: none;
  overflow-wrap: anywhere;
}
.links a:hover {
  text-decoration: underline;
}
@media (max-width: 639.98px) {
  .notebook {
    padding-left: 2.4rem;
  }
  .notebook::before {
    left: 1.7rem;
  }
  .obs {
    left: -2.3rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .chev {
    transition: none;
  }
}
</style>
