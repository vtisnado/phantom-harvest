<script setup lang="ts">
import { computed } from 'vue';
import type { SeriesPoint } from '../data/types';
import { compare, computeBaseline } from '../lib/baseline';
import InfoTip from './InfoTip.vue';

const props = defineProps<{
  title: string;
  unit: string;
  periodLabel: string;
  decimals: number;
  points: SeriesPoint[];
  tipLabel?: string;
  tipText?: string;
}>();

const W = 320;
const H = 150;
const PAD = { top: 12, right: 8, bottom: 26, left: 8 };

const baseline = computed(() => computeBaseline(props.points));
const current = computed(() => props.points[props.points.length - 1]);
const comparison = computed(() => compare(current.value?.value ?? null, baseline.value));

const fmt = (v: number) =>
  v.toLocaleString('en-US', {
    minimumFractionDigits: props.decimals,
    maximumFractionDigits: props.decimals,
  });

const maxVal = computed(() => {
  const vals = props.points.map((p) => p.value).filter((v): v is number => v !== null);
  if (baseline.value.value !== null) vals.push(baseline.value.value);
  return Math.max(...vals, 1) * 1.1;
});

const plotH = H - PAD.top - PAD.bottom;
const plotW = W - PAD.left - PAD.right;
const slot = computed(() => plotW / props.points.length);
const yFor = (v: number) => PAD.top + plotH - (v / maxVal.value) * plotH;

const bars = computed(() =>
  props.points.map((p, i) => {
    const x = PAD.left + i * slot.value + slot.value * 0.15;
    const w = slot.value * 0.7;
    const isCurrent = i === props.points.length - 1;
    return {
      ...p,
      x,
      w,
      isCurrent,
      y: p.value === null ? 0 : yFor(p.value),
      h: p.value === null ? 0 : PAD.top + plotH - yFor(p.value),
      label: `'${String(p.year).slice(2)}`,
    };
  }),
);

const baselineY = computed(() => (baseline.value.value === null ? null : yFor(baseline.value.value)));

const summary = computed(() => {
  const cur = current.value;
  if (!cur || cur.value === null) return `${props.title}: current value not available.`;
  const base =
    baseline.value.value === null
      ? ''
      : ` Average of the previous ${baseline.value.yearsUsed} years: ${fmt(baseline.value.value)} ${props.unit}.`;
  return `${props.title}, ${cur.year}: ${fmt(cur.value)} ${props.unit}. ${comparison.value.label}.${base}`;
});

const badgeClass = computed(() => {
  switch (comparison.value.direction) {
    case 'normal':
      return 'bg-stone-100 text-stone-800 border-stone-300';
    case 'unknown':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    default:
      return 'bg-sky-50 text-sky-900 border-sky-300';
  }
});
</script>

<template>
  <figure class="rounded-xl border border-stone-200 bg-white p-4">
    <figcaption class="mb-1 flex items-start justify-between gap-2">
      <span class="font-semibold text-stone-900">
        {{ title }}
        <InfoTip v-if="tipLabel && tipText" :label="tipLabel" :text="tipText" />
      </span>
    </figcaption>
    <p class="text-sm text-stone-600">{{ periodLabel }}</p>
    <p class="mt-2 text-2xl font-bold text-stone-900">
      <template v-if="current && current.value !== null">
        {{ fmt(current.value) }} <span class="text-base font-normal text-stone-600">{{ unit }}</span>
      </template>
      <template v-else>Not available</template>
    </p>
    <p class="mt-1 inline-block rounded-full border px-2 py-0.5 text-sm font-medium" :class="badgeClass">
      {{ comparison.label }}
    </p>

    <svg
      :viewBox="`0 0 ${W} ${H}`"
      class="mt-3 h-auto w-full"
      role="img"
      :aria-label="summary"
    >
      <line :x1="PAD.left" :x2="W - PAD.right" :y1="PAD.top + plotH" :y2="PAD.top + plotH" stroke="#a8a29e" stroke-width="1" />
      <g v-for="b in bars" :key="b.year">
        <rect
          v-if="b.value !== null"
          :x="b.x"
          :y="b.y"
          :width="b.w"
          :height="b.h"
          :fill="b.isCurrent ? '#047857' : '#a8a29e'"
          :stroke="b.isCurrent ? '#064e3b' : 'none'"
          stroke-width="2"
          rx="2"
        />
        <text
          v-else
          :x="b.x + b.w / 2"
          :y="PAD.top + plotH - 4"
          text-anchor="middle"
          font-size="9"
          fill="#78716c"
        >n/a</text>
        <text
          :x="b.x + b.w / 2"
          :y="H - 8"
          text-anchor="middle"
          font-size="10"
          :font-weight="b.isCurrent ? 700 : 400"
          fill="#44403c"
        >{{ b.label }}</text>
      </g>
      <line
        v-if="baselineY !== null"
        :x1="PAD.left"
        :x2="W - PAD.right"
        :y1="baselineY"
        :y2="baselineY"
        stroke="#b45309"
        stroke-width="2"
        stroke-dasharray="5 4"
      />
    </svg>

    <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-700">
      <span class="inline-flex items-center gap-1"><span class="inline-block h-3 w-3 rounded-sm bg-emerald-700"></span> This year</span>
      <span class="inline-flex items-center gap-1"><span class="inline-block h-3 w-3 rounded-sm bg-stone-400"></span> Past years</span>
      <span class="inline-flex items-center gap-1"><span class="inline-block h-0 w-4 border-t-2 border-dashed border-amber-700"></span> Average</span>
    </p>

    <ul class="sr-only">
      <li v-for="p in points" :key="p.year">
        {{ p.year }}: {{ p.value === null ? 'not available' : fmt(p.value) + ' ' + unit }}
      </li>
    </ul>
  </figure>
</template>
