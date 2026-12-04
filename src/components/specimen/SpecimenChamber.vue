<script setup lang="ts">
import type { Color, Material, Mesh, Object3D } from 'three';
import { onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { healthFactor } from '../../lib/replay';
import { store } from '../../lib/season-store';

// The crop under study: a corn ear in a glass jar on a pedestal. Decorative.
// three.js and the 6.4 MB model load only after mount, and this component is only
// hydrated from 1150px (client:media), so narrow screens never download them.

const uid = useId();
const glassFill = `glass-fill-${uid}`;
const pedBody = `ped-body-${uid}`;
const pedGlow = `ped-glow-${uid}`;

const canvas = ref<HTMLCanvasElement | null>(null);
const status = ref('Loading specimen...');

// Health of the selected season. Applied now if the model is loaded, or on load.
let pendingHealth = store.season.specimenHealth;
let applyHealth: ((health: number) => void) | null = null;
let cleanup: (() => void) | null = null;
let disposed = false;

watch(
  () => store.season.specimenHealth,
  (h) => {
    pendingHealth = h;
    applyHealth?.(h);
  },
);

async function start() {
  let renderer: import('three').WebGLRenderer | null = null;
  try {
    const THREE = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    if (disposed || !canvas.value) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    renderer = new THREE.WebGLRenderer({ canvas: canvas.value, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(250, 400, false);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 250 / 400, 0.1, 100);
    camera.position.set(0, 0, 10.5);
    camera.lookAt(0, 0, 0);

    // The reference was built with three r128 and its legacy lighting. Current three uses
    // physical units, so every intensity is multiplied by pi and the point lights use decay 1.
    const PI = Math.PI;
    scene.add(new THREE.AmbientLight(0x8890ff, 0.7 * PI));
    const sun = new THREE.DirectionalLight(0xffffff, 1.3 * PI);
    sun.position.set(3, 5, 6);
    scene.add(sun);
    const lime = new THREE.PointLight(0x84cc16, 1.1 * PI, 22, 1);
    lime.position.set(-3, -1, 5);
    scene.add(lime);
    const glow = new THREE.PointLight(0xa3e635, 1.8 * PI, 10, 1);
    glow.position.set(0, -4.2, 1.5);
    scene.add(glow);

    const gltf = await new GLTFLoader().loadAsync('/assets/corn.glb');
    if (disposed) {
      renderer.dispose();
      return;
    }

    // Center on the bounding box and scale to a height of 4.4, inside a pivot group.
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const scale = 4.4 / size.y;
    model.scale.setScalar(scale);
    model.position.copy(center).multiplyScalar(-scale);
    const pivot = new THREE.Group();
    pivot.add(model);
    scene.add(pivot);

    // Remember each material's original color once.
    const originals = new Map<Material & { color: Color }, Color>();
    model.traverse((o: Object3D) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats as (Material & { color?: Color })[]) {
        if (m.color && !originals.has(m as Material & { color: Color })) {
          originals.set(m as Material & { color: Color }, m.color.clone());
        }
      }
    });

    const brown = new THREE.Color(0x7a5a2e);
    const draw = () => renderer!.render(scene, camera);

    applyHealth = (health: number) => {
      const f = healthFactor(health);
      originals.forEach((orig, m) => m.color.copy(orig).lerp(brown, f));
      if (reduce) draw(); // no loop under reduced motion: render again only when the health changes
    };
    applyHealth(pendingHealth);

    // Fixed 1/60 s steps, so a 120 Hz screen does not run the motion twice as fast.
    const STEP = 1000 / 60;
    let t = 0;
    let acc = 0;
    let last = 0;
    let raf = 0;

    const frame = (now: number) => {
      raf = 0;
      if (disposed || document.hidden) return;
      const dt = last ? Math.min(now - last, 100) : 0;
      last = now;
      acc += dt;
      while (acc >= STEP) {
        t += 0.007;
        acc -= STEP;
      }
      pivot.rotation.y = t;
      pivot.position.y = Math.sin(t) * 1.3 * 0.1;
      draw();
      raf = requestAnimationFrame(frame);
    };
    const startLoop = () => {
      if (raf || disposed || reduce) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else startLoop();
    };

    draw();
    status.value = '';
    if (!reduce) {
      document.addEventListener('visibilitychange', onVisibility);
      startLoop();
    }

    cleanup = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      document.removeEventListener('visibilitychange', onVisibility);
      model.traverse((o: Object3D) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          for (const v of Object.values(m)) {
            if (v && typeof v === 'object' && (v as { isTexture?: boolean }).isTexture) (v as { dispose(): void }).dispose();
          }
          m.dispose();
        }
      });
      renderer?.dispose();
    };
  } catch {
    // No WebGL, a failed import or a missing file: say so, and leave the rest of the page alone.
    renderer?.dispose();
    status.value = 'Could not load the 3D specimen.';
  }
}

onMounted(() => {
  void start();
});

onBeforeUnmount(() => {
  disposed = true;
  applyHealth = null;
  cleanup?.();
});
</script>

<template>
  <div class="specimen-chamber" aria-hidden="true">
    <div class="jar">
      <div class="beam"></div>
      <canvas ref="canvas" class="gl"></canvas>
      <div class="scan"><i class="trail"></i></div>

      <svg class="glass" viewBox="0 0 250 400" preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient :id="glassFill" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#c7d2fe" stop-opacity="0.13" />
            <stop offset="0.18" stop-color="#c7d2fe" stop-opacity="0.02" />
            <stop offset="0.78" stop-color="#c7d2fe" stop-opacity="0.02" />
            <stop offset="1" stop-color="#c7d2fe" stop-opacity="0.11" />
          </linearGradient>
        </defs>
        <path d="M14 398 V58 Q14 8 64 8 H186 Q236 8 236 58 V398" :fill="`url(#${glassFill})`" stroke="rgba(199,210,254,.38)" stroke-width="1.6" />
        <rect x="30" y="52" width="7" height="300" rx="3.5" fill="#fff" opacity="0.09" />
        <rect x="43" y="70" width="3" height="200" rx="1.5" fill="#fff" opacity="0.06" />
        <path d="M60 8 H190" stroke="rgba(199,210,254,.55)" stroke-width="3" stroke-linecap="round" fill="none" />
        <g stroke="rgba(199,210,254,.4)">
          <path d="M222 80 H232" />
          <path d="M222 200 H232" />
          <path d="M222 320 H232" />
        </g>
        <g stroke="rgba(199,210,254,.3)">
          <path d="M226 140 H232" />
          <path d="M226 260 H232" />
        </g>
        <g font-family="ui-monospace, 'SF Mono', Menlo, Consolas, monospace" font-size="7" fill="rgba(199,210,254,.45)">
          <text x="204" y="83">80</text>
          <text x="204" y="203">40</text>
          <text x="208" y="323">0</text>
        </g>
      </svg>

      <p v-if="status" class="status">{{ status }}</p>
    </div>

    <svg class="pedestal" viewBox="0 0 320 92" width="320" height="92" focusable="false">
      <defs>
        <linearGradient :id="pedBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3a3d66" />
          <stop offset="1" stop-color="#14152a" />
        </linearGradient>
        <radialGradient :id="pedGlow">
          <stop offset="0" stop-color="#84cc16" stop-opacity="0.55" />
          <stop offset="1" stop-color="#84cc16" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="160" cy="84" rx="150" ry="8" fill="rgba(0,0,0,.55)" />
      <path d="M38 30 H282 L302 72 Q160 92 18 72 Z" :fill="`url(#${pedBody})`" stroke="#2b2e55" />
      <ellipse cx="160" cy="30" rx="122" ry="15" fill="#1f213d" stroke="#4b4f7a" />
      <ellipse cx="160" cy="30" rx="110" ry="12" :fill="`url(#${pedGlow})`" />
      <ellipse class="ring" cx="160" cy="30" rx="96" ry="10" fill="none" stroke="#a3e635" stroke-width="2.5" style="filter: drop-shadow(0 0 4px #84cc16)" />
      <ellipse cx="160" cy="30" rx="60" ry="6" fill="none" stroke="rgba(163,230,53,.35)" stroke-width="1" />
      <circle cx="70" cy="58" r="2.2" fill="#84cc16" />
      <circle cx="80" cy="59" r="2.2" fill="#84cc16" opacity="0.5" />
      <circle cx="90" cy="60" r="2.2" fill="#84cc16" opacity="0.25" />
      <text x="236" y="62" font-family="ui-monospace, 'SF Mono', Menlo, Consolas, monospace" font-size="8" fill="#6d72a0" letter-spacing="1.5">PH-01</text>
    </svg>
  </div>
</template>

<style scoped>
.specimen-chamber {
  width: 250px;
  margin: 0 auto;
}

.jar {
  position: relative;
  width: 250px;
  height: 400px;
}

/* Bottom to top: beam, canvas, scan line, glass, status text. */
.beam {
  position: absolute;
  left: 50%;
  bottom: -6px;
  z-index: 0;
  width: 210px;
  height: 96%;
  transform: translateX(-50%);
  pointer-events: none;
  background: linear-gradient(to top, rgba(132, 204, 22, 0.38), rgba(132, 204, 22, 0.08) 55%, transparent 85%);
  clip-path: polygon(36% 100%, 64% 100%, 92% 0, 8% 0);
  filter: blur(5px);
  animation: beam 3.2s ease-in-out infinite;
}
@keyframes beam {
  0%,
  100% { opacity: 1; }
  50% { opacity: 0.6; }
}

.gl {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 250px;
  height: 400px;
}

.scan {
  position: absolute;
  left: 6%;
  right: 6%;
  top: 12%;
  z-index: 2;
  height: 2px;
  pointer-events: none;
  background: #bef264;
  box-shadow: 0 0 10px #84cc16, 0 0 22px rgba(132, 204, 22, 0.7);
  animation: scan 4.5s ease-in-out infinite alternate;
}
.trail {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(100% + 2px);
  height: 34px;
  background: linear-gradient(to top, rgba(132, 204, 22, 0.16), transparent);
}
@keyframes scan {
  from { top: 12%; }
  to { top: 86%; }
}

.glass {
  position: absolute;
  inset: 0;
  z-index: 3;
  width: 250px;
  height: 400px;
  overflow: visible;
  pointer-events: none;
}

.status {
  position: absolute;
  top: 45%;
  right: 0;
  left: 0;
  z-index: 4;
  margin: 0;
  text-align: center;
  font-family: var(--font-mono);
  font-size: 0.66rem;
  color: var(--ink-faint);
}

.pedestal {
  display: block;
  width: 320px;
  height: 92px;
  margin: -26px 0 0 -35px;
  overflow: visible;
}
.ring {
  animation: ring 2.6s ease-in-out infinite;
}
@keyframes ring {
  0%,
  100% { opacity: 1; }
  50% { opacity: 0.45; }
}

@media (prefers-reduced-motion: reduce) {
  .beam,
  .ring {
    animation: none;
  }
  .scan {
    display: none;
  }
}
</style>
