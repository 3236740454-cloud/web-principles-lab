import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base 必须等于 GitHub Pages 的仓库子路径。改仓库名必须同步改这一行，
// 否则构建产物里的资源路径全部 404（这是 Pages 最常见的翻车点）。
export default defineConfig({
  base: '/web-principles-lab/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
