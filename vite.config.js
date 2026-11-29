import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFile } from 'node:fs/promises';

// Keep the PDF next to index.html in both layouts: repo root (GitHub Pages) and dist (Cloudflare Pages).
const copyPdf = () => ({
  name: 'copy-pdf',
  async closeBundle() {
    await copyFile('hackagent-defense.pdf', 'dist/hackagent-defense.pdf').catch(() => {});
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), copyPdf()],
  build: {
    chunkSizeWarningLimit: 1800,
    rollupOptions: { input: ['index.html', 'deck.html'] },
  },
});
