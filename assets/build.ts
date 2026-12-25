// npm run models [-- name ...]: rebuilds public/models, a few models at a time. Same code in, same bytes out.
// Each prop, the soldier, the buggy and the guns also get .lod1 and .lod2 versions for the distance.
import { execFile } from 'node:child_process'
import { gunzipSync } from 'node:zlib'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { promisify } from 'node:util'
import { ISLAND } from '../src/shared/map.ts'
import { writeGlb } from './glb.ts'
import { distant, match, measure, triangles } from './lod.ts'
import { CLASS_NAMES, figure } from './models/classes.ts'
import { FAR } from './models/far.ts'
import { FOES, forgeFoe } from './models/foes.ts'
import { forge, GUNS, SHELLS } from './models/guns.ts'
import { hands } from './models/hands.ts'
import { forgeKit, KIT } from './models/kit.ts'
import { COVER, LOD, MODELS } from './models/index.ts'

const LEVELS = ['', '.lod1', '.lod2'], path = (name: string, level: string) => `public/models/${name}${level}.glb`
const args = process.argv.slice(2)
if (args[0] === '--one' && args[1] === 'hands') await hands().write(path('hands', '.view'))
else if (args[0] === '--one' && GUNS[args[1]!]) {
  // Guns are smooth, and the ones that are held get a finer version for first person.
  const name = args[1]!
  for (const [d, level] of [[2, ''], [1, '.lod1'], [0, '.lod2']] as const) await forge(name, d).write(path(name, level))
  if (!SHELLS.includes(name)) await forge(name, 3).write(path(name, '.view'))
} else if (args[0] === '--one' && FOES[args[1]!]) {
  // The boss is eight metres tall, so it gets one level more.
  for (const [n, level] of LEVELS.entries()) await forgeFoe(args[1]!, ((/boss|hat/.test(args[1]!) ? 3 : 2) - n) as 0 | 1 | 2 | 3).write(path(args[1]!, level))
} else if (args[0] === '--one' && KIT.includes(args[1]!)) {
  for (const [d, level] of [[2, ''], [1, '.lod1'], [0, '.lod2']] as const) await forgeKit(args[1]!, d).write(path(args[1]!, level))
} else if (args[0] === '--one' && CLASS_NAMES.includes(args[1]!)) {
  for (const [d, level] of [[2, ''], [1, '.lod1'], [0, '.lod2']] as const) await figure(args[1]!, d).write(path(args[1]!, level))
} else if (args[0] === '--one') {
  const name = args[1]!, root = MODELS[name]!(), full = measure(root), count = triangles(full)
  await writeGlb(root, path(name, ''))
  if (LOD(name)) for (const [level, share] of [['lod1', 0.2], ['lod2', 0.04]] as const) {
    const made = FAR[name]?.[level]?.(), far = made ? { root: made, tint: match(measure(made), full) } : distant(root, full, count * share, COVER[name] ?? 0.4)
    await writeGlb(far.root, path(name, '.' + level), far.tint)
  }
} else {
  mkdirSync('public/models', { recursive: true })
  const names = args.length ? args : [...Object.keys(MODELS), ...KIT, ...CLASS_NAMES, ...Object.keys(GUNS), ...Object.keys(FOES), 'hands'], queue = [...names], run = promisify(execFile)
  const work = async () => { for (let n = queue.shift(); n; n = queue.shift()) await run(process.execPath, ['--import', 'tsx', 'assets/build.ts', '--one', n]) }
  await Promise.all(Array.from({ length: 5 }, work))
  report()
}

function count(file: string): number {
  if (!existsSync(file)) return 0
  const b = gunzipSync(readFileSync(file)), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[] }
  return g.meshes.flatMap((m) => m.primitives).reduce((a, p) => a + g.accessors[p.indices]!.count / 3, 0)
}

function report() {
  const row = (...c: (string | number)[]) => console.log(String(c[0]).padEnd(14), ...c.slice(1).map((x) => String(x).padStart(9)))
  const island = [0, 0, 0]
  let bytes = 0
  row('model', 'full', 'lod1', 'lod2', 'on island')
  for (const name of [...Object.keys(MODELS), ...KIT, ...CLASS_NAMES, ...Object.keys(GUNS), ...Object.keys(FOES)]) {
    const t = LEVELS.map((l) => count(path(name, l))), used = ISLAND.props.filter((p) => p.model === name).length
    t.forEach((n, i) => { island[i]! += n * used })
    bytes += LEVELS.reduce((a, l) => a + (existsSync(path(name, l)) ? statSync(path(name, l)).size : 0), 0)
    row(name, t[0]!, t[1] || '-', t[2] || '-', used || '-')
  }
  row('island total', ...island)
  console.log('all files', (bytes / 1048576).toFixed(2), 'MB')
}
