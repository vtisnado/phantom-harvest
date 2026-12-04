<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import type { NavLink, SelectItem } from '../../data/shell-content';
import { pickActive, type SectionState } from '../../lib/active-section';
import { timestampText } from '../../lib/replay';
import { store } from '../../lib/season-store';
import LabNav from './LabNav.vue';
import LabSelect from './LabSelect.vue';

defineProps<{
  crops: SelectItem[];
  zones: SelectItem[];
  zoneShortName: string;
  nav: NavLink[];
}>();

// "Updated ..." for the current season, "Replaying <date>" while a past season is selected.
const updated = computed(() => timestampText(store.isReplaying, store.updatedLabel, store.season.asOf));

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

const openMenu = ref<'crop' | 'zone' | null>(null);
const navOpen = ref(false);
const installEvent = ref<InstallPromptEvent | null>(null);
const activeId = ref<string | null>(null);
const burger = ref<HTMLButtonElement | null>(null);

// Only one menu is open at a time.
function setMenu(kind: 'crop' | 'zone', value: boolean) {
  if (value) openMenu.value = kind;
  else if (openMenu.value === kind) openMenu.value = null;
}

function openNav() {
  openMenu.value = null;
  navOpen.value = true;
}

async function closeNav(restoreFocus: boolean) {
  navOpen.value = false;
  if (!restoreFocus) return;
  await nextTick();
  burger.value?.focus();
}

function onBeforeInstall(e: Event) {
  e.preventDefault();
  installEvent.value = e as InstallPromptEvent;
}

async function install() {
  const ev = installEvent.value;
  if (!ev) return;
  installEvent.value = null;
  await ev.prompt();
}

function onResize() {
  if (navOpen.value && window.innerWidth >= 700) navOpen.value = false;
}

let observer: IntersectionObserver | null = null;
const states = new Map<string, SectionState>();
/** True when the page cannot scroll any further down. */
function atBottom(): boolean {
  return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
}
function updateActive() {
  const links = navLinksSnapshot();
  activeId.value = pickActive([...states.values()], activeId.value, { atBottom: atBottom(), lastId: links[links.length - 1] ?? null });
}
let scrollRaf = 0;
function onScroll() {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    if (states.size > 0) updateActive();
  });
}

onMounted(() => {
  window.addEventListener('beforeinstallprompt', onBeforeInstall);
  window.addEventListener('resize', onResize);

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          states.set(entry.target.id, {
            id: entry.target.id,
            isIntersecting: entry.isIntersecting,
            top: entry.boundingClientRect.top,
          });
        }
        updateActive();
      },
      { rootMargin: '-35% 0px -55% 0px' },
    );
    window.addEventListener('scroll', onScroll, { passive: true });
    for (const link of navLinksSnapshot()) {
      const el = document.getElementById(link);
      if (el) observer.observe(el);
    }
  }
});

function navLinksSnapshot(): string[] {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-section-link]')).map((a) =>
    (a.getAttribute('href') ?? '').slice(1),
  );
}

onBeforeUnmount(() => {
  window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  window.removeEventListener('resize', onResize);
  window.removeEventListener('scroll', onScroll);
  if (scrollRaf) cancelAnimationFrame(scrollRaf);
  observer?.disconnect();
});
</script>

<template>
  <header class="header">
    <div class="topbar">
      <a class="brand" href="#overview" aria-label="Phantom Harvest">
        <slot name="brand" />
        <span class="brand-name">Phantom Harvest</span>
      </a>

      <LabSelect
        key-label="CROP"
        :items="crops"
        :open="openMenu === 'crop'"
        search-placeholder="Search crops..."
        search-label="Search crops"
        empty-text="No crops match your search."
        @update:open="(v: boolean) => setMenu('crop', v)"
      />
      <LabSelect
        key-label="ZONE"
        :items="zones"
        :open="openMenu === 'zone'"
        :short-name="zoneShortName"
        search-placeholder="Search counties or states..."
        search-label="Search counties or states"
        empty-text="No matches. More regions are coming soon."
        @update:open="(v: boolean) => setMenu('zone', v)"
      />

      <nav class="nav" aria-label="Sections">
        <a
          v-for="link in nav"
          :key="link.id"
          data-section-link
          :href="`#${link.id}`"
          :class="{ active: activeId === link.id }"
          :aria-current="activeId === link.id ? 'true' : undefined"
          >{{ link.label }}</a
        >
      </nav>

      <div class="meta">
        <span class="stamp">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z" />
          </svg>
          {{ updated }}
        </span>
        <button v-if="installEvent" type="button" class="install" @click="install">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
          </svg>
          Install app
        </button>
      </div>

      <button
        ref="burger"
        type="button"
        class="burger"
        aria-label="Open menu"
        aria-haspopup="dialog"
        :aria-expanded="navOpen"
        @click="openNav"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
    </div>

    <div class="subbar">
      <span class="stamp">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z" />
        </svg>
        {{ updated }}
      </span>
      <button v-if="installEvent" type="button" class="install install-small" @click="install">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
        </svg>
        Install app
      </button>
    </div>

    <LabNav :open="navOpen" :links="nav" @close="closeNav" />
  </header>
</template>

<style scoped>
.header {
  position: sticky;
  top: 0;
  z-index: 50;
}

.topbar {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1.25rem;
  border-bottom: 1px solid #2f3260;
}
/* Background on a pseudo element so fixed children are not trapped by backdrop-filter. */
.topbar::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background:
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.014) 0 1px, transparent 1px 3px),
    linear-gradient(180deg, rgba(29, 31, 60, 0.94), rgba(11, 12, 24, 0.9));
  backdrop-filter: blur(12px);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  flex: none;
  color: var(--ink);
  text-decoration: none;
}
.brand-name {
  font-family: var(--font-display);
  font-size: 1.1rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.nav {
  display: flex;
  align-items: center;
  gap: 1.1rem;
  margin-left: auto;
}
.nav a {
  padding: 0.55rem 0;
  border-bottom: 2px solid transparent;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: var(--ink-soft);
  text-decoration: none;
  transition: color 0.15s ease, border-color 0.15s ease;
}
.nav a:hover { color: var(--ink); }
.nav a.active {
  color: #d9f99d;
  border-bottom-color: var(--lab);
  text-shadow: 0 0 8px rgba(132, 204, 22, 0.6);
}

.meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: none;
}
.stamp {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  color: var(--ink-faint);
  white-space: nowrap;
}

.install {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 36px;
  padding: 0.4rem 0.7rem;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.15s ease;
}
.install:hover { border-color: var(--lab); }

.burger {
  display: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-left: auto;
  border-radius: 10px;
  border: 1px solid #34375f;
  background: rgba(23, 25, 48, 0.9);
  color: var(--ink);
  cursor: pointer;
}
.burger:hover { border-color: rgba(132, 204, 22, 0.5); }

.subbar {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.35rem 1.25rem;
  border-bottom: 1px solid rgba(132, 204, 22, 0.25);
  background: linear-gradient(90deg, #142008, #0f1a0b);
}
.subbar .stamp { color: #b5d98a; }
.install-small {
  min-height: 32px;
  background: transparent;
  border-color: rgba(181, 217, 138, 0.5);
  color: #b5d98a;
}

@media (max-width: 1199.98px) {
  .meta { display: none; }
  .subbar { display: flex; }
}

@media (max-width: 1049.98px) {
  .brand-name { display: none; }
}

@media (max-width: 699.98px) {
  .topbar { gap: 0.45rem; padding: 0.55rem 0.75rem; flex-wrap: nowrap; }
  .brand { gap: 0; }
  .nav { display: none; }
  .burger { display: inline-flex; }
}

@media (prefers-reduced-motion: reduce) {
  .nav a, .install { transition: none; }
}
</style>
