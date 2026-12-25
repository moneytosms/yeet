# Yeet: v1 spec

Named Yeet by the user on 25 Dec 2026; the web link keeps its old name. **V2 (from 25 Dec 2026): bigger, taller, sillier.** Map and decisions: https://github.com/moneytosms/game/issues/1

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

All modes share one rules interface and work on every map.

## What makes it ours

Three things, in this order. When a choice is open, pick what makes a friend laugh out loud over what looks serious.

1. **Up and down.** Everyone has a grapple hook. Ziplines, jump pads, air vents, stairs, towers and tunnels link three height levels on every map. The best place to be is rarely the ground.
2. **Classes.** Two guns and one ability each: trooper (party bomb), scout (double dash), sniper (decoy), heavy (shield wall), engineer (turret), medic (heal field). Pick one at any time; it applies at the next spawn. Numbers live in `CLASSES` and `WEAPONS`.
3. **Party chaos.** Every 75 seconds the whole match goes silly for 20 seconds: moon gravity, big heads, bumper cars, rockets for all, too much coffee. Power weapons on the map are toys: rocket launcher, bouncing explosive ducks, an air cannon that blows people off roofs. Bodies tumble and fly. Kills in silly ways are called out.

Arcade feel: fast, floaty, forgiving. About 1 second to kill, 3 seconds to respawn, no fall damage.

## Maps

| Id | Name | Idea |
| --- | --- | --- |
| island | Harbour Isle | The small first island |
| volcano | Mount Grumble | Climb from the beach to the crater rim; lava tunnels through the middle; cable cars and ziplines down |
| canyon | Twin Gulch | Two cliff towns joined by rope bridges, mine tunnels below, long sniper lanes against close indoor fights |
| city | Neon Heights | Night rooftops, blocks you can enter with stairs, roof-to-roof jumps, streets for buggies |

New maps are about twice as wide as the first: radius 150 to 180 m. A room plays one map, or shuffles.

## Vehicles

One type, a two-seat buggy: one drives, one shoots.

## Camera and fairness

- First person is the default. Each player can switch to third-person or top-down at any time (V, or the camera button).
- The server decides hits from position and aim direction, so the camera never changes damage or range.
- Everyone gets quiet aim help near a visible target: clear on touch, faint on a mouse. A setting turns it down or off. The server still decides every hit.

## Look

Smooth, bevelled low-poly. Models have baked ambient occlusion, layered colour variation, and strong silhouettes. Warm low sun, soft shadows, haze over the sea, animated water. It must read as a finished game, not a toy demo. No default-looking UI, no emoji, no gold, navy, indigo or purple-gradient palettes.

## Architecture

- TypeScript, Three.js, Vite. One package, no monorepo.
- `src/shared`: the whole simulation. Pure TypeScript: no DOM, no Three.js, no `Math.random` or `Date.now`. It steps at 30 Hz from player inputs.
- `src/server`: a Cloudflare Worker. One Durable Object per room runs the simulation and talks to clients over WebSocket. The same Worker serves the built client.
- `src/client`: rendering, input, UI, audio, prediction. Solo runs the same simulation locally.
- Netcode: the server is the authority. Clients send inputs at 20 messages a second, each carrying the ticks since the last. Snapshots go out at 15 a second. The client predicts its own movement and interpolates everyone else 100 ms behind. The server rewinds targets by at most 250 ms for hits.
- Collision is our own code against boxes. No physics library.
- Android wraps the same build with Capacitor; macOS and Linux with Electron. Apps connect to the deployed server, or play on one Wi-Fi without internet: an app hosts the same `Match` in a web worker and serves the game to browsers (docs/apps.md).

Cloudflare free plan, no card: 100,000 requests a day at 20 incoming messages per request, and 13,000 GB-s a day. That is about 3.5 room-hours a day with 8 people online. A room with nobody in it must stop ticking and close.

## Budgets

Target: a mid-range Android phone from 3 to 4 years ago at 60 fps, with 30 acceptable on weaker ones.

- At most 200,000 triangles and 120 draw calls in view
- First load at most 12 MB; playable within 5 seconds on a good connection
- Snapshots at most 1.5 KB for 8 players; simulation step at most 3 ms on the Mac, on every map with 7 bots
- Building a map: at most 1.5 s in the browser and on the server

## Cut line for the first morning

**Must work:** deployed link, create and join room, solo with bots, free-for-all and team deathmatch, rifle plus one more weapon, buggy, touch and keyboard controls, third and first person, finished-looking island and characters, sound effects.
**Next:** other modes and weapons, top-down camera, Android APK, desktop apps.
**Not in v1 (co-op missions, building and play with no internet came in 1.0, see below):** co-op missions, building, saved progress, accounts, voice chat, play with no internet, native iOS app.

## Release 1.0 (25 Dec 2026)

- **Modes:** free-for-all, team deathmatch, king of the hill, capture the flag, shrinking zone, gun game, infection, duck ball, and co-op missions (five stages, a boss per map).
- **Rooms choose:** map, mode, 1 to 8 players (bots fill up), short/normal/long, bot skill, and building where `BUILD_MODES` allows it. Building is off unless a room turns it on.
- **Look:** smooth, bevelled low-poly; voxel detail only as an accent. Most buildings can be entered. What looks solid is solid.
- **Fair sides:** teams change ends every match.
- **Where rooms run:** online in a Durable Object, or on a player's own device for one Wi-Fi or hotspot. Same `Match`, see `docs/apps.md`.
- **Phone budget:** medium quality at about 100k triangles and 40 draw calls; first match downloads under 5 MB.

## Release 1.2 (25 Dec 2026)

- **Menus:** one match poster, PLAY and your hero standing in the chosen map; a full-screen match picker. All pictures are rendered from the game's own models (`npm run art` writes `public/art`).
- **Reload:** any time the magazine is not full and spare rounds are left; shooting, switching or a bonk cancels it.
- **Ammo:** every gun has spare rounds. Kills, health packs, fallen guns and coming back top them up. Endless in gun game, missions and practice.
- **Bonk:** every class has a melee swing on its own key (T), gamepad and phone button, or as the last weapon slot.
- Protocol 8: older apps cannot join.

## Release 1.1 (25 Dec 2026)

No new modes: the same game, made to feel right.

- **Movement:** bodies slide round corners, climb low ledges and swing on a rope without jerks.
- **Camera:** one boom that eases past walls and cuts them open meanwhile. Once out in a one-life mode you follow a living player.
- **Shooting:** shots show on the frame of the click, with recoil, hit flash and a crosshair that shows spread.
- **Look:** baked lamp and sky light, soft smoke and fire, grass, rigged smooth characters, remodelled props on all maps.
- **How it is checked:** `npm run film` (a bot plays your side and films it; counts camera jolts), `npm run touch` (phone buttons never overlap), `npm run solid` (what looks solid is solid).
- **Budgets measured:** first match 4.5 to 5.5 MB, medium quality 55k to 80k triangles in 20 to 30 draw calls.
