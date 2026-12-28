import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Writes sw.js with the list of everything in the build, so that the web game also starts without internet. */
function offline(): Plugin {
  let out = ''
  return {
    name: 'offline', apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir) },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.'))
        .map((f) => join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/')).sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)))
      // The server sends index.html on to './', and a redirected answer cannot be shown again later.
      const list = files.map((f) => (f === 'index.html' ? './' : f))
      writeFileSync(join(out, 'sw.js'), readFileSync('src/client/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace("['__FILES__']", () => JSON.stringify(list)))
    },
  }
}

export default defineConfig({
  plugins: [offline()],
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  // Several copies of the repo are often tested at once on one machine.
  test: { include: ['tests/**/*.test.ts'], maxWorkers: 4, testTimeout: 180_000 },
})
