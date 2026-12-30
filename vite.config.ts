import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  root: 'web',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5280,
    strictPort: true,
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.API_PUERTO ?? 8880}`, changeOrigin: false } },
  },
  build: { outDir: '../dist', emptyOutDir: true },
  test: { root: '.', include: ['tests/**/*.test.ts'], testTimeout: 20000 },
});
