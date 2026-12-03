import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';

// Static output deploys to Cloudflare Pages with no adapter.
export default defineConfig({
  output: 'static',
  integrations: [vue()],
  vite: { plugins: [tailwindcss()] },
});
