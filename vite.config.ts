/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';
import { galleryPages } from './vite/galleryPages';

/**
 * BASE_PATH lets the same build run at a domain root ("/") or under a
 * GitHub Pages repository subpath ("/<repo>/"). It must start and end with "/".
 */
function resolveBase(): string {
  const raw = process.env.BASE_PATH?.trim();
  if (!raw) return '/';
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

export default defineConfig({
  base: resolveBase(),
  plugins: [react(), tailwindcss(), galleryPages()],
  // The body fitter runs in a module worker (it imports three and the fit data).
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    // Opt-in (SOURCEMAP=true) so deployed builds stay lean: maps add ~5 MB.
    sourcemap: process.env.SOURCEMAP === 'true',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // Two pages: the studio, and the gallery (Roadmap 2), which shares the app's chunks.
      input: { studio: resolve(import.meta.dirname, 'index.html'), gallery: resolve(import.meta.dirname, 'gallery/index.html') },
      output: {
        // Keep the large, rarely-changing 3D stack in its own cacheable chunk.
        manualChunks(id: string) {
          // React must be its own chunk, or it gets hoisted into "three" and
          // forces the whole 3D stack to download before the shell paints.
          if (/node_modules\/(react|react-dom|scheduler|zustand)\//.test(id)) return 'react';
          if (/node_modules\//.test(id) && /node_modules\/(three|three-stdlib|@react-three|camera-controls|maath|meshline|troika-[^/]+|@monogrid)\//.test(id)) return 'three';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,mjs}', 'vite/**/*.test.ts'],
    css: false,
  },
});
