import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import packageJson from './package.json' with { type: 'json' }

// Chemin de publication sur GitHub Pages : https://<compte>.github.io/ascent-island/
const base = '/ascent-island/'

// Ce qu'apporte cette version, en une phrase pour Victor : la dernière ligne du fichier.
const news = readFileSync(new URL('.github/mise-a-jour.txt', import.meta.url), 'utf8').trim().split('\n').at(-1)!.trim()

export default defineConfig({
  base,
  define: {
    __NEWS__: JSON.stringify(news),
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  plugins: [
    react(),
    // Lu par l'appli déjà ouverte pour annoncer la suite ; volontairement hors du cache du service worker.
    { name: 'version-json', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ news }) }) } },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: base,
        name: 'Ascent',
        short_name: 'Ascent',
        description: "L'île vivante de tes habitudes, tâches et objectifs.",
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#0f1c2e',
        theme_color: '#0f1c2e',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  build: {
    // Three.js pèse à lui seul environ 700 ko : l'appli entière tient en un fichier mis en cache par le service worker.
    chunkSizeWarningLimit: 1400,
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      // La couverture vise la logique métier, qui doit rester entièrement testée.
      include: [
        'src/engine/**',
        // Synchro : la logique pure (fusion, actions de l'agent, orchestration) et le protocole de l'agent.
        'src/sync/{merge,applyActions,syncIsland,controller}.ts',
        'supabase/functions/_shared/**',
      ],
      exclude: ['**/*.test.ts', '**/index.ts'],
      thresholds: { lines: 95, branches: 85 },
    },
  },
})
