import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import type { Plugin } from 'vite'

// 非法百分号编码（如 GBK 文件名旧链接）会让 Vite 内部 decodeURIComponent 抛错并退出进程，入口先拦截返 400
const guardMalformedUri: Plugin = {
  name: 'guard-malformed-uri',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      try {
        decodeURIComponent(req.url ?? '')
        next()
      } catch {
        res.statusCode = 400
        res.end('Bad Request')
      }
    })
  },
}

// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [vue(), guardMalformedUri],
  // 监听所有网卡，允许局域网内其他设备通过本机 IP 访问
  server: {
    host: '0.0.0.0',
  },
})
