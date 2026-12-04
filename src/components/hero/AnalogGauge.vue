<script setup lang="ts">
import { computed, ref, toRef } from 'vue';
import {
  arcPath,
  polar,
  RADIUS,
  ticks,
  valueToZone,
  ZONE_ARCS,
  ZONE_COLOR,
} from '../../lib/gauge';
import { store, surge } from '../../lib/season-store';
import { useNeedle } from '../../lib/use-needle';

const props = defineProps<{
  /** Target value, 0 to 100. null means no data: no needle, no swing. */
  value: number | null;
  /** Name used in the text alternative, for example "Risk score". */
  label: string;
  /** Draw LOW, MOD and HIGH labels (main gauge only). */
  labels?: boolean;
  /** Show the big number under the dial (main gauge only). */
  readout?: boolean;
  /** Mark the SVG as the arc target (main gauge only). */
  hub?: boolean;
  /** Replay the swing and surge the arcs when the pointer enters this gauge. */
  hoverReplay?: boolean;
  /** Hide from assistive technology when the same facts sit next to the gauge. */
  decorative?: boolean;
}>();

const root = ref<HTMLElement | null>(null);
const value = toRef(props, 'value');
// The token makes the needle swing again from zero on every season change.
const { angle, display, live, replay } = useNeedle(value, root, toRef(store, 'replayToken'));

const zone = computed(() => (props.value === null ? null : valueToZone(props.value)));
const zoneWord = computed(() => (zone.value ? { low: 'low', mod: 'moderate', high: 'high' }[zone.value] : ''));
const ariaLabel = computed(() =>
  props.value === null ? `${props.label}: no data` : `${props.label}: ${Math.round(props.value)} out of 100, ${zoneWord.value}`,
);

const arcs = ZONE_ARCS.map((a) => ({ ...a, d: arcPath(a.from, a.to, RADIUS), color: ZONE_COLOR[a.zone] }));
const tickList = ticks();
const zoneLabels = [
  { text: 'LOW', value: 16, color: ZONE_COLOR.low },
  { text: 'MOD', value: 50, color: ZONE_COLOR.mod },
  { text: 'HIGH', value: 84, color: ZONE_COLOR.high },
].map((l) => ({ ...l, ...polar(l.value, RADIUS - 34) }));

const readoutColor = computed(() =>
  zone.value ? { low: 'var(--teal)', mod: 'var(--amber)', high: 'var(--red)' }[zone.value] : 'var(--ink-faint)',
);
const needleTransform = computed(() => `rotate(${angle.value.toFixed(3)} 100 100)`);

function onEnter() {
  if (props.hoverReplay && replay()) surge(900);
}

defineExpose({ replay });
</script>

<template>
  <div
    ref="root"
    class="gauge-wrap"
    data-gauge
    :data-empty="value === null ? '' : undefined"
    :data-live="live ? '' : undefined"
    @pointerenter="onEnter"
  >
    <svg
      class="gauge"
      viewBox="0 0 200 110"
      :role="decorative ? undefined : 'img'"
      :aria-label="decorative ? undefined : ariaLabel"
      :aria-hidden="decorative ? 'true' : undefined"
      :data-hub="hub ? '' : undefined"
      focusable="false"
    >
      <path
        v-for="a in arcs"
        :key="a.zone"
        :d="a.d"
        fill="none"
        :stroke="a.color"
        stroke-width="13"
        :opacity="value === null ? 0.25 : 0.9"
      />
      <line
        v-for="t in tickList"
        :key="t.value"
        :x1="t.x1"
        :y1="t.y1"
        :x2="t.x2"
        :y2="t.y2"
        :stroke="t.major ? '#a9adce' : '#4b4f7a'"
        :stroke-width="t.major ? 1.8 : 1"
      />
      <template v-if="labels">
        <text
          v-for="l in zoneLabels"
          :key="l.text"
          :x="l.x"
          :y="l.y"
          text-anchor="middle"
          dominant-baseline="middle"
          :fill="l.color"
          font-family="ui-monospace, 'SF Mono', Menlo, Consolas, monospace"
          font-size="8"
          font-weight="700"
          letter-spacing="1"
        >{{ l.text }}</text>
      </template>
      <g v-if="value !== null" class="needle" :transform="needleTransform">
        <path d="M97.6 100 L100 28 L102.4 100 Z" fill="#eef0fb" />
      </g>
      <circle cx="100" cy="100" r="8" fill="#20223f" stroke="#eef0fb" stroke-width="2" />
      <circle cx="100" cy="100" r="2.6" fill="#84cc16" />
    </svg>

    <div v-if="readout" class="readout" :style="{ color: readoutColor }" aria-hidden="true">
      <template v-if="value === null"><span class="num">n/a</span></template>
      <template v-else><span class="num">{{ display }}</span><span class="of">/ 100</span></template>
    </div>
  </div>
</template>

<style scoped>
.gauge-wrap {
  width: 100%;
  max-width: 270px;
  margin: 0 auto;
}
.gauge {
  display: block;
  width: 100%;
  height: auto;
}

.readout {
  margin-top: 0.2rem;
  text-align: center;
  line-height: 1;
  transition: color 0.4s ease;
}
.num {
  font-family: var(--font-display);
  font-size: 2.2rem;
  font-weight: 700;
}
.of {
  margin-left: 0.2rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ink-faint);
}

@media (prefers-reduced-motion: reduce) {
  .readout { transition: none; }
}
</style>

<!-- Not scoped on purpose: Vue's scoped compiler mangles `:global(html.js) .x` selectors.
     Until the component marks itself live, scripts-enabled pages show the needle at zero
     and hide the number, so the true value never shows and then jumps.
     Without scripts the html element has no "js" class and the static true value shows. -->
<style>
html.js .gauge-wrap:not([data-live]) .needle {
  transform: rotate(-90deg);
  transform-origin: 100px 100px;
}
html.js .gauge-wrap:not([data-live]) .num {
  visibility: hidden;
}
</style>
