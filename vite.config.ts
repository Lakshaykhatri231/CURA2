import { defineConfig, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

const root = import.meta.dirname

/**
 * Two pages: `/` is the static homepage (index.html), every other route is the
 * React app (app.html). Rewrites page requests like /app or /nurse to app.html,
 * the same way nginx.conf does in production.
 */
function appFallback(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const url = req.url ?? '/'
    const pathname = url.split('?')[0]!
    const wantsPage = req.method === 'GET' && (req.headers.accept ?? '').includes('text/html')
    const isFile = path.posix.basename(pathname).includes('.')
    if (wantsPage && !isFile && pathname !== '/' && !pathname.startsWith('/@')) req.url = '/app.html'
    next()
  }
  return {
    name: 'cura-app-fallback',
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  }
}

export default defineConfig({
  plugins: [appFallback(), react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(root, 'src') },
  },
  server: { port: 3000, host: true },
  preview: { port: 3000, host: true },
  build: {
    chunkSizeWarningLimit: 1200,
    // public/assets holds the homepage's design kit, so the bundles go to /static
    assetsDir: 'static',
    rollupOptions: { input: { home: path.resolve(root, 'index.html'), app: path.resolve(root, 'app.html') } },
  },
})
