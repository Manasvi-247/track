import { defineConfig } from 'vitest/config'
import path from 'node:path'

// Domain logic is plain TypeScript, so the tests need nothing from Next —
// only the path alias.
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(process.cwd(), './src') },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
