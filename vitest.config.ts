import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    // Spain is UTC+1/+2: date bugs caused by UTC conversion only show up here.
    env: { TZ: 'Europe/Madrid' },
  },
});
