import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  base: mode === 'macos' ? './' : '/',
  build: {
    outDir: mode === 'macos' ? '../macos/dist/web' : '../../dist',
    emptyOutDir: true,
  },
  plugins: [
    react(),
    mode !== 'macos' && VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeManifestIcons: false,
      manifest: {
        id: './',
        name: 'Linky',
        short_name: 'Linky',
        description: 'Map your relatives, friends, and acquaintances.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#172554',
        background_color: '#ffffff',
        icons: [
          { src: 'icons/linky-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/linky-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/linky-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        clientsClaim: true,
        globPatterns: ['**/*.{html,js,css,png,svg,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
}));
