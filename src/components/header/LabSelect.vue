<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import type { SelectItem } from '../../data/shell-content';
import { filterOptions } from '../../lib/filter-options';

const props = defineProps<{
  /** Small mono key, e.g. "CROP". */
  keyLabel: string;
  items: SelectItem[];
  open: boolean;
  searchPlaceholder: string;
  searchLabel: string;
  emptyText: string;
  /** Optional shorter value shown below 700px. */
  shortName?: string;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'select', item: SelectItem): void;
}>();

const uid = useId();
const menuId = `menu-${uid}`;
const listId = `list-${uid}`;
const optionId = (id: string) => `opt-${uid}-${id}`;

const root = ref<HTMLElement | null>(null);
const btn = ref<HTMLButtonElement | null>(null);
const search = ref<HTMLInputElement | null>(null);
const listEl = ref<HTMLElement | null>(null);
const query = ref('');
const activeId = ref<string | null>(null);
const menuStyle = ref<Record<string, string>>({});

const live = computed(() => props.items.find((i) => i.status === 'live') ?? props.items[0]);
const filtered = computed(() => filterOptions(props.items, query.value));
const enabled = computed(() => filtered.value.filter((i) => i.status === 'live'));

function setOpen(value: boolean) {
  emit('update:open', value);
}

function toggle() {
  setOpen(!props.open);
}

function closeAndFocus() {
  setOpen(false);
  nextTick(() => btn.value?.focus());
}

function choose(item: SelectItem) {
  if (item.status !== 'live') return; // Coming soon items are never selectable.
  emit('select', item);
  closeAndFocus();
}

function move(delta: 1 | -1) {
  const list = enabled.value;
  if (list.length === 0) {
    activeId.value = null;
    return;
  }
  const idx = list.findIndex((i) => i.id === activeId.value);
  const next = idx === -1 ? (delta === 1 ? 0 : list.length - 1) : (idx + delta + list.length) % list.length;
  activeId.value = list[next].id;
}

function onSearchKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    move(1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    move(-1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const item = enabled.value.find((i) => i.id === activeId.value);
    if (item) choose(item);
  }
}

function onButtonKeydown(e: KeyboardEvent) {
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !props.open) {
    e.preventDefault();
    setOpen(true);
  }
}

function onRootKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) {
    e.stopPropagation();
    closeAndFocus();
  }
}

function onFocusOut(e: FocusEvent) {
  const next = e.relatedTarget as Node | null;
  if (props.open && next && root.value && !root.value.contains(next)) setOpen(false);
}

function onDocPointerDown(e: PointerEvent) {
  if (props.open && root.value && !root.value.contains(e.target as Node)) setOpen(false);
}

// Below 700px the menu is fixed, full width minus .75rem each side, under the button.
function placeMenu() {
  if (!props.open || !btn.value) return;
  if (window.innerWidth < 700) {
    const bottom = btn.value.getBoundingClientRect().bottom;
    menuStyle.value = {
      position: 'fixed',
      left: '.75rem',
      right: '.75rem',
      top: `${bottom + 8}px`,
      maxHeight: '60vh',
      minWidth: '0',
    };
  } else {
    menuStyle.value = {};
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      query.value = '';
      activeId.value = live.value?.id ?? null;
      placeMenu();
      await nextTick();
      search.value?.focus();
    }
  },
);

watch(filtered, () => {
  if (!enabled.value.some((i) => i.id === activeId.value)) {
    activeId.value = enabled.value[0]?.id ?? null;
  }
});

watch(activeId, async (id) => {
  if (!id) return;
  await nextTick();
  document.getElementById(optionId(id))?.scrollIntoView({ block: 'nearest' });
});

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown);
  window.addEventListener('resize', placeMenu);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown);
  window.removeEventListener('resize', placeMenu);
});

void listEl;
</script>

<template>
  <div ref="root" class="select" @keydown="onRootKeydown" @focusout="onFocusOut">
    <button
      ref="btn"
      type="button"
      class="btn"
      :class="{ 'is-open': open }"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      @click="toggle"
      @keydown="onButtonKeydown"
    >
      <span class="kv">
        <span class="key">{{ keyLabel }}</span>
        <span class="val">
          <template v-if="shortName">
            <span class="val-full">{{ live.emoji }} {{ live.name }}</span>
            <span class="val-short">{{ live.emoji }} {{ shortName }}</span>
          </template>
          <template v-else>{{ live.emoji }} {{ live.name }}</template>
        </span>
      </span>
      <svg class="chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>

    <div v-if="open" :id="menuId" class="menu" :style="menuStyle">
      <input
        ref="search"
        v-model="query"
        class="search"
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded="true"
        :aria-controls="listId"
        :aria-activedescendant="activeId ? optionId(activeId) : undefined"
        :aria-label="searchLabel"
        :placeholder="searchPlaceholder"
        autocomplete="off"
        @keydown="onSearchKeydown"
      />
      <ul :id="listId" ref="listEl" class="list" role="listbox" :aria-label="searchLabel.replace(/^Search /, '')">
        <li
          v-for="item in filtered"
          :id="optionId(item.id)"
          :key="item.id"
          role="option"
          class="item"
          :class="{ soon: item.status === 'soon', active: item.id === activeId }"
          :aria-selected="item.status === 'live'"
          :aria-disabled="item.status === 'soon'"
          @click="choose(item)"
          @mousemove="item.status === 'live' && (activeId = item.id)"
        >
          <span class="emoji" aria-hidden="true">{{ item.emoji }}</span>
          <span class="name">{{ item.name }}</span>
          <span class="pill" :class="item.status === 'live' ? 'pill-live' : 'pill-soon'">
            {{ item.status === 'live' ? 'Live' : 'Coming soon' }}
          </span>
        </li>
      </ul>
      <p v-if="filtered.length === 0" class="empty" role="status">{{ emptyText }}</p>
    </div>
  </div>
</template>

<style scoped>
.select { position: relative; }

.btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 40px;
  padding: 0.32rem 0.55rem 0.32rem 0.6rem;
  border-radius: 9px;
  border: 1px solid #34375f;
  background: linear-gradient(180deg, #1c1e3a, #111226);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), inset 0 -2px 0 rgba(0, 0, 0, 0.45);
  color: var(--ink);
  font-family: var(--font-ui);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease;
}
.btn:hover,
.btn.is-open { border-color: rgba(132, 204, 22, 0.5); }

.kv { display: flex; flex-direction: column; gap: 1px; line-height: 1.2; }
.key {
  font-family: var(--font-mono);
  font-size: 0.5rem;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--lab);
}
.val { font-size: 0.82rem; font-weight: 600; white-space: nowrap; }
.val-short { display: none; }

.chev {
  flex: none;
  color: var(--ink-faint);
  transition: transform 0.15s ease, color 0.15s ease;
}
.btn:hover .chev,
.btn.is-open .chev { color: var(--lab); }
.btn.is-open .chev { transform: rotate(180deg); }

.menu {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 60;
  min-width: 16rem;
  max-height: 20rem;
  overflow-y: auto;
  padding: 0.4rem;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--card-hi);
  box-shadow: var(--shadow);
}

.search {
  position: sticky;
  top: 0;
  z-index: 1;
  box-sizing: border-box;
  width: 100%;
  margin: 0 0 0.35rem;
  padding: 0.5rem 0.65rem;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--bg-soft);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: 0.85rem;
}
.search::placeholder { color: var(--ink-soft); }

.list { margin: 0; padding: 0; list-style: none; }
.item {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 40px;
  padding: 0.4rem 0.55rem;
  border-radius: 8px;
  font-size: 0.85rem;
  cursor: pointer;
}
.item.active { background: rgba(132, 204, 22, 0.12); }
.item.soon { opacity: 0.6; cursor: not-allowed; }
.item.soon.active { background: transparent; }
.name { flex: 1; min-width: 0; font-weight: 500; }

.pill {
  flex: none;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 0.6rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.pill-live { color: var(--teal); background: var(--teal-dim); }
.pill-soon { color: var(--ink-faint); background: var(--bg-soft); }

.empty { margin: 0; padding: 0.75rem 0.55rem; color: var(--ink-soft); font-size: 0.85rem; }

@media (max-width: 699.98px) {
  .val-full { display: none; }
  .val-short { display: inline; }
}
</style>
