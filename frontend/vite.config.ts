import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 开发环境把 /api 代理到本地 FastAPI，避免跨域问题；
// 生产环境可通过 VITE_API_BASE_URL 覆盖请求前缀。
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        // 使用 127.0.0.1 而非 localhost，避免被解析到 IPv6 上的其他服务
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path: string) => path.replace(/^\/api/, ''),
      },
    },
  },
})
