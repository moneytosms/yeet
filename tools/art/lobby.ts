// The start screen's scene without the menu, for tools/lobby.mjs.
import { getMap } from '../../src/shared/maps.ts'
import type { ClassId, MapId } from '../../src/shared/types.ts'
import { drawLobby, LobbyStage, SPOTS, type Spot } from '../../src/client/lobby/stage.ts'
import { createRenderer } from '../../src/client/render/index.ts'

const canvas = document.createElement('canvas'), host = document.createElement('div'), q = new URLSearchParams(location.search), map = q.get('map') as MapId
canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh'
host.style.cssText = 'position:fixed;inset:0'
document.body.append(canvas, host)
const renderer = await createRenderer(canvas, getMap(map))
renderer.setQuality((q.get('quality') ?? 'high') as 'high')
await renderer.ready
const stage = new LobbyStage({ host, cls: (q.get('cls') ?? 'trooper') as ClassId, mapId: map })
let last = performance.now()
const most = { calls: 0, triangles: 0 }
const loop = (now: number) => {
  drawLobby(renderer, map, Math.min(0.05, (now - last) / 1000))
  last = now
  const s = renderer.stats()
  most.calls = Math.max(most.calls, s.calls); most.triangles = Math.max(most.triangles, s.triangles)
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
Object.assign(window, { lobby: { stage, most, stats: () => ({ ...most, fps: renderer.stats().fps }), move: (s: Partial<Spot>) => { Object.assign(SPOTS[map], s); (stage as unknown as { view: null }).view = null }, resize: () => renderer.resize() } })
