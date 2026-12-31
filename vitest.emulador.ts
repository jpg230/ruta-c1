import { defineConfig } from 'vitest/config'
// Se lanza con `npm run emulador` (necesita Java 21).
export default defineConfig({ test: { include: ['tests/emulador/**/*.test.ts'], environment: 'node', testTimeout: 60_000, hookTimeout: 60_000 } })
