import fs from 'fs';
import path from 'path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/** Schreibt dateien.json: alle Skripte, Stile und Schriften des Baus, damit der Service Worker sie für den Start ohne Netz holt */
const dateiliste = (): Plugin => ({
  name: 'fokus-dateiliste',
  apply: 'build',
  generateBundle(_optionen, bau) {
    const schriften = path.resolve(__dirname, 'public/fonts');
    const dateien = [
      ...Object.keys(bau).filter((n) => /\.(js|css)$/.test(n)),
      ...(fs.existsSync(schriften) ? fs.readdirSync(schriften).filter((n) => n.endsWith('.woff2')).map((n) => `fonts/${n}`) : []),
    ];
    this.emitFile({ type: 'asset', fileName: 'dateien.json', source: JSON.stringify(dateien.sort()) });
  },
});

export default defineConfig({
  server: {
    port: 3000,
    host: '0.0.0.0',
    strictPort: true,
    allowedHosts: true,
  },
  plugins: [react(), dateiliste()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/testSetup.ts'],
  },
});
