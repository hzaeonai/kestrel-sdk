import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vue()],
  resolve: { dedupe: ['vue'] },
  build: {
    lib: {
      entry: { element: 'src/element.ts', react: 'src/react.tsx' },
      formats: ['es'],
      cssFileName: 'style',
    },
    rollupOptions: {
      external: ['react', 'react/jsx-runtime'],
      output: { banner: (chunk) => chunk.name === 'react' ? '"use client";' : '' },
      onwarn(warning, warn) {
        if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') warn(warning);
      },
    },
  },
});
