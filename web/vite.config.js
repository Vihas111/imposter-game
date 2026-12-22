import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The built client goes straight into ../public, which server.js serves.
// `npm run dev` here proxies Socket.IO to the game server on port 3000.
export default defineConfig({
  plugins: [react()],
  build: { outDir: '../public', emptyOutDir: true, assetsDir: 'assets', chunkSizeWarningLimit: 700 },
  server: { proxy: { '/socket.io': { target: 'http://localhost:3000', ws: true } } },
});
