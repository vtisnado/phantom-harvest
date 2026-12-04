<script setup lang="ts">
import { computed, ref } from 'vue';
import { signedPercent } from '../../lib/count-label';
import { store, surge } from '../../lib/season-store';
import AnalogGauge from './AnalogGauge.vue';
import ZonePill from './ZonePill.vue';

const props = defineProps<{ kind: 'soil' | 'news' }>();

const gauge = ref<InstanceType<typeof AnalogGauge> | null>(null);

const view = computed(() => {
  const s = store.season;
  if (props.kind === 'soil') {
    // "-24%": the number, then the small unit
    const pct = signedPercent(s.soil.deltaPct);
    return {
      value: s.soil.gauge,
      label: 'Soil moisture',
      tag: 'WEATHER VS. NORMAL',
      title: 'Soil moisture',
      rain: true,
      num: pct.slice(0, -1),
      sep: '',
      unit: '%',
      zone: s.soil.zone,
      pill: s.soil.pill,
    };
  }
  // No news signal for this season (before 2017, or GDELT could not be used): empty gauge, "n/a", faint pill.
  if (s.news === null) {
    return {
      value: null,
      label: 'News alert level',
      tag: 'PEST & DAMAGE SIGNAL',
      title: 'News alert level',
      rain: false,
      num: 'n/a',
      sep: '',
      unit: '',
      zone: null,
      pill: 'No news data',
    };
  }
  return {
    value: s.news.gauge,
    label: s.news.title,
    tag: 'PEST & DAMAGE SIGNAL',
    title: s.news.title,
    rain: false,
    num: s.news.count.toLocaleString('en-US'),
    sep: ' ',
    unit: `/ ${s.news.windowDays} days`,
    zone: s.news.zone,
    pill: s.news.pill,
  };
});

function onEnter() {
  if (gauge.value?.replay()) surge(900);
}
</script>

<template>
  <article class="inst" @pointerenter="onEnter">
    <AnalogGauge ref="gauge" :value="view.value" :label="view.label" decorative />
    <div class="body">
      <p class="tag">{{ view.tag }}</p>
      <h3>
        {{ view.title }}
        <span v-if="view.rain" class="rain" aria-hidden="true"><i></i><i></i><i></i></span>
      </h3>
      <p class="value">{{ view.num }}{{ view.sep }}<span class="unit">{{ view.unit }}</span></p>
      <ZonePill :zone="view.zone" :text="view.pill" style="margin-top: 0.7rem" />
    </div>
  </article>
</template>

<style scoped>
.inst {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.1rem 1.2rem;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--card);
}
.inst :deep(.gauge-wrap) {
  flex: none;
  width: 130px;
  margin: 0;
}
.body {
  min-width: 0;
}
.tag {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--ink-faint);
}
h3 {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0.2rem 0 0.3rem;
  font-family: var(--font-ui);
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: 0;
  line-height: 1.3;
}
.value {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.6rem;
  font-weight: 700;
  line-height: 1.15;
}
.unit {
  font-family: var(--font-ui);
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--ink-soft);
}

/* Rain icon: three falling drops */
.rain {
  position: relative;
  flex: none;
  width: 1.1rem;
  height: 1rem;
}
.rain i {
  position: absolute;
  top: -2px;
  width: 2px;
  height: 7px;
  border-radius: 2px;
  background: var(--src-weather);
  animation: fall 1.1s linear infinite;
}
.rain i:nth-child(1) { left: 0; animation-delay: 0s; }
.rain i:nth-child(2) { left: 7px; animation-delay: 0.35s; }
.rain i:nth-child(3) { left: 14px; animation-delay: 0.7s; }
@keyframes fall {
  0% { transform: translateY(-4px); opacity: 0; }
  25% { opacity: 1; }
  100% { transform: translateY(10px); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .rain i {
    animation: none;
    opacity: 1;
    transform: translateY(2px);
  }
}
</style>
