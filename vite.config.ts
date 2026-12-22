import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Strict CSP for the production build. Dev mode needs inline scripts for hot reload,
// so it only applies to `vite build` / `vite preview`.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

// Static hosts like GitHub Pages can't set response headers, so the build also
// ships the CSP as a <meta> tag. (frame-ancestors only works as a real header.)
function cspMetaTag(): Plugin {
  return {
    name: 'csp-meta-tag',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head' },
    ],
  };
}

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

export default defineConfig({
  // GitHub Pages serves project sites from /<repo>/, so asset URLs need that prefix.
  // The deploy workflow sets BASE_PATH; locally the app lives at /.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), cspMetaTag()],
  server: {
    host: '127.0.0.1', // dev server only reachable from this machine
    headers: securityHeaders,
  },
  preview: {
    host: '127.0.0.1',
    headers: { ...securityHeaders, 'Content-Security-Policy': `${CSP}; frame-ancestors 'none'` },
  },
  build: {
    sourcemap: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
});
