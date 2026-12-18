import react from '@vitejs/plugin-react';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const root = dirname(fileURLToPath(import.meta.url));
// GitHub Pages serves the site from /<repo>/. Override with BASE=/ for other hosts.
const base = process.env.BASE ?? '/jonas-bday/';

export default defineConfig({
  root,
  base,
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Bar Cart',
        short_name: 'Bar Cart',
        description: 'Cocktails you can make from what is already in your bar.',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        background_color: '#3d0a17',
        theme_color: '#2a0610',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,woff,otf,ttf}'],
        globIgnores: ['data/**', 'elements/IMG_*', 'elements/vecteezy_*', 'fonts/*Demo*'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // The drink list is needed on every launch: serve it from cache
            // immediately and refresh it in the background.
            urlPattern: ({ url }) => url.pathname.endsWith('/data/drinks.json'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'drinks' },
          },
        ],
      },
    }),
  ],
});
