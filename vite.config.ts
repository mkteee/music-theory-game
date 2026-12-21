import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Security headers for the local dev/preview servers. When you deploy the
// static build, set the same headers on your host (Netlify/_headers, nginx, ...).
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1', // dev server only reachable from this machine
    headers: securityHeaders,
  },
  preview: {
    host: '127.0.0.1',
    headers: {
      ...securityHeaders,
      // Strict CSP for the production build (dev mode needs inline scripts for HMR).
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    },
  },
  build: {
    sourcemap: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
