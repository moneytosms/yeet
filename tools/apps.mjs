import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const run = (command, args) => {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run('npm', ['run', 'build'])
if (!existsSync('android')) process.exit(1)
run('npx', ['cap', 'add', 'android'])
run('npx', ['cap', 'sync', 'android'])
run('bash', ['-lc', 'cd android && ./gradlew assembleDebug'])
