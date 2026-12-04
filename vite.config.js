import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'admin' ? '/' : process.env.VITE_BASE_PATH || '/',
  build: {
    outDir: mode === 'admin' ? 'admin-dist' : 'dist',
    rollupOptions: { input: mode === 'admin' ? 'admin.html' : 'index.html' },
  },
  server: { host: '127.0.0.1' },
}));
