/**
 * Standalone AI proxy for Docker (`docker compose up` runs it as the `api`
 * service; nginx forwards /api/ai/* here). Keys come from the environment.
 * During development the same handler runs inside Vite instead.
 */
import http from 'node:http'
import { createAIHandler, readConfig } from './ai.mjs'

const port = Number(process.env.PORT ?? 8787)
const handler = createAIHandler(process.env)
const cfg = readConfig(process.env)

http
  .createServer((req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain' })
      return res.end('ok')
    }
    handler(req, res, () => {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Not found' }))
    })
  })
  .listen(port, () => {
    console.log(`Cura AI proxy on :${port} · Sarvam ${cfg.sarvamKey ? 'on' : 'off'} · Gemini ${cfg.geminiKey ? `on (${cfg.geminiModel})` : 'off'}`)
  })
