<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { loadChecked, progress, saveChecked, toggle } from '../../lib/checklist';
import { store } from '../../lib/season-store';

const ids = computed(() => store.actions.map((a) => a.id));
// While a past season is replayed the checklist is read-only. The checked state is kept.
const replaying = computed(() => store.isReplaying);
const checked = ref<string[]>([]);
const prog = computed(() => progress(checked.value, ids.value));

// Read after mount, so the server HTML and the first client render match.
onMounted(() => {
  checked.value = loadChecked(ids.value);
});

const isChecked = (id: string) => checked.value.includes(id);

function onChange(id: string) {
  checked.value = toggle(checked.value, id);
  saveChecked(checked.value);
}
</script>

<template>
  <div class="rack">
    <p v-if="replaying" class="replay-note">
      You're replaying a past season. This checklist is for the current season; jump back to {{ store.currentYear }} to use it.
    </p>
    <div class="strip" :class="{ replaying }">
      <p class="msg">Tap a test tube when you finish that step. It fills up so you can see your week's progress.</p>
      <div class="meter">
        <div class="ptube" aria-hidden="true">
          <div class="pliquid" :style="{ width: `${prog.percent}%` }"></div>
        </div>
        <span class="count">{{ prog.done }} of {{ prog.total }} done</span>
      </div>
    </div>

    <div class="cards" :class="{ replaying }">
      <label v-for="a in store.actions" :key="a.id" class="card" :class="{ done: isChecked(a.id) }">
        <span class="tubewrap">
          <input class="box" type="checkbox" :checked="isChecked(a.id)" :disabled="replaying" @change="onChange(a.id)" />
          <span class="tube" aria-hidden="true">
            <span class="liquid"></span>
            <i class="bubble b1"></i>
            <i class="bubble b2"></i>
          </span>
        </span>
        <span class="text">
          <span class="title">{{ a.title }}</span>
          <span class="detail">{{ a.detail }}</span>
          <span class="due">{{ a.due }}</span>
        </span>
      </label>
    </div>
  </div>
</template>

<style scoped>
.strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.8rem;
  padding: 0.8rem 1rem;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
}
.replay-note {
  margin: 0 0 0.8rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 500;
  color: #fde68a;
}
/* Replaying a past season: read-only. Dimmed, desaturated, no pointer events. */
.strip.replaying,
.cards.replaying {
  opacity: 0.38;
  filter: grayscale(0.6);
  pointer-events: none;
}

.msg {
  margin: 0;
  font-size: 0.85rem;
  color: var(--ink-soft);
}
.meter {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.count {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ink-faint);
  white-space: nowrap;
}

/* Progress tube */
.ptube {
  box-sizing: border-box;
  width: 9.5rem;
  height: 16px;
  overflow: hidden;
  border: 2px solid rgba(186, 198, 255, 0.45);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
}
.pliquid {
  height: 100%;
  background:
    radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.6) 0 1.4px, transparent 2px) 0 0 / 13px 100%,
    linear-gradient(180deg, #d9f99d, var(--lab) 45%, #3f6212);
  box-shadow: 0 0 12px rgba(132, 204, 22, 0.6);
  transition: width 0.6s cubic-bezier(0.3, 1.5, 0.5, 1);
  animation: fizz 1.1s linear infinite;
}
@keyframes fizz {
  to {
    background-position: 13px 0, 0 0;
  }
}

/* Cards */
.cards {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.65rem;
}
.card {
  display: flex;
  gap: 0.85rem;
  padding: 1rem;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;
}
/* Done: dimmed with token colors, not opacity, so text stays above 4.5:1
   (title --ink-soft 8.3:1, detail and due --ink-faint 5.6:1 on --bg-soft). */
.card.done {
  background: var(--bg-soft);
}
.card.done .title {
  color: var(--ink-soft);
  text-decoration: line-through;
}
.card.done .detail,
.card.done .due {
  color: var(--ink-faint);
}

.tubewrap {
  position: relative;
  flex: none;
  width: 20px;
  height: 54px;
}
.box {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.tube {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  overflow: hidden;
  border: 2px solid rgba(186, 198, 255, 0.45);
  border-top-color: rgba(186, 198, 255, 0.8);
  border-radius: 3px 3px 11px 11px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.02) 45%, rgba(255, 255, 255, 0.07));
}
.box:focus-visible + .tube {
  outline: 2px solid var(--lab);
  outline-offset: 3px;
}
.liquid {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 7%;
  background: linear-gradient(180deg, #d9f99d, var(--lab) 35%, #3f6212);
  box-shadow: 0 0 12px rgba(132, 204, 22, 0.7);
  transition: height 0.8s cubic-bezier(0.3, 1.5, 0.5, 1);
}
.box:checked + .tube .liquid {
  height: 80%;
}
.bubble {
  position: absolute;
  bottom: 4px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.8);
  opacity: 0;
}
.b1 { left: 3px; }
.b2 { left: 10px; }
.box:checked + .tube .bubble {
  animation: rise 1.6s ease-in infinite;
}
.box:checked + .tube .b2 {
  animation-delay: 0.8s;
}
@keyframes rise {
  0% { transform: translateY(0); opacity: 0; }
  25% { opacity: 0.9; }
  100% { transform: translateY(-36px); opacity: 0; }
}

.text {
  display: flex;
  min-width: 0;
  flex-direction: column;
}
.title {
  font-size: 0.95rem;
  font-weight: 600;
}
.detail {
  margin-top: 0.2rem;
  font-size: 0.85rem;
  color: var(--ink-soft);
}
.due {
  display: inline-block;
  align-self: flex-start;
  margin-top: 0.5rem;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--amber);
}

@media (max-width: 699.98px) {
  .cards {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pliquid,
  .liquid,
  .card {
    transition: none;
  }
  .pliquid {
    animation: none;
  }
  .box:checked + .tube .bubble {
    animation: none;
    opacity: 0;
  }
}
</style>
