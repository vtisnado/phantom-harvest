<script setup lang="ts">
import { onMounted, ref } from 'vue';

// Design preview only: nothing is sent and the email is not stored anywhere.
const email = ref('');
const thrown = ref(false);
// The button stays disabled until the page is hydrated, so a native form
// submit (which would put the email in a URL) can never happen without scripts.
const ready = ref(false);

onMounted(() => {
  ready.value = true;
});

function onSubmit() {
  // The browser has already checked `required` and `type="email"`.
  thrown.value = true;
}
</script>

<template>
  <div class="panel">
    <h2>🔔 Stay on top of this field</h2>
    <p class="lead">
      Get an email the moment risk changes for your crop, plus an optional weekly summary so you never have to
      remember to check back.
    </p>

    <form class="form" @submit.prevent="onSubmit">
      <input
        v-model="email"
        class="email"
        type="email"
        required
        autocomplete="email"
        placeholder="you@example.com"
        aria-label="Email address"
      />
      <button class="lever" :class="{ thrown }" type="submit" :disabled="!ready">
        <svg class="knife" viewBox="0 0 90 56" width="46" height="29" aria-hidden="true" focusable="false">
          <rect x="6" y="42" width="78" height="10" rx="3" fill="#365314" />
          <rect x="57" y="32" width="6" height="12" rx="1" fill="#1a2e05" />
          <rect x="67" y="32" width="6" height="12" rx="1" fill="#1a2e05" />
          <circle cx="20" cy="40" r="5.5" fill="#1a2e05" />
          <g class="handle">
            <rect x="20" y="37.5" width="52" height="5" rx="2.5" fill="#0b0c18" />
            <rect x="68" y="31" width="18" height="17" rx="4" fill="#e11d48" />
          </g>
          <path
            class="spark"
            d="M64 28l4-9 2 7 7-5-3 8 8 0-7 4"
            fill="#fde047"
            stroke="#0b0c18"
            stroke-width="1.5"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        </svg>
        <span>{{ thrown ? "It's alive ✓" : 'Notify me' }}</span>
      </button>
    </form>

    <div class="live" aria-live="polite">
      <p v-if="thrown" class="note">You're set. Design preview only: no email is sent yet.</p>
    </div>

    <div class="opts">
      <label><input type="checkbox" checked /> Alert me when risk level changes</label>
      <label><input type="checkbox" checked /> Weekly summary every Monday</label>
    </div>
  </div>
</template>

<style scoped>
.panel {
  padding: 1.4rem;
  border: 1px solid #33451b;
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(132, 204, 22, 0.1), var(--card) 55%);
  box-shadow: var(--shadow);
}
h2 {
  margin: 0 0 0.3rem;
  font-size: 1.15rem;
}
.lead {
  max-width: 34rem;
  margin: 0 0 1rem;
  font-size: 0.9rem;
  color: var(--ink-soft);
}

.form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.email {
  flex: 1;
  min-width: 13rem;
  padding: 0.6rem 0.8rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg-soft);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: 0.9rem;
}
.email::placeholder {
  color: var(--ink-soft);
}
.email:focus,
.email:focus-visible {
  border-color: var(--lab);
  outline: none;
}

.lever {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-height: 40px;
  padding: 0.3rem 1.15rem 0.3rem 0.55rem;
  border: 0;
  border-radius: 8px;
  background: var(--lab);
  color: #0b0c18;
  font-family: var(--font-ui);
  font-size: 0.92rem;
  font-weight: 800;
  cursor: pointer;
  transition: box-shadow 0.15s ease, filter 0.15s ease;
}
.lever:hover:not(:disabled) {
  box-shadow: 0 0 20px rgba(132, 204, 22, 0.6);
  filter: brightness(1.06);
}
.lever:active:not(:disabled) {
  transform: translateY(1px);
}
.lever:disabled {
  cursor: default;
}
/* The thrown glow must win over the hover glow, so it stays while the pointer rests on the button. */
.lever.thrown,
.lever.thrown:hover:not(:disabled) {
  box-shadow: 0 0 24px rgba(132, 204, 22, 0.75);
}

.knife {
  flex: none;
  overflow: visible;
}
.handle {
  transform: rotate(-58deg);
  transform-box: view-box;
  transform-origin: 20px 40px;
  transition: transform 0.45s cubic-bezier(0.5, 1.9, 0.5, 1);
}
.lever:hover:not(.thrown):not(:disabled) .handle {
  transform: rotate(-40deg);
}
.lever.thrown .handle {
  transform: rotate(0deg);
}

.spark {
  opacity: 0;
}
.lever.thrown .spark {
  animation: flash 0.5s linear 3 forwards;
}
/* A hard on/off flash: on for the first half, off for the second. */
@keyframes flash {
  0% { opacity: 1; }
  49.9% { opacity: 1; }
  50% { opacity: 0; }
  100% { opacity: 0; }
}

.live {
  min-height: 0;
}
.note {
  margin: 0.8rem 0 0;
  font-size: 0.78rem;
  /* --ink-soft instead of --ink-faint: --ink-faint measured 4.37:1 on the lime-tinted corner of the panel gradient. */
  color: var(--ink-soft);
}

.opts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  margin-top: 0.8rem;
  font-size: 0.85rem;
  color: var(--ink-soft);
}
.opts label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 24px;
}
.opts input {
  margin: 0;
  accent-color: var(--lab);
}

@media (prefers-reduced-motion: reduce) {
  .handle,
  .lever {
    transition: none;
  }
  .lever.thrown .spark {
    animation: none;
    opacity: 0;
  }
}
</style>
