// Runs types, tests and build at the same time and prints only the failures.
import { spawn } from 'node:child_process'
const run = (name) => new Promise((done) => {
  let out = ''
  const p = spawn('npm', ['run', '-s', name])
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d))
  p.on('close', (code) => { console.log(`${code ? 'FAIL' : 'ok  '} ${name}`); if (code) console.log(out); done(code) })
})
const codes = await Promise.all(['types', 'test', 'build'].map(run))
process.exit(codes.some(Boolean) ? 1 : 0)
