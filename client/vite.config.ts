import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLE=1 时打成一个 html 文件，方便直接预览
export default defineConfig({
  plugins: [react(), ...(process.env.SINGLE ? [viteSingleFile()] : [])],
  server: { host: true, port: 5173 },
  build: { chunkSizeWarningLimit: 2000 },
});
