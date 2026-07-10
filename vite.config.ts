import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'

const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'))
const appKey = pkg.fde?.appKey || pkg.name || 'app'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const boxIP = env.BOX_IP || env.MYSQL_HOST || 'localhost'

  return {
    base: `/${appKey}/`,
    plugins: [react()],
    define: {
      __APP_KEY__: JSON.stringify(appKey),
    },
    server: {
      port: 5173,
      strictPort: false,
      proxy: {
        '/api/uc': {
          target: `http://${boxIP}:80`,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.setHeader('Host', `${boxIP}:80`)
            })
          },
        },
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, ''),
        },
      },
    },
    css: {
      preprocessorOptions: {
        less: {
          javascriptEnabled: true,
        },
      },
    },
  }
})
