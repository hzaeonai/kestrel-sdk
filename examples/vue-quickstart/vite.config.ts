import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Keep `/kestrel` and `/api` same-origin with the page. During development Vite
// forwards them to the Kestrel server / your login endpoint. Change the target
// to match your deployment (the example assumes http://localhost:8080), or
// remove the proxy when both are served from the same origin in production.
export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/kestrel': 'http://localhost:8080',
      '/api': 'http://localhost:8080',
    },
  },
});
