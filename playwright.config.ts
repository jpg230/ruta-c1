import { defineConfig } from '@playwright/test'

// Usa el navegador de Playwright o, con NAVEGADOR=msedge / chrome, uno ya instalado.
// Con URL_APP se prueba la dirección publicada en lugar de la copia local.
const channel = process.env.NAVEGADOR
const remote = process.env.URL_APP
export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'cuentas/**',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: { baseURL: remote ?? 'http://localhost:4173/ruta-c1/', channel, locale: 'es-ES', trace: 'retain-on-failure', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
  projects: [
    { name: 'movil', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: 'ordenador', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: remote ? undefined : { command: 'npm run preview', url: 'http://localhost:4173/ruta-c1/', reuseExistingServer: true },
})
