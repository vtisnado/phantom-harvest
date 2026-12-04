<script setup lang="ts">
import { computed } from 'vue';
import { bannerText } from '../../lib/replay';
import { selectYear, store } from '../../lib/season-store';

const text = computed(() => bannerText(store.season.label, store.season.asOf, store.isSample));
</script>

<template>
  <!-- The live region is always present, so a screen reader announces the banner when it appears. -->
  <div class="live" aria-live="polite">
    <div v-if="store.isReplaying" class="banner">
      <span class="msg">{{ text }}</span>
      <button type="button" class="back" @click="selectYear(store.currentYear)">Back to now</button>
    </div>
  </div>
</template>

<style scoped>
.banner {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin-bottom: 1rem;
  padding: 0.55rem 0.8rem;
  border: 1px dashed rgba(245, 158, 11, 0.5);
  border-radius: 10px;
  background: rgba(245, 158, 11, 0.08);
  font-size: 0.82rem;
  color: #fde68a;
}
.back {
  position: relative;
  flex: none;
  margin-left: auto;
  padding: 0.22rem 0.75rem;
  border: 1px solid rgba(245, 158, 11, 0.55);
  border-radius: 999px;
  background: none;
  color: #fde68a;
  font-family: var(--font-ui);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}
/* Invisible extra hit area, so the small pill is still easy to tap. */
.back::after {
  content: '';
  position: absolute;
  inset: -0.55rem -0.3rem;
}
.back:hover {
  background: rgba(245, 158, 11, 0.12);
}
</style>
