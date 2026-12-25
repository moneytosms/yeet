// Runs in the browser for tools/art.mjs: `art.take(name)` puts one picture on screen at the size of the page.
import { GUNS, type GunName } from '../../src/client/render/models.ts'
import { CLASSES } from '../../src/shared/constants.ts'
import type { ClassId, MapId } from '../../src/shared/types.ts'
import { ENDS, MAPS, MODES, TRIES } from './shots.ts'
import { Stage, type Shot } from './studio.ts'
import { ability, gun, logo, portrait } from './objects.ts'
import { texture } from './textures.ts'

/** rw and rh is the size it is drawn at, w and h what is saved, max is KB. */
interface Job { name: string; map?: MapId; rw: number; rh: number; w: number; h: number; max: number }
const jobs: Job[] = [
  ...Object.entries(MODES).map(([id, s]) => ({ name: `mode-${id}`, map: s.map, rw: 1920, rh: 1080, w: 960, h: 540, max: 62 })),
  ...Object.entries(MAPS).map(([id, s]) => ({ name: `map-${id}`, map: s.map, rw: 1920, rh: 1080, w: 1280, h: 720, max: 88 })),
  ...Object.entries(ENDS).map(([id, s]) => ({ name: id, map: s.map, rw: 1920, rh: 1080, w: 1280, h: 720, max: 80 })),
  ...Object.entries(TRIES).map(([name, s]) => ({ name, map: s.map, rw: 1280, rh: 720, w: 0, h: 0, max: 0 })),
  ...(Object.keys(CLASSES) as ClassId[]).map((id) => ({ name: `class-${id}`, rw: 1280, rh: 1600, w: 640, h: 800, max: 42 })),
  ...GUNS.map((id) => ({ name: `gun-${id}`, rw: 1280, rh: 640, w: 640, h: 320, max: 16 })),
  ...(Object.keys(CLASSES) as ClassId[]).map((id) => ({ name: `ability-${id}`, rw: 768, rh: 768, w: 256, h: 256, max: 12 })),
  ...['paper', 'crate', 'canvas'].map((name) => ({ name, rw: 512, rh: 512, w: 512, h: 512, max: 22 })),
  { name: 'logo', rw: 1400, rh: 740, w: 1400, h: 740, max: 90 },
]

let stage: Stage | null = null, canvas: HTMLCanvasElement | null = null
const fresh = () => { canvas?.remove(); canvas = document.createElement('canvas'); canvas.style.cssText = 'width:100vw;height:100vh'; document.body.append(canvas); return canvas }
/** Two frames later it is on screen. */
const shown = () => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())))

async function take(name: string, over: Partial<Shot> = {}) {
  const job = jobs.find((j) => j.name === name)!, [kind, id] = name.split('-') as [string, string]
  if (job.map) {
    stage ??= await Stage.open(fresh(), job.map)
    await stage.take({ ...(kind === 'try' ? TRIES[name] : kind === 'mode' ? MODES[id] : kind === 'map' ? MAPS[id] : ENDS[kind]), ...over })
  } else if (kind === 'class') await portrait(fresh(), id as ClassId)
  else if (kind === 'gun') await gun(fresh(), id as GunName)
  else if (kind === 'ability') await ability(fresh(), id as ClassId)
  else if (kind === 'logo') await logo(fresh())
  else texture(fresh(), kind)
  await shown()
}
Object.assign(window, { art: { jobs, take } })
