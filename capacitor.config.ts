import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.islandshooter.game',
  appName: 'Yeet',
  webDir: 'dist',
  // Plain http, still a secure context on localhost: an https page may not open sockets to a host on the same Wi-Fi.
  server: { androidScheme: 'http' },
  android: { backgroundColor: '#1f2a28' },
}
export default config
