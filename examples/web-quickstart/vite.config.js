import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const backend = new URL(process.env.KESTREL_EXAMPLE_ORIGIN || 'http://127.0.0.1:8080').origin;

export default defineConfig({
  plugins: [svelte()],
  server: {
    proxy: {
      '/kestrel': backend,
      '/api/confirmation': backend,
    },
  },
  optimizeDeps: { include: ['@hzaeonai/kestrel-web/element', '@hzaeonai/kestrel-web/svelte'] },
});
