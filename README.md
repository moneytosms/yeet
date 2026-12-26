[![YEET in big 3D letters on a beach, a duck sitting on the T](site/media/hero-last.webp)](https://moneytosms.github.io/yeet/)

A silly, fast 3D shooter for up to 8 friends. Swing on a grapple hook, get launched by party bombs, run from exploding ducks. It runs in a browser and as an app on Windows, Mac, Linux and Android.

**[Play now](https://moneytosms.github.io/yeet/play/)** against bots, free, no account. **[Watch the trailer](https://moneytosms.github.io/yeet/)** or **[download the app](https://github.com/moneytosms/yeet/releases/latest)**.

| | |
| --- | --- |
| ![The trooper](site/media/trooper-poster.webp) | ![The sniper](site/media/sniper-poster.webp) |
| ![The heavy](site/media/heavy-poster.webp) | ![The medic](site/media/medic-poster.webp) |

Six classes, four maps, nine modes. Every 75 seconds the match goes silly for 20: moon gravity, big heads, bumper cars, rockets for all, or too much coffee.

## Install

Get the file for your system from the [latest release](https://github.com/moneytosms/yeet/releases/latest). The apps are not signed with paid certificates, so your system asks once.

| System | File | First start |
| --- | --- | --- |
| Windows | `-win-x64-setup.exe`, or `-portable.exe` to run without installing | More info, then Run anyway |
| Mac | `-mac-arm64.dmg` for Apple Silicon, `-mac-x64.dmg` for Intel | Drag to Applications, open once, then System Settings, Privacy & Security, Open Anyway |
| Linux | `-linux-x86_64.AppImage` | `chmod +x`, then run it |
| Android | `.apk` | Allow the installation |

## Play with friends

**On the same Wi-Fi, free and without internet.** One person opens the app, picks **Friends**, then **Host on this Wi-Fi**. Everyone else scans the QR code or types the address into a browser. No router? A phone hotspot works. If someone cannot connect, see [docs/apps.md](docs/apps.md).

**Over the internet.** Online rooms need a small server, and the public builds come without one. Host your own.

## Host your own on Cloudflare

You need [Node.js](https://nodejs.org) 22 or newer and a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.

```sh
git clone https://github.com/moneytosms/yeet.git && cd yeet
npm ci && npm run build
npx wrangler login
npx wrangler deploy
```

Wrangler prints your address. Open it, create a room and send your friends the link: they play in the browser.

- The free plan covers about 28 player-hours a day: 8 friends for about 3.5 hours, or 4 for about 7. That is worked out from [Cloudflare's limits](https://developers.cloudflare.com/durable-objects/platform/pricing/), not measured. It resets at 00:00 UTC.
- Anyone with your address can create rooms and use up those hours, so share it only with friends. `npx wrangler deploy --name something-hard-to-guess` gives it another name.
- To build apps that use your server, set `VITE_SERVER` to its address and follow [docs/apps.md](docs/apps.md#build).

## Develop

```sh
npm ci
npm run dev          # the game on port 5173
npm run dev:server   # online rooms on port 8787
npm run check        # types, tests and build
```

The simulation in `src/shared` is plain TypeScript and runs the same in the browser, in the apps and on the server. Rendering is Three.js. [Spec.md](Spec.md) has the design.

## Credits

Sounds are CC0 and fonts are under the Open Font License. Sources are in [assets/CREDITS.md](assets/CREDITS.md).
