import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const API = 'http://localhost:8080'

// v4는 기존 frontend/와 빌드 출력을 공유하지 않는다. 서버(8080)에는 /api만 프록시한다.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: '..',
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: API,
        // 서버는 Origin이 자기 주소가 아닌 POST를 막는다(SecurityHeadersFilter).
        // 개발 서버 프록시에서만 Origin을 서버 주소로 바꿔 같은 출처 요청처럼 보낸다.
        configure: (proxy) => {
          proxy.on('proxyReq', (req) => {
            if (req.getHeader('origin')) req.setHeader('origin', API)
          })
        },
      },
    },
  },
  build: { outDir: 'dist' },
  test: { environment: 'jsdom' },
})
