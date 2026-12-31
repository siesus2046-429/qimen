import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' 保证构建产物在 GitHub Pages 子路径（/repo-name/）下可正常运行
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    // 允许通过临时预览域名访问（云沙盒 / 反向代理场景）
    allowedHosts: true,
  },
});
