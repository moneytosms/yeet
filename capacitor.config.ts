import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.islandshooter.game',
  appName: 'Island Shooter',
  webDir: 'dist',
  android: { backgroundColor: '#101820' },
  plugins: { KeepAwake: { enabled: true } },
}

export default config
