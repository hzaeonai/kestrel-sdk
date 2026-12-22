import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Use the same origin for Kestrel and the protected login during development.
const backend = process.env.KESTREL_EXAMPLE_ORIGIN || 'http://127.0.0.1:8080';
export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/kestrel': backend,
      '/api': backend,
    },
  },
});
