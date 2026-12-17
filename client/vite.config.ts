import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLE=1 时打成一个 html 文件，方便直接预览
export default defineConfig({
  plugins: [react(), ...(process.env.SINGLE ? [viteSingleFile()] : [])],
  server: { host: true, port: 5173 },
  // 单文件版把模型和录音也内联进 html（几 MB），正式版照常输出成单独文件
  build: { chunkSizeWarningLimit: 2000, assetsInlineLimit: process.env.SINGLE ? 100_000_000 : 4096 },
});
