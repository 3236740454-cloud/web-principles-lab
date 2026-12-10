import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base 必须等于 GitHub Pages 的仓库子路径。改仓库名必须同步改这一行，
// 否则构建产物里的资源路径全部 404（这是 Pages 最常见的翻车点）。
export default defineConfig({
  // 部署到 GitHub Pages 项目页时，base 必须是「/仓库名/」。
  // CI 里由 VITE_BASE 注入真实仓库名（见 .github/workflows/deploy.yml），
  // 本地不设该变量时退回默认值。
  base: process.env.VITE_BASE ?? '/web-principles-lab/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
