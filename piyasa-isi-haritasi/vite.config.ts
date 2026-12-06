/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Served from https://<user>.github.io/gunluk-projeler/piyasa-isi-haritasi/ on GitHub Pages.
export default defineConfig({
  base: '/gunluk-projeler/piyasa-isi-haritasi/',
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
