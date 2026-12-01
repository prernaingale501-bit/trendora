import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  base: process.env.GITHUB_ACTIONS === 'true' ? '/trendora/' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 8764,
    host: '0.0.0.0',
    allowedHosts: ['.loca.lt'],
    proxy: { '/api': 'http://localhost:8788' },
  },
});
