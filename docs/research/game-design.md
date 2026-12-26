# Small-group multiplayer game research

**Verdict: build a shared, compact playground with one short cooperative objective and optional side antics.**
**Best prototype: “Courier Chaos” (rank 1), a 5–15 minute delivery run with asymmetric tools, physics mishaps and a safe social hub.**
**Make joining/leaving seamless; support solo by scaling objectives and supplying simple helper bots.**
**LAN-first discovery and touch/keyboard parity are product requirements, not later polish.**
**Current-version note (checked 2026-12-24): official sources surfaced listings/docs, but exact build numbers were not consistently published; version numbers are UNVERIFIED.**

## Comparison

| Game | Core loop, session | What friends do; why 2–4 works | Solo |
|---|---|---|---|
| Mini Militia Classic | Quick 2D combat, weapon pickup and team/FFA battles; match duration UNVERIFIED. | Fly with rocket boots, duel, team up, laugh at chaotic kills. Small maps and direct controls keep a few players active; LAN supports up to 12. [Official Play listing](https://play.google.com/store/apps/details?id=com.appsomniacs.mmc) | Offline training, co-op and survival are listed. |
| Krunker.io | Fast FPS rounds across FFA/team/objective modes; duration UNVERIFIED. | Race, aim, callouts, swap modes; a tiny private server still makes a full match. Custom rules and private games are documented. [Official modes guide](https://krunker.io/guides/game-modes/) | FFA/training servers; offline solo availability UNVERIFIED. |
| Fortnite BR | Drop, scavenge, survive shrinking encounter space; duration varies, UNVERIFIED. | Loot sharing, revives, building/fighting and banter; squads are 2–4, with solo also supported. [Epic BR docs](https://dev.epicgames.com/documentation/fortnite/battle-royale?lang=en-US) | Explicit solo mode. |
| GTA Online freeroam | Roam, make personal objectives, then join events/jobs; open-ended session length. | Cruise, explore, mess around, race, do missions; low-pressure shared space lets players drift between activities. Private/invite sessions and dynamic freemode events are documented. [Rockstar Freemode](https://www.rockstargames.com/gta-online/guides/7772?section=72ok), [invite-only setup](https://support.rockstargames.com/articles/31APtkE7eAcCvMko89u0Hl/accessing-a-new-invite-only-session) | Solo/private sessions exist; some events require others. [Rockstar event FAQ](https://support.rockstargames.com/articles/1Wgw74PudBdSjUrRC6tCKW/freemode-events-information-for-gta-online-on-ps4-xbox-one-and-pc) |
| Minecraft minigames | Enter server minigame or build/survive in a shared world; duration depends on mode. | Compete, cooperate, invent house rules and build; modular modes work with varying counts. [Minecraft servers](https://www.minecraft.net/en-us/servers) | Solo worlds work; minigame solo suitability varies by mode (UNVERIFIED). |
| Lethal Company | Land, scavenge scrap, survive hazards, meet quota; run cycle spans multiple in-game days, real session length UNVERIFIED. | Split roles naturally: scout, carry, guide from ship; danger and proximity voice turn mistakes into stories. Up to 4 and explicitly playable solo. [Steam](https://store.steampowered.com/app/1966720/Lethal_Company/) | Supported, but the store describes crew protection as valuable. |
| PEAK | Climb, scavenge supplies, manage injuries and reach summit; duration UNVERIFIED. | Boost each other, place ropes/spikes, rescue or abandon friends; shared route makes 2–4 feel useful. Daily changing map, solo and up to 4. [Steam](https://store.steampowered.com/app/3527290/PEAK/) | Supported explicitly. |
| R.E.P.O. | Find valuable physics objects, carry carefully and extract; session duration UNVERIFIED. | Coordinate awkward carries, panic around monsters, recover dropped loot; physics creates comedy and six-player cap offers room. [Steam](https://store.steampowered.com/app/3241660/R_E_P_O_/) | Steam lists single-player; exact solo balance UNVERIFIED. |
| Among Us | Do tasks, observe, meet, accuse/vote; round length UNVERIFIED. | Make alibis, split up, catch lies; everyone has simultaneous jobs and meetings create a group focal point. 4–15, local Wi-Fi. [Innersloth](https://www.innersloth.com/games/among-us/) | Solo mode UNVERIFIED; designed for group deduction. |

## Five concepts (ranked)

1. **Courier Chaos** — Drive/walk weird parcels across a tiny town before the timer; take jobs, pick routes/tools, deliver, spend run tokens on silly vehicle/kit tweaks. Roles: driver, navigator, parcel handler, scout; roles are voluntary tools, not locked classes. Solo: fewer stops, forgiving timer, optional autopilot cart. Fun risk: delivery physics becomes slapstick. Scope risk: vehicle and object networking. Prototype with walking + one hand-carried prop first.
2. **Signal Salvage** — Recover three beacon parts from a foggy island and activate the lighthouse. Roles: scout, carrier, signal operator, distractor. Solo: shorter route and fixed beacon hints. Fun risk: tense callouts with a calm home base. Scope risk: procedural map; use hand-authored chunks first.
3. **Pocket Outpost** — Build/repair a tiny camp by day, do one short supply run at dusk. Roles: gatherer, builder, cook, lookout. Solo: fewer materials and a simple camp helper. Fun risk: chill decorating interrupted by a brief hazard. Scope risk: construction replication; start with snap points, not freeform building.
4. **Rooftop Relay** — Carry a glowing baton through a compact parkour course while teammates open shortcuts and trigger moving platforms. Roles: runner, switch operator, route caller, time-trial rival. Solo: switches auto-trigger after a delay. Fun risk: co-op rescue and friendly races. Scope risk: precise mobile controls and movement sync.
5. **Critter Census** — Find, photograph and tag odd creatures before the park closes; optional low-stakes chase event. Roles: tracker, photographer, bait maker, map reader. Solo: clues converge faster. Fun risk: relaxed exploration punctuated by a goofy escape. Scope risk: creature AI and content breadth; prototype with one creature and scripted behaviors.

## Risks and design implications

- LAN is the primary constraint: host/join should work without account creation or internet; discoverability across phone/laptop networks, iOS permissions and firewall behavior are UNVERIFIED and need a real-device spike. Do not promise browser compatibility until tested.
- Cheap parallel agents favor a small deterministic simulation, text-defined content, one scene, primitive art and CLI builds. Avoid large authored worlds, complex physics authority, voice chat, account systems and asset pipelines in the overnight prototype.
- 1–8 players needs graceful scaling: scale task count and hazard pressure, never require a fixed role. For 1–2, reduce simultaneous chores; for 5–8, increase parallel objectives. These are recommendations, not verified findings.
- Touch and keyboard can share move/aim/action verbs, but precise shooters and parkour raise mobile control risk. Prefer interaction radius, generous timing and optional aim assist.
- Session lengths above are mostly UNVERIFIED because primary listings don’t specify a typical real-world run time. Prototype target is 8 minutes, with drop-in and a clean end/restart around 5–15 minutes.
