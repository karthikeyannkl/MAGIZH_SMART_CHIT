import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/chit/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/chit/api': {
        target: 'http://localhost:4001',
        changeOrigin: true,
      },
    },
  },
});
