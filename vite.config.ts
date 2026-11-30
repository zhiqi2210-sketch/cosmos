import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

/**
 * 开发入口是 app.html（仓库根 index.html 是发布用的单文件产物，
 * 由 scripts/build-single-file.ps1 生成，避免「构建产物覆盖源码入口」）。
 */
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    open: '/app.html',
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    sourcemap: false,
    rollupOptions: {
      input: {
        app: resolve(import.meta.dirname, 'app.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
