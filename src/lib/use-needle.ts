import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import { isSettled, readoutValue, stepSpring, tremble, valueToAngle, type SpringState } from './gauge';

const STEP_MS = 1000 / 60;

/**
 * Needle engine for one gauge.
 *
 * Server render and first client render show the true value, so the static HTML
 * is never a false zero. On mount the needle moves to zero and the gauge marks
 * itself live in the same update (see the html.js rules in AnalogGauge.vue).
 * The first swing starts when 40% of the gauge is visible.
 */
export function useNeedle(value: Ref<number | null>, root: Ref<HTMLElement | null>, replayToken?: Ref<number>) {
  // A null value means "no data": no needle, no swing. The angle rests at zero.
  const targetAngle = () => (value.value === null ? -90 : valueToAngle(value.value));
  const shown = () => (value.value === null ? 0 : Math.round(value.value));
  const angle = ref(targetAngle());
  const display = ref(shown());
  const live = ref(false);
  const settled = ref(true);

  let state: SpringState = { a: targetAngle(), vel: 0 };
  let reduce = false;
  let started = false;
  let visible = false;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let ioVisible: IntersectionObserver | null = null;
  let ioStart: IntersectionObserver | null = null;

  function frame(now: number) {
    raf = 0;
    if (!visible) return;

    const dt = last ? Math.min(now - last, 100) : 0;
    last = now;
    acc += dt;

    if (!settled.value) {
      const target = targetAngle();
      while (acc >= STEP_MS && !settled.value) {
        state = stepSpring(state, target);
        acc -= STEP_MS;
        if (isSettled(state, target)) {
          state = { a: target, vel: 0 };
          settled.value = true;
        }
      }
    } else {
      acc = 0;
    }

    if (settled.value) {
      angle.value = targetAngle() + tremble(now);
      display.value = shown();
    } else {
      angle.value = state.a;
      const r = readoutValue(state.a);
      if (r !== display.value) display.value = r;
    }
    raf = requestAnimationFrame(frame);
  }

  function ensureLoop() {
    if (raf || reduce || !started || !visible || value.value === null) return;
    last = 0;
    acc = 0;
    raf = requestAnimationFrame(frame);
  }

  /** Swing again from zero. Only runs when settled. Returns true when it ran. */
  function replay(): boolean {
    if (reduce || !live.value || !started || !settled.value || value.value === null) return false;
    state = { a: -90, vel: 0 };
    settled.value = false;
    angle.value = -90;
    display.value = 0;
    last = 0;
    acc = 0;
    ensureLoop();
    return true;
  }

  watch(value, () => {
    if (!live.value) return;
    if (reduce || value.value === null) {
      state = { a: targetAngle(), vel: 0 };
      settled.value = true;
      angle.value = targetAngle();
      display.value = shown();
      return;
    }
    state = { a: angle.value, vel: 0 };
    settled.value = false;
    ensureLoop();
  });

  // Time machine: every season change swings the needle again from zero, even when it
  // was still moving and even when the value did not change. Runs after the value
  // watcher above, so when both fire together the swing from zero wins.
  if (replayToken) {
    watch(replayToken, () => {
      if (!live.value) return;
      if (reduce || value.value === null) {
        state = { a: targetAngle(), vel: 0 };
        angle.value = targetAngle();
        display.value = shown();
        settled.value = true;
        return;
      }
      if (!started) return; // not seen yet: it will swing to the new value at first sight
      state = { a: -90, vel: 0 };
      settled.value = false;
      angle.value = -90;
      display.value = 0;
      last = 0;
      acc = 0;
      ensureLoop();
    });
  }

  onMounted(() => {
    reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window) || !root.value) {
      // Final state, no motion.
      live.value = true;
      settled.value = true;
      return;
    }

    // One update: needle to zero and live. Nothing jumps on screen.
    state = { a: -90, vel: 0 };
    angle.value = -90;
    display.value = 0;
    settled.value = false;
    live.value = true;

    ioVisible = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) ensureLoop();
      },
      { threshold: 0 },
    );
    ioStart = new IntersectionObserver(
      (entries) => {
        if (entries[entries.length - 1].isIntersecting && !started) {
          started = true;
          ioStart?.disconnect();
          ensureLoop();
        }
      },
      { threshold: 0.4 },
    );
    ioVisible.observe(root.value);
    ioStart.observe(root.value);
  });

  onBeforeUnmount(() => {
    if (raf) cancelAnimationFrame(raf);
    ioVisible?.disconnect();
    ioStart?.disconnect();
  });

  return { angle, display, live, settled, replay };
}
