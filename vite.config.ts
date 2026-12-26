import { defineConfig } from 'vitest/config'
export default defineConfig({ base: './', worker: { format: 'es' }, build: { target: 'es2022' }, test: { include: ['tests/**/*.test.ts'], testTimeout: 180000, maxWorkers: 4, minWorkers: 1 } })
