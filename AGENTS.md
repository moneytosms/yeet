# Agent rules

Read `Spec.md` before starting. Your ticket says which files you own. Edit only those. If you need a change elsewhere, say so in your report.

## Commands

- `npm run check`: types, unit tests and build. Must pass before you commit.
- `npm run dev`: client on port 5173. `npm run dev:server`: Worker and rooms on port 8787.
- `npm run shot -- <name> "<query>"`: screenshot of the running game into `shots/`.
- `npm run models`: rebuild voxel models into `public/models/`.

## Rules

- `src/shared` stays pure: no DOM, Three.js, timers, `Date.now` or `Math.random`. Use the simulation's own random generator.
- Do not change `src/shared/types.ts` or `src/shared/protocol.ts` unless your ticket owns them.
- No new dependencies unless your ticket names them.
- Simplest code that meets the ticket. No extra features, settings or placeholders.
- Visual work: take a screenshot, look at it, and fix what looks wrong before reporting.
- Only CC0 downloads. Record source, licence and URL in `assets/CREDITS.md`.
- Never read `.env` files or print secrets. Never deploy; the coordinator does that.
- Stop only processes you started, by exact PID.
- Commits: conventional, imperative, 72 characters or fewer, no AI attribution. Commit on your branch. Do not merge.

## Report

What works, how you checked it, what does not work, and any file you needed but did not own.
