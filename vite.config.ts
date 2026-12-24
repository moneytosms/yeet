import { defineConfig } from 'vitest/config'

export default defineConfig({
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  // Several copies of the repo are often tested at once on one machine.
  test: { include: ['tests/**/*.test.ts'], maxWorkers: 4, testTimeout: 180_000 },
})
