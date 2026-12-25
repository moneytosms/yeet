// Builds the web game, wraps it with Capacitor and writes release/Yeet-<version>.apk, signed when the key is there (docs/apps.md).
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
const run = (command, args, cwd) => {
  const { status } = spawnSync(command, args, { stdio: 'inherit', cwd, shell: process.platform === 'win32' })
  if (status !== 0) process.exit(status ?? 1)
}
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const key = process.env.YEET_SIGNING ?? `${homedir()}/.config/yeet-signing/signing.properties`
if (!existsSync(key)) { console.error(`No signing key: ${key} is missing. See docs/apps.md.`); process.exit(1) }
if (!process.env.VITE_SERVER) console.warn('VITE_SERVER is not set: this app will play solo and on the same Wi-Fi, not online.')
run('npm', ['run', 'build'])
run('npx', ['cap', 'sync', 'android'])
run(process.platform === 'win32' ? 'gradlew.bat' : './gradlew', ['assembleRelease', '-q'], 'android')
mkdirSync('release', { recursive: true })
const apk = `release/Yeet-${version}.apk`
copyFileSync('android/app/build/outputs/apk/release/app-release.apk', apk)
console.log(apk)
