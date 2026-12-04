<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { moveSelection } from '../lib/replay';
import { selectYear, store } from '../lib/season-store';

defineProps<{
  /** 'hero' on narrow screens, 'aside' under the specimen from 1150px. */
  placement: 'hero' | 'aside';
}>();

const stops = computed(() => store.seasonStops);
const activeIndex = computed(() => stops.value.findIndex((s) => s.year === store.year));
const track = ref<HTMLElement | null>(null);

const TONE: Record<string, string> = {
  bad: 'var(--red)',
  good: 'var(--teal)',
  warn: 'var(--amber)',
  now: 'var(--lab)',
};

function buttons(): HTMLButtonElement[] {
  return track.value ? Array.from(track.value.querySelectorAll<HTMLButtonElement>('[role="radio"]')) : [];
}

// ARIA radio group keys: Right and Down next, Left and Up previous (both wrap), Home and End.
async function onKeydown(e: KeyboardEvent) {
  const next = moveSelection(e.key, activeIndex.value, stops.value.length);
  if (next === null) return;
  e.preventDefault();
  selectYear(stops.value[next].year);
  await nextTick();
  buttons()[next]?.focus();
}

// Scroll the track, never the page, so the active stop sits in the middle.
function centerActive(smooth: boolean) {
  const t = track.value;
  const b = buttons()[activeIndex.value];
  if (!t || !b) return;
  t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
}

onMounted(() => centerActive(false));
watch(
  () => store.year,
  async () => {
    await nextTick();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    centerActive(!reduce);
  },
);
</script>

<template>
  <div class="tm" :class="placement">
    <div class="label">
      <p class="eyebrow">TIME MACHINE</p>
      <p class="hint">Replay a past season through the same instruments</p>
    </div>
    <div ref="track" class="track" role="radiogroup" aria-label="Season" @keydown="onKeydown">
      <button
        v-for="(s, i) in stops"
        :key="s.year"
        type="button"
        class="stop"
        role="radio"
        :aria-checked="i === activeIndex"
        :tabindex="i === activeIndex ? 0 : -1"
        :style="{ '--tone': TONE[s.tone] }"
        @click="selectYear(s.year)"
      >
        <span class="year">{{ s.year }}</span>
        <span class="event">{{ s.event }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.tm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1.1rem;
}
.tm.aside {
  flex-direction: column;
  gap: 0.55rem;
  margin-top: 1.2rem;
  text-align: center;
}

.eyebrow {
  margin: 0 0 0.15rem;
  font-family: var(--font-mono);
  font-size: 0.6rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--lab);
}
.hint {
  margin: 0;
  font-size: 0.78rem;
  color: var(--ink-soft);
}

.track {
  position: relative;
  display: flex;
  gap: 0.35rem;
  max-width: 100%;
  padding: 0.35rem;
  overflow-x: auto;
  scrollbar-width: thin;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg-soft);
}

.stop {
  position: relative;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 0.05rem;
  min-width: 4.7rem;
  padding: 0.45rem 0.7rem 0.4rem;
  border: 1px solid transparent;
  border-radius: 9px;
  background: none;
  color: var(--ink);
  font-family: var(--font-ui);
  cursor: pointer;
  transition: background 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}
.aside .stop {
  min-width: 0;
  padding: 0.45rem 0.55rem 0.4rem;
}
.stop:hover {
  background: rgba(255, 255, 255, 0.05);
}
.stop[aria-checked='true'] {
  background: color-mix(in srgb, var(--tone) 15%, transparent);
  border-color: color-mix(in srgb, var(--tone) 55%, transparent);
  box-shadow: 0 0 18px color-mix(in srgb, var(--tone) 30%, transparent);
}
.stop[aria-checked='true']::after {
  content: '';
  position: absolute;
  top: 4px;
  right: 5px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tone);
  box-shadow: 0 0 8px var(--tone);
}

.year {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink);
}
.event {
  font-family: var(--font-mono);
  font-size: 0.56rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--tone);
}

@media (prefers-reduced-motion: reduce) {
  .stop {
    transition: none;
  }
}
</style>
