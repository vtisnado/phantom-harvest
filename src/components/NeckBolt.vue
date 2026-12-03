<script setup lang="ts">
// Neck bolt: metallic disc, dark cross slot, lime glow. Decoration only.
// Position it from the parent with a style attribute (top, left).
defineProps<{ angle: number }>();
</script>

<template>
  <span class="neck" :style="{ '--rot': `${angle}deg` }" aria-hidden="true"></span>
</template>

<style scoped>
.neck {
  position: absolute;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f4f4f5, #27272a);
  box-shadow: 0 0 12px rgba(132, 204, 22, 0.55);
  transform: rotate(var(--rot, 0deg));
}
.neck::before,
.neck::after {
  content: '';
  position: absolute;
  inset: 50% auto auto 50%;
  background: #18181b;
  border-radius: 1px;
}
.neck::before { width: 10px; height: 2px; transform: translate(-50%, -50%); }
.neck::after { width: 2px; height: 10px; transform: translate(-50%, -50%); }
</style>
