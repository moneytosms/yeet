# Island shooter: v1 spec

Working title only; the user has not named the game. Map and decisions: https://github.com/moneytosms/game/issues/1

## Goal

A voxel island shooter for up to 8 friends that opens from a link and is fun within a minute. The user should be able to play it with friends on the morning of 25 Dec 2026.

## Player experience

- Open the link, pick a name, then **Play solo**, **Create room** or **Join with code**. A room has a shareable link and a short code. No accounts.
- Anyone can start a room. Players join and leave at any time. Bots fill empty places.
- Matches last 6 minutes. Respawn takes 3 seconds. Results show for 10 seconds, then the next match starts.
- Movement is quick: run, sprint, jump, slide. Guns are readable and punchy. Buggies are for travel, stunts and ramming.
- Solo uses the same rules with bots and works offline in the installed apps.

## Modes, in build order

1. Free-for-all deathmatch
2. Team deathmatch
3. King of the hill
4. Capture the flag
5. Shrinking zone, one life each

All modes share one map and one rules interface.

## Weapons and vehicles

Rifle, shotgun, sniper and rocket launcher. Everyone spawns with the rifle; the others and health are pickups. One vehicle type, a two-seat buggy: one drives, one shoots.

## Camera and fairness

- Each player can switch between third-person, first-person and top-down at any time.
- The server decides hits from position and aim direction, so the camera never changes damage or range.
- Touch gets aim assist: a gentle pull towards a visible target near the crosshair. Mouse gets none.

## Look

Fine-grained voxel, not big blocks. Characters are about 32 voxels tall. Models have baked ambient occlusion, layered colour variation, and strong silhouettes. Warm low sun, soft shadows, haze over the sea, animated water. It must read as a finished game, not a toy demo. No default-looking UI, no emoji, no gold, navy, indigo or purple-gradient palettes.

## Architecture

- TypeScript, Three.js, Vite. One package, no monorepo.
- `src/shared`: the whole simulation. Pure TypeScript: no DOM, no Three.js, no `Math.random` or `Date.now`. It steps at 30 Hz from player inputs.
- `src/server`: a Cloudflare Worker. One Durable Object per room runs the simulation and talks to clients over WebSocket. The same Worker serves the built client.
- `src/client`: rendering, input, UI, audio, prediction. Solo runs the same simulation locally.
- Netcode: the server is the authority. Clients send inputs at 20 messages a second, each carrying the ticks since the last. Snapshots go out at 15 a second. The client predicts its own movement and interpolates everyone else 100 ms behind. The server rewinds targets by at most 250 ms for hits.
- Collision is our own code against boxes. No physics library.
- Android wraps the same build with Capacitor; macOS and Linux with Electron. Apps connect to the deployed server.

Cloudflare free plan, no card: 100,000 requests a day at 20 incoming messages per request, and 13,000 GB-s a day. That is about 3.5 room-hours a day with 8 people online. A room with nobody in it must stop ticking and close.

## Budgets

Target: a mid-range Android phone from 3 to 4 years ago at 60 fps, with 30 acceptable on weaker ones.

- At most 200,000 triangles and 120 draw calls in view
- First load at most 12 MB; playable within 5 seconds on a good connection
- Snapshots at most 1.5 KB for 8 players; simulation step at most 3 ms on the Mac

## Cut line for the first morning

**Must work:** deployed link, create and join room, solo with bots, free-for-all and team deathmatch, rifle plus one more weapon, buggy, touch and keyboard controls, third and first person, finished-looking island and characters, sound effects.
**Next:** other modes and weapons, top-down camera, Android APK, desktop apps.
**Not in v1:** co-op missions, building, saved progress, accounts, voice chat, play with no internet, native iOS app.
