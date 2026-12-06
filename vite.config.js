import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Proxy target cho DEV:
//  - Mac dinh: http://localhost:8080 (backend chay local)
//  - Dung ngrok: dat VITE_PROXY_TARGET = URL ngrok trong .env (vd https://xxxx.ngrok-free.app)
// LUU Y: proxy CHI hoat dong khi chay `vite` (dev). Khi DEPLOY ban build tinh (vite build) thi
// khong co proxy -> dat VITE_API_URL = URL backend de FE goi thang (xem src/lib/api.js).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_PROXY_TARGET || 'http://localhost:8080';
  const isHttps = target.startsWith('https');
  return {
    plugins: [react(), tailwindcss()],
    define: { global: 'globalThis' },
    server: {
      port: 5173,
      strictPort: false,
      proxy: {
        '/api': {
          target,
          changeOrigin: true,
          secure: false,
          headers: { 'ngrok-skip-browser-warning': 'true' },
        },
      },
    },
  };
});
