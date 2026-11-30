/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { jevApiPlugin } from './server/jevPlugin.ts';

/**
 * Production-only Content-Security-Policy. Dev needs Vite's inline HMR
 * preamble, so the policy is injected at build time only.
 * - jsdelivr: ONNX Runtime Web wasm used by Transformers.js
 * - huggingface / hf.co: model weights (MiniLM, WebLLM)
 * - raw.githubusercontent.com: WebLLM model libraries (wasm)
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net https://raw.githubusercontent.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function cspPlugin(): Plugin {
  return {
    name: 'nutriverse-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<!-- CSP -->', `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // Relative base so the static build works on GitHub Pages sub-paths too.
    base: env.BASE_PATH || './',
    plugins: [
      react(),
      cspPlugin(),
      jevApiPlugin({ apiKey: env.TYPESAFE_API_KEY, model: env.TYPESAFE_MODEL }),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
        manifest: {
          name: 'NutriVerse — ask your body, watch the foods answer',
          short_name: 'NutriVerse',
          description:
            'A visual, on-device-AI food & wellness explorer for the Indian plate. Education, not diagnosis.',
          theme_color: '#05070d',
          background_color: '#05070d',
          display: 'standalone',
          orientation: 'any',
          start_url: '.',
          scope: '.',
          categories: ['health', 'food', 'education'],
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          // App shell + dataset chunk + small food photos are precached and
          // versioned by content hash; bigger photos are cached on first view.
          globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}', 'assets/foods/*-192.webp'],
          globIgnores: ['**/webllm*.js'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.includes('/assets/foods/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'food-photos',
                expiration: { maxEntries: 700, maxAgeSeconds: 60 * 60 * 24 * 90 },
              },
            },
            {
              urlPattern: ({ url }) => url.pathname.includes('webllm') && url.pathname.endsWith('.js'),
              handler: 'CacheFirst',
              options: { cacheName: 'webllm-runtime', expiration: { maxEntries: 4 } },
            },
          ],
        },
      }),
    ],
    worker: { format: 'es' },
    // Only the opt-in, lazily imported WebLLM runtime (~6 MB) exceeds the default limit.
    build: { target: 'es2022', chunkSizeWarningLimit: 6500 },
    test: {
      environment: 'jsdom',
      globals: false,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'],
      css: false,
      testTimeout: 20000,
    },
  };
});
