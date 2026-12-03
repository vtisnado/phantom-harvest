<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import type { NavLink } from '../../data/shell-content';

const props = defineProps<{
  open: boolean;
  links: NavLink[];
}>();

/** restoreFocus is false when a link was tapped: focus follows the anchor instead. */
const emit = defineEmits<{ (e: 'close', restoreFocus: boolean): void }>();

const overlay = ref<HTMLElement | null>(null);
const closeBtn = ref<HTMLButtonElement | null>(null);

const pad = (n: number) => String(n).padStart(2, '0');

function focusables(): HTMLElement[] {
  if (!overlay.value) return [];
  return Array.from(overlay.value.querySelectorAll<HTMLElement>('button, a[href]'));
}

function onKeydown(e: KeyboardEvent) {
  if (!props.open) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    emit('close', true);
    return;
  }
  if (e.key !== 'Tab') return;
  const items = focusables();
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement as HTMLElement | null;
  if (e.shiftKey && (active === first || !overlay.value?.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !overlay.value?.contains(active))) {
    e.preventDefault();
    first.focus();
  }
}

function lock(locked: boolean) {
  document.documentElement.style.overflow = locked ? 'hidden' : '';
}

watch(
  () => props.open,
  async (isOpen) => {
    lock(isOpen);
    if (isOpen) {
      document.addEventListener('keydown', onKeydown);
      await nextTick();
      closeBtn.value?.focus();
    } else {
      document.removeEventListener('keydown', onKeydown);
    }
  },
);

onBeforeUnmount(() => {
  lock(false);
  document.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <div
    v-if="open"
    ref="overlay"
    class="overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Section menu"
  >
    <svg class="bolt" viewBox="0 0 100 160" aria-hidden="true" focusable="false">
      <path d="M62 4 L22 84 L50 84 L34 156 L82 62 L52 62 L70 4 Z" fill="none" stroke="#84cc16" stroke-width="3" stroke-linejoin="round" />
    </svg>

    <span class="neck" style="--rot: 24deg; top: 1.1rem; left: 1rem" aria-hidden="true"></span>
    <span class="neck" style="--rot: -38deg; top: 1.1rem; left: 3.2rem" aria-hidden="true"></span>

    <button ref="closeBtn" type="button" class="close" aria-label="Close menu" @click="emit('close', true)">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>

    <div class="inner">
      <p class="eyebrow">SPECIMEN INDEX</p>
      <ul class="links">
        <li v-for="(link, i) in links" :key="link.id" :style="{ '--i': i }">
          <a :href="`#${link.id}`" @click="emit('close', false)">
            <span class="num">{{ pad(i + 1) }}</span>
            <span class="label">{{ link.label }}</span>
          </a>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  overflow-y: auto;
  background:
    radial-gradient(ellipse 90% 50% at 50% 0%, rgba(132, 204, 22, 0.22), transparent 65%),
    #06070d;
  animation: ignite 0.75s linear both;
}

@keyframes ignite {
  0%   { opacity: 0; }
  20%  { opacity: 1; }
  35%  { opacity: 0.15; }
  55%  { opacity: 0.9; }
  75%  { opacity: 0.3; }
  100% { opacity: 1; }
}

.bolt {
  position: absolute;
  top: 0.5rem;
  right: -1rem;
  width: 16rem;
  height: auto;
  opacity: 0.13;
  pointer-events: none;
}

/* Neck bolt: metallic disc, dark cross slot, lime glow. */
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

.close {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid #34375f;
  background: rgba(23, 25, 48, 0.9);
  color: var(--ink);
  cursor: pointer;
}
.close:hover { border-color: var(--lab); color: #d9f99d; }

.inner {
  position: relative;
  box-sizing: border-box;
  min-height: 100%;
  padding: 6rem 1.5rem 3rem;
}
.eyebrow {
  margin: 0 0 1.5rem;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  letter-spacing: 0.18em;
  color: var(--lab);
}
.links { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.25rem; }
.links li {
  animation: jolt 0.5s cubic-bezier(0.2, 1.7, 0.4, 1) both;
  animation-delay: calc(350ms + var(--i) * 70ms);
}
@keyframes jolt {
  from { opacity: 0; transform: translateX(-22px) rotate(-2deg); }
  to   { opacity: 1; transform: none; }
}
.links a {
  display: flex;
  align-items: baseline;
  gap: 0.9rem;
  padding: 0.7rem 0;
  border-bottom: 2px dashed rgba(132, 204, 22, 0.45);
  color: var(--ink);
  text-decoration: none;
  font-family: var(--font-display);
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.15;
}
.links a:hover { color: #d9f99d; }
.num {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--lab);
}

@media (prefers-reduced-motion: reduce) {
  .overlay,
  .links li { animation: none; }
}
</style>
