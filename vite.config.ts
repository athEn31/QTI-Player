import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import aiFixHandler from './api/ai-fix'

function localApiPlugin(): Plugin {
  return {
    name: 'local-api-ai-fix',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '')
      for (const [k, v] of Object.entries(env)) {
        if (!(k in process.env)) process.env[k] = v
      }

      server.middlewares.use('/api/ai-fix', (req, res) => {
        const chunks: Buffer[] = []
        req.on('data', (c: Buffer) => chunks.push(c))
        req.on('end', () => {
          const rawBody = Buffer.concat(chunks).toString('utf8')
          const resAdapter = {
            status(code: number) {
              res.statusCode = code
              return resAdapter
            },
            json(data: unknown) {
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify(data))
            },
          }
          void aiFixHandler(
            {
              method: req.method,
              headers: req.headers,
              body: rawBody,
            },
            resAdapter
          )
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localApiPlugin()],
  worker: { format: 'es' },
})
