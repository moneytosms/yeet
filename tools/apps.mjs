// Builds the web game, wraps it with Capacitor and writes release/island-shooter.apk.
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'
const run = (command, args, cwd) => {
  const { status } = spawnSync(command, args, { stdio: 'inherit', cwd })
  if (status !== 0) process.exit(status ?? 1)
}
run('npm', ['run', 'build'])
run('npx', ['cap', 'sync', 'android'])
run('./gradlew', ['assembleDebug', '--no-daemon', '-q'], 'android')
mkdirSync('release', { recursive: true })
copyFileSync('android/app/build/outputs/apk/debug/app-debug.apk', 'release/island-shooter.apk')
console.log('release/island-shooter.apk')
