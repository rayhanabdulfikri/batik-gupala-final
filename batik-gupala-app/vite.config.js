import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy ke layanan AI (batik-gupala-ai) agar tidak kena CORS saat development.
    // Frontend memanggil /ai/chat, Vite meneruskan ke http://127.0.0.1:8000/chat.
    proxy: {
      '/ai': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ai/, ''),
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/');
          if (
            normalizedId.includes('/node_modules/react/') ||
            normalizedId.includes('/node_modules/react-dom/') ||
            normalizedId.includes('/node_modules/react-router-dom/')
          ) {
            return 'vendor';
          }
          if (normalizedId.includes('/node_modules/recharts/')) {
            return 'charts';
          }
          return undefined;
        },
      },
    },
  },
});
