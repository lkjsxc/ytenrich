import { defineConfig } from 'vitest/config';

export default defineConfig({ define: { __FIREFOX__: 'false', __BUILD__: JSON.stringify({ commit: 'test', date: '' }) }, test: { maxWorkers: 4, environment: 'happy-dom', include: ['tests/**/*.test.ts'] } });
