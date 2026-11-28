import { defineConfig } from 'vite';

// base './' — обязательно для itch.io (относительные пути в iframe)
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
  server: {
    port: 5173,
  },
});
