/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Served from https://<user>.github.io/gunluk-projeler/devre-simulatoru/ on GitHub Pages.
export default defineConfig({
  base: '/gunluk-projeler/devre-simulatoru/',
  build: { target: 'es2022' },
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    testTimeout: 15_000,
    globals: true,
  },
});
