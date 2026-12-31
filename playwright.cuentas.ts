import { defineConfig } from '@playwright/test'
// Se lanza con `npm run e2e:cuentas`: compila la app apuntando al emulador de Firebase y la prueba con la ventana de Google del emulador.
export default defineConfig({
  testDir: 'e2e/cuentas', workers: 1, timeout: 120_000, expect: { timeout: 20_000 }, reporter: 'list',
  use: { baseURL: 'http://localhost:4174/ruta-c1/', channel: process.env.NAVEGADOR, locale: 'es-ES', serviceWorkers: 'block', viewport: { width: 1280, height: 800 } },
  webServer: { command: 'npx vite build --outDir dist-emulador --emptyOutDir && npx vite preview --outDir dist-emulador --port 4174 --strictPort', url: 'http://localhost:4174/ruta-c1/', timeout: 180_000, env: { VITE_EMULADOR: '1' } },
})
