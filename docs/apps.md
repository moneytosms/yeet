# Install the apps

## Android

Send your friend `release/app-debug.apk`. On Android, allow installation from the app used to open the file, then tap the APK and install it. Open Island Shooter. Solo play runs from the installed app; online rooms need the server URL included when the app was built.

To build locally, install Android SDK platform 36 and Java 21, set `ANDROID_HOME` and `JAVA_HOME`, then run `npm ci && npm run app:android`. The debug APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Desktop

Linux: share the AppImage in `release/`; make it executable and launch it. macOS: build on an Apple Silicon Mac with `npm ci && npm run app:mac`, then share the zip from `release/`. Open the app from the extracted archive. These builds are unsigned, so macOS may require Control-click > Open the first time.

Both apps load the bundled `dist/` files and work offline for solo play. Online play uses the server address supplied at build time with `VITE_SERVER`.
