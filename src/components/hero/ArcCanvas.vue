<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { boltDisplacement, buildBolt, type Pt } from '../../lib/lightning';
import { store } from '../../lib/season-store';

// Electric arcs from each input electrode to the gauge hub.
// Lives inside the chamber (its parent). Finds electrodes with [data-electrode]
// and the hub with [data-hub].

interface Source extends Pt {
  color: string;
}

const canvas = ref<HTMLCanvasElement | null>(null);
let host: HTMLElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let timer = 0;
let ro: ResizeObserver | null = null;
let io: IntersectionObserver | null = null;
let visible = false;
let reduce = false;
let w = 0;
let h = 0;

function rgba(color: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Electrode centers and the hub, in canvas coordinates. */
function layout(): { sources: Source[]; hub: Pt } | null {
  if (!host) return null;
  const hostRect = host.getBoundingClientRect();
  const ox = hostRect.left + host.clientLeft;
  const oy = hostRect.top + host.clientTop;
  const hubEl = host.querySelector('[data-hub]');
  if (!hubEl) return null;
  const hb = hubEl.getBoundingClientRect();
  // The hub circle sits at (100,100) in a 200 x 110 viewBox.
  const hub = { x: hb.left - ox + hb.width / 2, y: hb.top - oy + (hb.height * 100) / 110 };
  const sources = Array.from(host.querySelectorAll<HTMLElement>('[data-electrode]:not([data-dim])')).map((el) => {
    const r = el.getBoundingClientRect();
    return {
      x: r.left - ox + r.width / 2,
      y: r.top - oy + r.height / 2,
      color: getComputedStyle(el).getPropertyValue('--c').trim(),
    };
  });
  return { sources, hub };
}

function strokePath(pts: Pt[], style: string, width: number, blur: number, glow: string) {
  if (!ctx) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.shadowColor = glow;
  ctx.shadowBlur = blur;
  ctx.stroke();
}

function draw() {
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  const L = layout();
  if (!L) return;
  const surging = performance.now() < store.surgeUntil;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const s of L.sources) {
    if (!surging && Math.random() < 0.2) continue; // flicker
    const bolts = surging ? 2 : 1;
    for (let k = 0; k < bolts; k++) {
      const pts = buildBolt(s, L.hub, {
        displacement: boltDisplacement(s, L.hub, surging),
        floorY: L.hub.y,
        rng: Math.random,
      });
      strokePath(pts, rgba(s.color, 0.85), surging ? 3.6 : 2.4, surging ? 28 : 16, s.color);
      strokePath(pts, 'rgba(255,255,255,.9)', surging ? 1.2 : 0.8, 0, 'transparent');
    }
  }
}

/** Reduced motion: straight static lines. */
function drawStatic() {
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  const L = layout();
  if (!L) return;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const s of L.sources) {
    const pts = [s, L.hub];
    strokePath(pts, rgba(s.color, 0.85), 2.4, 16, s.color);
    strokePath(pts, 'rgba(255,255,255,.9)', 0.8, 0, 'transparent');
  }
}

function resize() {
  if (!host || !canvas.value || !ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  w = host.clientWidth;
  h = host.clientHeight;
  canvas.value.width = Math.round(w * dpr);
  canvas.value.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (reduce) drawStatic();
  else draw();
}

function start() {
  if (timer || reduce || !visible || document.hidden) return;
  timer = window.setInterval(draw, 85);
}

function stop() {
  if (timer) window.clearInterval(timer);
  timer = 0;
}

function onVisibility() {
  if (document.hidden) stop();
  else start();
}

onMounted(() => {
  const el = canvas.value;
  if (!el || !el.parentElement) return;
  host = el.parentElement;
  ctx = el.getContext('2d');
  if (!ctx) return; // no canvas support: the numbers and text still show everything
  reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  if (!reduce && 'IntersectionObserver' in window) {
    io = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(host);
    document.addEventListener('visibilitychange', onVisibility);
  }
});

onBeforeUnmount(() => {
  stop();
  ro?.disconnect();
  io?.disconnect();
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<template>
  <canvas ref="canvas" class="arcs" aria-hidden="true"></canvas>
</template>

<style scoped>
.arcs {
  position: absolute;
  inset: 0;
  z-index: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
