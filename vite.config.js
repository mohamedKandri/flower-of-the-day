import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Served from https://<user>.github.io/flower-of-the-day/ on GitHub Pages
  base: process.env.GITHUB_PAGES ? '/flower-of-the-day/' : '/',
  plugins: [react()],
  server: { port: 5173, open: false },
});
