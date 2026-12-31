import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

// Sin configuración de Firebase no hay cuentas, y nadie tiene por qué descargar su código.
const accounts = !!process.env.VITE_EMULADOR || !/const config: .* = null\s/.test(readFileSync('src/firebase.config.ts', 'utf8'))

export default defineConfig({
  base: '/ruta-c1/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        id: '/ruta-c1/',
        name: 'Ruta C1',
        short_name: 'Ruta C1',
        description: 'Práctica para el C1 Advanced: gramática, Reading, Listening, Writing y Speaking.',
        lang: 'es',
        start_url: '/ruta-c1/',
        scope: '/ruta-c1/',
        display: 'standalone',
        background_color: '#F3F5F4',
        theme_color: '#1F5B4C',
        categories: ['education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Todo menos los audios (src/lib/audio.ts) y las fotos de Speaking, que se guardan al usarlos.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2,webmanifest}'],
        globIgnores: ['photos/**', ...(accounts ? [] : ['assets/cloud-*.js'])],
        runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.includes('/photos/'), handler: 'CacheFirst', options: { cacheName: 'fotos', cacheableResponse: { statuses: [200] } } }],
        navigateFallback: '/ruta-c1/index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3_000_000,
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  test: { include: ['tests/*.test.ts'], environment: 'node' },
})
