# The apps

## Play on one Wi-Fi, without internet

One person hosts from the Yeet app (Windows, Mac, Linux or Android). Everyone else needs only a browser.

1. Get on the same Wi-Fi. No router around? One phone turns on its hotspot and the others join that. Mobile data can be off.
2. Host: **Friends**, then **Host on this Wi-Fi**.
3. Friends scan the QR code, or type the address below it (such as `192.168.43.1:7777`) into a browser. In the Yeet app the game shows up by itself under **Friends**.

The game ends for everyone when the host leaves the room or closes Yeet. A phone that hosts must keep Yeet open: locking it or switching apps can stop the game.

If friends cannot open the address:

- Try the other address on the host's card, if there is one.
- Windows asks about the firewall the first time: tick private **and** public networks, then Allow. A hotspot counts as public.
- macOS asks to find devices on the local network: Allow.
- Android 17 and later asks about nearby devices: Allow.
- Linux with a firewall: open TCP 7777 for the game and UDP 47777 for the list of games. With ufw: `sudo ufw allow 7777/tcp && sudo ufw allow 47777/udp`.
- Some café, school and hotel networks keep devices apart. Use a phone's hotspot there.

Ports: TCP 7777, or the next free one up to 7786. UDP 47777 for announcing.

## Install

- **Android**: open the `.apk` and allow the installation. An older test build has another signature: uninstall that first.
- **Windows**: `-setup.exe` installs, `-portable.exe` just runs. Neither is signed: More info, then Run anyway.
- **Mac**: open the `.dmg` (`arm64` for Apple Silicon, `x64` for Intel) and drag Yeet to Applications. It is not notarised, so the first start needs System Settings, Privacy & Security, Open Anyway.
- **Linux**: make the `.AppImage` executable and run it.
- **Web app**: open the game in a browser and press Install in the menu (Chrome, Edge). On an iPhone or iPad: Share, then Add to Home Screen. It opens without the address bar.

The web game saves itself on the device the first time it is opened, about 16 MB. After that it starts without internet: solo against bots, or **Friends** and the address of a game on the same Wi-Fi. It cannot host, because a browser cannot open a server. `src/client/sw.js` does the saving; the build adds the list of files.

## Build

`npm ci` first. Set `VITE_SERVER` to the address of your own server (see the README), or the app only plays solo and on the same Wi-Fi. The apps on the releases page are built without one. `VITE_SOLO=1` does the same for the web build, which is what GitHub Pages serves. The version is the one in `package.json`. Everything lands in `release/`.

| Command | Makes | Builds on |
| --- | --- | --- |
| `npm run app:android` | `Yeet-1.2.2.apk` | Linux, Mac or Windows with Java 21 and Android SDK platform 37 (`JAVA_HOME`, `ANDROID_HOME`) |
| `npm run app:linux` | `Yeet-1.2.2-linux-x86_64.AppImage` | Linux |
| `npm run app:win` | `Yeet-1.2.2-win-x64-setup.exe`, `-portable.exe` | Linux, Mac or Windows, no Wine needed |
| `npm run app:mac` | `Yeet-1.2.2-mac-arm64.dmg`, `-x64.dmg` | a Mac only, either kind |

### The Android key

Updates install only when signed with the same key, so keep a backup of it. The build reads `~/.config/yeet-signing/signing.properties`, or the file that `YEET_SIGNING` names: `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. To make a key, use `keytool -genkeypair -keystore yeet.jks -storetype PKCS12 -alias yeet -keyalg RSA -keysize 4096 -validity 20000`. Keep both files at mode 600 and out of the repo.

After changing `build/icon.png`, run `tools/icons.sh` for the Android icons.

## How it works

The room (`src/server/match.ts`, the same code as online) runs in a web worker of the host's page. The app around it only opens the port, serves the packaged game and carries frames: `electron/host.cjs` on desktops, `LanServer.java` and `LanPlugin.java` on Android with [NanoHTTPD](https://github.com/NanoHttpd/nanohttpd) (BSD 3-clause). `src/server/routes.ts` answers requests in both places. Only the page served by the host and our own apps may use a room; other origins are refused.

`npm run build && npm run lan` hosts in the desktop app and joins with four browsers and three bots. `npm run lan -- 20 android` hosts in the debug build on a connected phone or emulator.
