// Builds the Windows installer and the portable exe into release/, on Linux, Mac or Windows. Run `npm run build` first.
// The installer needs its uninstaller cut out of a first pass. On a Mac electron-builder reads it from the file; on Linux it
// would run it in Wine, whose bundle (1.0.1) lacks its Windows libraries. The reader works on Linux just as well.
import { createRequire } from 'node:module'
import { build, Platform } from 'electron-builder'
if (process.platform === 'linux') createRequire(import.meta.url)('app-builder-lib/out/util/macosVersion').isMacOsCatalina = () => true
console.log((await build({ targets: Platform.WINDOWS.createTarget() })).join('\n'))
