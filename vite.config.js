import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

// Check local files before assigning audio sources so missing tracks never request 404s.
function musicInventory() {
  const id = '\0virtual:music-inventory'
  const dir = resolve('public/music')
  return {
    name: 'music-inventory',
    resolveId(source) { if (source === 'virtual:music-inventory') return id },
    load(source) {
      if (source === id) return 'export default ' + JSON.stringify(
        existsSync(dir) ? readdirSync(dir).filter(name => name.toLowerCase().endsWith('.mp3')).map(name => '/music/' + name) : []
      )
    },
    configureServer(server) {
      const changed = file => {
        if (resolve(file).startsWith(dir) && file.toLowerCase().endsWith('.mp3')) {
          const module = server.moduleGraph.getModuleById(id)
          if (module) server.moduleGraph.invalidateModule(module)
          server.ws.send({ type: 'full-reload' })
        }
      }
      server.watcher.add(dir)
      server.watcher.on('add', changed).on('unlink', changed)
      server.httpServer?.once('close', () => { server.watcher.off('add', changed); server.watcher.off('unlink', changed) })
    },
  }
}
export default defineConfig({ plugins: [musicInventory(), react(), tailwindcss()] })
