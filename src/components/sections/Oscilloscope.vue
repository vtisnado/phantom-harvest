<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { store } from '../../lib/season-store';
import {
  altText,
  averageExcluding,
  axisLabels,
  barHeights,
  baselineHeight,
  chipFor,
  formatValue,
  SCOPE_SPECS,
  tooltipText,
  type ScopeKind,
  type Series,
} from '../../lib/scope';

const props = defineProps<{ kind: ScopeKind }>();

// Everything is computed from the store: a new year redraws the whole scope.
const spec = computed(() => SCOPE_SPECS[props.kind]);
const years = computed(() => store.history.years);
const series = computed<Series>(() => store.history[props.kind]);
const selIdx = computed(() => years.value.indexOf(store.year));
const value = computed(() => (selIdx.value >= 0 ? series.value[selIdx.value] : null));
const avg = computed(() => averageExcluding(series.value, selIdx.value));
const chip = computed(() => chipFor(props.kind, value.value, avg.value));
const heights = computed(() => barHeights(series.value));
const baseline = computed(() => baselineHeight(avg.value, series.value));
const axis = computed(() => axisLabels(years.value, selIdx.value));
const alt = computed(() => altText(props.kind, store.year, value.value, avg.value));
const avgLabel = computed(() => (avg.value === null ? '' : `avg ${formatValue(props.kind, avg.value)}`));

// ---- tooltip: one per scope, follows the pointer ----
const tip = reactive({ show: false, x: 0, y: 0, flip: false, width: 0, year: '', rest: '' });
const tipEl = ref<HTMLElement | null>(null);
const root = ref<HTMLElement | null>(null);

function tipParts(i: number) {
  const text = tooltipText(props.kind, years.value[i], series.value[i], i === selIdx.value);
  const cut = text.indexOf(' · ');
  return { year: text.slice(0, cut), rest: text.slice(cut) };
}

async function place(i: number, e: PointerEvent) {
  const p = tipParts(i);
  tip.year = p.year;
  tip.rest = p.rest;
  tip.x = e.clientX;
  tip.y = e.clientY;
  tip.show = true;
  await nextTick();
  tip.width = tipEl.value?.offsetWidth ?? 0;
  tip.flip = e.clientX + 14 + tip.width > window.innerWidth - 4;
}

function onColMove(i: number, e: PointerEvent) {
  if (e.pointerType === 'touch') return; // touch uses tap
  place(i, e);
}

function onColDown(i: number, e: PointerEvent) {
  if (e.pointerType === 'touch') place(i, e);
}

function onLeave(e: PointerEvent) {
  if (e.pointerType === 'touch') return; // a lifted finger must not hide the tip
  tip.show = false;
}

function onDocDown(e: PointerEvent) {
  const t = e.target as Element | null;
  if (!t || !t.closest || !root.value?.contains(t) || !t.closest('.col')) tip.show = false;
}

const tipStyle = computed(() => ({
  left: `${tip.flip ? tip.x - 14 - tip.width : tip.x + 14}px`,
  top: `${tip.y - 12}px`,
}));

// ---- grow animation, armed on mount, grown at 30% visible ----
const armed = ref(false);
const grown = ref(false);
const screen = ref<HTMLElement | null>(null);
let io: IntersectionObserver | null = null;

// Grow the bars when 30% of the screen is visible. Called on mount and again on every
// season change, so the bars regrow from zero each time the time machine replays.
function armGrow() {
  io?.disconnect();
  io = null;
  if (!('IntersectionObserver' in window) || !screen.value) {
    grown.value = true;
    return;
  }
  io = new IntersectionObserver(
    (entries) => {
      if (entries.some((en) => en.isIntersecting)) {
        grown.value = true;
        io?.disconnect();
      }
    },
    { threshold: 0.3 },
  );
  io.observe(screen.value);
}

onMounted(() => {
  armed.value = true;
  document.addEventListener('pointerdown', onDocDown);
  armGrow();
});

// Replay: drop the bars to zero and grow them again. Under reduced motion the `js` class
// is absent and the grow animation is off, so the bars just change.
watch(
  () => store.replayToken,
  () => {
    if (!armed.value) return;
    grown.value = false;
    armGrow();
  },
);

onBeforeUnmount(() => {
  io?.disconnect();
  document.removeEventListener('pointerdown', onDocDown);
});
</script>

<template>
  <article
    ref="root"
    class="scope"
    data-scope
    :data-armed="armed ? '' : undefined"
    :data-grown="grown ? '' : undefined"
  >
    <span class="screw s1" aria-hidden="true"></span>
    <span class="screw s2" aria-hidden="true"></span>

    <h3 class="title">{{ spec.title }}</h3>
    <p class="value">
      <template v-if="value !== null">{{ formatValue(kind, value) }}{{ ' ' }}<span class="unit">{{ spec.unit }}</span></template>
      <template v-else>n/a</template>
    </p>
    <p class="chip" :class="chip.tone">{{ chip.text }}</p>

    <div ref="screen" class="screen" role="img" :aria-label="alt" @pointerleave="onLeave">
      <span class="ch1" aria-hidden="true">CH1</span>
      <div class="bars">
        <div
          v-for="(h, i) in heights"
          :key="years[i]"
          class="col"
          @pointerenter="onColMove(i, $event)"
          @pointermove="onColMove(i, $event)"
          @pointerdown="onColDown(i, $event)"
        >
          <div class="bar" :class="{ sel: i === selIdx, unpublished: series[i] === null }" :style="{ height: `${h}%` }"></div>
        </div>
      </div>
      <div v-if="baseline !== null" class="baseline" :style="{ bottom: `${baseline}%` }">
        <span class="avg">{{ avgLabel }}</span>
      </div>
    </div>

    <div class="axis" aria-hidden="true">
      <span v-for="(a, i) in axis" :key="years[i]" :class="{ sel: a.selected, hide: !a.visible }">{{ a.label }}</span>
    </div>

    <div ref="tipEl" class="tip" :class="{ on: tip.show }" :style="tipStyle" aria-hidden="true">
      <b class="yr">{{ tip.year }}</b>{{ tip.rest }}
    </div>
  </article>
</template>

<style scoped>
.scope {
  position: relative;
  padding: 1rem;
  border: 1px solid #34375f;
  border-radius: 14px;
  background: linear-gradient(180deg, #1c1e38, #111226);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), var(--shadow);
}

.screw {
  position: absolute;
  top: 11px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background:
    linear-gradient(0deg, transparent 40%, #1c1917 40% 60%, transparent 60%),
    radial-gradient(circle at 32% 28%, #e4e4e7, #71717a 60%, #27272a);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}
.s1 { right: 12px; transform: rotate(38deg); }
.s2 { right: 27px; transform: rotate(-24deg); }

.title {
  margin: 0;
  padding-right: 2.8rem;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--ink-soft);
}
.value {
  margin: 0.35rem 0 0;
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.15;
}
.unit {
  font-family: var(--font-ui);
  font-size: 0.85rem;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--ink-soft);
}

.chip {
  display: inline-block;
  margin: 0.3rem 0 0;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
}
.chip.good { color: var(--teal); background: var(--teal-dim); }
.chip.bad { color: var(--red); background: var(--red-dim); }
.chip.faint { color: var(--ink-faint); background: var(--bg-soft); }

/* Phosphor screen */
.screen {
  position: relative;
  height: 8rem;
  margin-top: 1rem;
  overflow: hidden;
  border: 1px solid #23401a;
  border-radius: 8px;
  background:
    repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.28) 0 1px, transparent 1px 3px),
    linear-gradient(rgba(132, 204, 22, 0.11) 1px, transparent 1px) 0 0 / 100% 25%,
    linear-gradient(90deg, rgba(132, 204, 22, 0.11) 1px, transparent 1px) 0 0 / 10% 100%,
    radial-gradient(ellipse at 50% 40%, #0f2611, #040a05 85%);
  box-shadow: inset 0 0 24px rgba(0, 0, 0, 0.85), inset 0 0 2px rgba(132, 204, 22, 0.45);
}
.ch1 {
  position: absolute;
  top: 5px;
  left: 6px;
  z-index: 3;
  padding: 1px 4px;
  border-radius: 3px;
  background: rgba(4, 10, 5, 0.85);
  font-family: var(--font-mono);
  font-size: 0.56rem;
  font-weight: 700;
  color: #bef264;
}

.bars {
  position: absolute;
  inset: 0;
  display: flex;
  gap: 2.4%;
  align-items: flex-end;
}
.col {
  display: flex;
  flex: 1;
  min-width: 0;
  height: 100%;
  align-items: flex-end;
}
.bar {
  box-sizing: border-box;
  width: 100%;
  border-top: 2px solid rgba(190, 242, 100, 0.85);
  border-radius: 1px;
  background: rgba(132, 204, 22, 0.22);
  box-shadow: 0 -2px 10px rgba(132, 204, 22, 0.25);
  transform-origin: bottom;
}
.bar.unpublished {
  border-top: 0;
  box-shadow: none;
  background: none;
}
.col:hover .bar:not(.unpublished) {
  filter: brightness(1.35);
}
.bar.sel {
  border-top-color: #fcd34d;
  background: rgba(245, 158, 11, 0.3);
  box-shadow: 0 -2px 16px rgba(245, 158, 11, 0.65);
}

.baseline {
  position: absolute;
  right: 0;
  left: 0;
  z-index: 2;
  height: 0;
  border-top: 2px dashed rgba(232, 121, 249, 0.75);
  pointer-events: none;
}
.avg {
  position: absolute;
  top: 0;
  right: 5px;
  padding: 0 5px;
  border: 1px solid rgba(232, 121, 249, 0.5);
  border-radius: 3px;
  background: rgba(4, 10, 5, 0.88);
  font-family: var(--font-mono);
  font-size: 0.6rem;
  line-height: 1.1rem;
  color: #f5d0fe;
  white-space: nowrap;
  transform: translateY(-50%);
}

.axis {
  display: flex;
  gap: 2.4%;
  margin-top: 0.4rem;
  font-family: var(--font-mono);
  font-size: 0.6rem;
  color: var(--ink-soft);
}
.axis span {
  flex: 1;
  min-width: 0;
  text-align: center;
}
.axis .hide {
  visibility: hidden;
}
.axis .sel {
  font-weight: 700;
  color: var(--amber);
}

/* Tooltip: top edge at pointer y minus 12px, fades in and rises 4px */
.tip {
  position: fixed;
  z-index: 70;
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card-hi);
  box-shadow: var(--shadow);
  font-family: var(--font-mono);
  font-size: 0.74rem;
  font-weight: 500;
  white-space: nowrap;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.1s ease, transform 0.1s ease, visibility 0s linear 0.1s;
}
.tip.on {
  visibility: visible;
  opacity: 1;
  transform: translateY(0);
  transition-delay: 0s;
}
.yr {
  font-weight: 700;
  color: var(--lab);
}

@media (prefers-reduced-motion: reduce) {
  .tip,
  .tip.on {
    transition: none;
  }
  .bar {
    animation: none !important;
  }
}
</style>

<!-- Not scoped on purpose: Vue's scoped compiler mangles selectors that start with
     `html.js`. With scripts on (and no reduced motion) the bars start at zero and grow
     when 30% of the screen is visible. Without scripts, the html element has no "js" class
     and the true bars show. If a scope is not hydrated 6 s after load, the bars show too. -->
<style>
html.js .scope:not([data-grown]) .bar {
  transform: scaleY(0);
}
html.js .scope:not([data-armed]) .bar {
  animation: scope-reveal 0s linear 6s forwards;
}
@keyframes scope-reveal {
  to {
    transform: none;
  }
}
.scope[data-grown] .bar {
  animation: scope-grow 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
@keyframes scope-grow {
  from {
    transform: scaleY(0);
  }
  to {
    transform: scaleY(1);
  }
}
</style>
