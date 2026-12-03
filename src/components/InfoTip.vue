<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{
  /** Accessible name for the button, e.g. "What is evapotranspiration?" */
  label: string;
  /** Plain-language explanation. */
  text: string;
  title?: string;
}>();

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const popover = ref<HTMLElement | null>(null);
const shiftX = ref(0);
const id = `tip-${Math.random().toString(36).slice(2, 9)}`;

function toggle() {
  open.value = !open.value;
}

function close() {
  open.value = false;
}

function onDocPointerDown(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) close();
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    close();
    root.value?.querySelector('button')?.focus();
  }
}

// Keep the popover at least 8px inside both viewport edges.
async function clamp() {
  shiftX.value = 0;
  await nextTick();
  const el = popover.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const margin = 8;
  if (rect.left < margin) shiftX.value = margin - rect.left;
  else if (rect.right > vw - margin) shiftX.value = vw - margin - rect.right;
}

watch(open, (v) => {
  if (v) clamp();
});

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown);
  document.addEventListener('keydown', onKeydown);
  window.addEventListener('resize', clamp);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown);
  document.removeEventListener('keydown', onKeydown);
  window.removeEventListener('resize', clamp);
});

void props;
</script>

<template>
  <span ref="root" class="relative inline-block align-middle">
    <button
      type="button"
      class="-m-2 inline-flex h-11 w-11 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
      :aria-label="label"
      :aria-expanded="open"
      :aria-controls="id"
      @click="toggle"
    >
      <span
        class="flex h-5 w-5 items-center justify-center rounded-full border border-emerald-800 bg-white text-xs font-bold italic text-emerald-800"
        aria-hidden="true"
        >i</span
      >
    </button>
    <span
      v-if="open"
      :id="id"
      ref="popover"
      role="dialog"
      :aria-label="title ?? label"
      class="absolute left-1/2 top-full z-30 mt-3 block w-72 -translate-x-1/2 rounded-lg border border-stone-300 bg-white p-3 text-left text-sm font-normal normal-case leading-snug text-stone-800 shadow-lg"
      :style="{ maxWidth: 'calc(100vw - 16px)', marginLeft: shiftX + 'px' }"
    >
      <strong v-if="title" class="mb-1 block text-stone-900">{{ title }}</strong>
      {{ text }}
    </span>
  </span>
</template>
