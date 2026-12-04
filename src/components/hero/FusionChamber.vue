<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { store } from '../../lib/season-store';
import NeckBolt from '../NeckBolt.vue';
import AnalogGauge from './AnalogGauge.vue';
import ArcCanvas from './ArcCanvas.vue';
import ZonePill from './ZonePill.vue';

// The news electrode goes dark when this season has no news signal.
const dim = (id: string): boolean => id === 'news' && store.season.news === null;
const inputs = [
  { id: 'weather', name: 'Weather', source: 'Open-Meteo', color: 'var(--src-weather)', delay: '0s' },
  { id: 'market', name: 'Market', source: 'USDA NASS', color: 'var(--src-market)', delay: '.6s' },
  { id: 'news', name: 'News', source: 'GDELT', color: 'var(--src-news)', delay: '1.2s' },
];

// Season change: the chamber glitches once. The class goes off, waits one frame and goes on,
// so the CSS animation restarts on every change. Reduced motion turns the animation off in CSS.
const glitching = ref(false);
watch(
  () => store.replayToken,
  async () => {
    glitching.value = false;
    await nextTick();
    requestAnimationFrame(() => {
      glitching.value = true;
    });
  },
);
function onAnimationEnd(e: AnimationEvent) {
  if (e.animationName.includes('glitch')) glitching.value = false;
}
</script>

<template>
  <section class="chamber" :class="{ glitch: glitching }" aria-label="Risk reading" @animationend="onAnimationEnd">
    <NeckBolt :angle="28" style="top: -9px; left: 26px" />
    <NeckBolt :angle="-17" style="top: -9px; left: 62px" />
    <ArcCanvas />

    <div class="inputs">
      <p class="caption">INPUTS</p>
      <div v-for="inp in inputs" :key="inp.id" class="row">
        <div class="label">
          <b>{{ inp.name }}</b>
          <small>{{ inp.source }}{{ dim(inp.id) ? ' · no data' : '' }}</small>
        </div>
        <span
          class="electrode"
          data-electrode
          :data-dim="dim(inp.id) ? '' : undefined"
          :style="{ '--c': inp.color, animationDelay: inp.delay }"
        ></span>
      </div>
    </div>

    <div class="gauge-col">
      <AnalogGauge
        :value="store.season.risk.score"
        label="Risk score"
        labels
        readout
        hub
        hover-replay
      />
    </div>

    <div class="verdict">
      <h2>{{ store.season.risk.title }}</h2>
      <p>{{ store.season.risk.text }}</p>
      <ZonePill :zone="store.season.risk.zone" :text="store.season.risk.pill" style="margin-top: 0.7rem" />
    </div>
  </section>
</template>

<style scoped>
.chamber {
  position: relative;
  display: grid;
  grid-template-columns: 11.5rem 1fr 1.15fr;
  gap: 1.5rem;
  align-items: center;
  padding: 1.75rem 1.5rem 1.5rem;
  border: 1px solid #30316a;
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(99, 102, 241, 0.13), rgba(23, 25, 48, 0.94) 55%);
  box-shadow: var(--shadow);
}

.inputs,
.gauge-col,
.verdict {
  position: relative;
  z-index: 1;
  min-width: 0;
}

/* Input electrodes */
.inputs {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}
.caption {
  margin: 0;
  text-align: right;
  font-family: var(--font-mono);
  font-size: 0.66rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--ink-faint);
}
.row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.75rem;
}
.label {
  display: flex;
  flex-direction: column;
  text-align: right;
  line-height: 1.25;
}
.label b {
  font-size: 0.88rem;
  font-weight: 700;
}
.label small {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  color: var(--ink-faint);
}
.electrode {
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--c);
  box-shadow:
    0 0 0 4px color-mix(in srgb, var(--c) 18%, transparent),
    0 0 16px var(--c);
  animation: pulse 2.4s ease-in-out infinite;
}
.electrode[data-dim] {
  opacity: 0.35;
  animation: none;
  box-shadow: none;
}
@keyframes pulse {
  0%,
  100% {
    box-shadow:
      0 0 0 4px color-mix(in srgb, var(--c) 18%, transparent),
      0 0 16px var(--c);
  }
  50% {
    box-shadow:
      0 0 0 7px color-mix(in srgb, var(--c) 8%, transparent),
      0 0 28px var(--c);
  }
}

/* Verdict */
.verdict h2 {
  margin: 0 0 0.4rem;
  font-size: 1.35rem;
  line-height: 1.2;
}
.verdict p {
  margin: 0;
  color: var(--ink-soft);
}

@media (max-width: 859.98px) {
  .chamber {
    grid-template-columns: 1fr;
    gap: 1.25rem;
    padding-top: 2rem;
  }
  .caption {
    display: none;
  }
  .inputs {
    flex-direction: row;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .row {
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: 0.45rem;
  }
  .label {
    align-items: center;
    text-align: center;
  }
  /* In the one-column layout the labels sit in the lighter corner of the chamber
     gradient, where --ink-faint is 4.35:1. --ink-soft keeps it above AA. */
  .label small {
    color: var(--ink-soft);
  }
}

/* Chamber glitch from the steering motion catalogue: .55s steps(2) flash with a 3px shake. */
.chamber.glitch {
  animation: glitch 0.55s steps(2);
}
@keyframes glitch {
  0% { filter: none; transform: none; }
  20% { filter: brightness(1.9) hue-rotate(40deg); transform: translateX(3px); }
  45% { filter: brightness(0.55); transform: translateX(-3px); }
  70% { filter: brightness(1.35); }
  100% { filter: none; transform: none; }
}

@media (prefers-reduced-motion: reduce) {
  .chamber.glitch {
    animation: none;
  }
  .electrode {
    animation: none;
  }
}
</style>
