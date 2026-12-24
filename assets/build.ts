// npm run models [-- name ...]: rebuilds public/models, a few models at a time. Same code in, same bytes out.
import { execFile } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import { promisify } from 'node:util'
import { writeGlb } from './glb.ts'
import { MODELS } from './models/index.ts'

const args = process.argv.slice(2)
if (args[0] === '--one') {
  const name = args[1]!, path = `public/models/${name}.glb`
  const triangles = await writeGlb({ file: name, root: MODELS[name]!() }, path)
  console.log(name.padEnd(14), String(triangles).padStart(6), 'tris', (statSync(path).size / 1024).toFixed(0).padStart(5), 'KB')
} else {
  mkdirSync('public/models', { recursive: true })
  const names = args.length ? args : Object.keys(MODELS), queue = [...names], run = promisify(execFile)
  const work = async () => {
    for (let n = queue.shift(); n; n = queue.shift())
      process.stdout.write((await run(process.execPath, ['--import', 'tsx', 'assets/build.ts', '--one', n])).stdout)
  }
  await Promise.all(Array.from({ length: 4 }, work))
  console.log('total', (names.reduce((a, n) => a + statSync(`public/models/${n}.glb`).size, 0) / 1048576).toFixed(2), 'MB')
}
