import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: {
      // rrweb is an optional peer dependency for DOM session replay.
      // It is not installed in CI/test environments — alias it to a no-op stub
      // so Vite's import-analysis plugin doesn't fail at transform time.
      rrweb: path.resolve(__dirname, 'src/test/__mocks__/rrweb.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
  },
})
