// ?demo=1&scene=mission&map=city&stage=5 : a real mission, played from any stage, with the display. stage=5 is the boss.
// auto=1: a bot plays for you. ff=<s>: that much is played before the first picture. skill=easy|normal|hard cam=first|third touch=1
// watch=boss|nipper|job|...: you stand dist= metres from one, at angle side= from its front, unharmed.
// mode=tdm: another mode instead, for measuring. bosshp=0.3: a weakened boss. win=1 or lose=1: straight to the end.
import './ui.css'
import './ui/v2.css'
import { damage } from '../shared/combat.ts'
import { hurtFoe } from '../shared/foes.ts'
import { createBot } from '../shared/bots.ts'
import { getMap } from '../shared/maps.ts'
import { skipTo } from '../shared/modes/missions.ts'
import type { World } from '../shared/sim.ts'
import type { ClassId, MapId, ModeId, Rules } from '../shared/types.ts'
import { createAudio } from './audio.ts'
import { createControls } from './input/index.ts'
import { LocalSession } from './net/local.ts'
import { DEFAULT_RULES } from '../server/sim.ts'
import { createRenderer } from './render/index.ts'
import { createHud } from './ui/hud.ts'
import { parseSettings } from './ui/logic.ts'

export async function run(canvas: HTMLCanvasElement, ui: HTMLElement, query: URLSearchParams) {
  const num = (key: string, or: number) => (query.has(key) ? Number(query.get(key)) : or), has = (key: string) => query.get(key) === '1'
  const id = (query.get('map') ?? 'island') as MapId, map = getMap(id), touch = has('touch') || matchMedia('(pointer: coarse)').matches
  document.body.classList.toggle('is-touch', touch)
  const renderer = await createRenderer(canvas, map)
  if (query.has('quality')) renderer.setQuality(query.get('quality') as 'high')
  const input = createControls(canvas, ui, map, { mode: query.get('cam') === 'first' || (query.has('watch') && !query.has('cam')) ? 'first' : 'third', touch: touch || undefined })
  const audio = createAudio()
  addEventListener('pointerdown', () => audio.unlock())
  addEventListener('resize', () => renderer.resize())
  const session = new LocalSession({ name: 'You', mode: (query.get('mode') ?? 'missions') as ModeId, map: id, seed: num('seed', 5), cls: (query.get('cls') ?? 'trooper') as ClassId, rules: { ...DEFAULT_RULES, skill: (query.get('skill') ?? 'normal') as Rules['skill'] } })
  const world = (session as unknown as { world: World }).world, self = session.selfId, bot = createBot(77, 'normal')
  if (query.has('stage')) skipTo(world, num('stage', 1))
  const hud = createHud({ touch, keys: parseSettings(null).keys, device: input.device, hints: { grapple: true, ability: true }, onHintUsed() {}, onPause() {}, onScores: () => hud.toggle(), onPickClass: (c) => session.setClass(c), onPickSlot: (n) => input.slot?.(n) })
  ui.appendChild(hud.el)
  session.onEvents((ev) => { renderer.events(ev, self); hud.events(ev, self); audio.events(ev, self, { pos: renderer.aim().from, yaw: input.camera.yaw }) })
  let watched: World['foes'][number] | undefined
  const step = () => {
    const view = session.view(), thought = has('auto') ? bot.think(world, self) : null
    if (thought) { input.camera.yaw = thought.yaw; input.camera.pitch = thought.pitch }
    const seen = query.has('watch') && (watched = world.foes.find((f) => f.id === watched?.id) ?? world.foes.find((f) => f.kind === query.get('watch'))), me = world.players.find((p) => p.id === self)
    const thing = query.get('watch') === 'job' ? world.objective.mission?.things?.[0] : undefined, spot = seen || thing
    if (spot && me) {
      const a = spot.yaw + num('side', 0.5), d = num('dist', 6), x = spot.pos.x - Math.sin(a) * d, z = spot.pos.z - Math.cos(a) * d
      if (Math.hypot(me.pos.x - spot.pos.x, me.pos.z - spot.pos.z) > d * 2 || me.pos.y < spot.pos.y - 3) Object.assign(me, { pos: { x, y: Math.max(map.heightAt(x, z), spot.pos.y), z }, vel: { x: 0, y: 0, z: 0 } })
      me.hp = 100
      input.camera.yaw = Math.atan2(me.pos.x - spot.pos.x, me.pos.z - spot.pos.z)
      input.camera.pitch = num('pitch', 0.05)
    }
    const i = thought ?? input.sample(view, self, renderer), boss = world.foes.find((f) => f.kind === 'boss')
    session.sendInput({ moveX: i.moveX, moveZ: i.moveZ, yaw: i.yaw, pitch: i.pitch, buttons: i.buttons })
    if (boss && query.has('bosshp')) { boss.life = Math.min(boss.life, boss.max * num('bosshp', 1)); boss.hp = boss.life / boss.max }
    if (boss && has('win') && world.tick > 60) hurtFoe(world, [], boss, null, 1e6, true, boss.pos)
    if (has('lose') && me) { world.objective.mission!.lives = 0; if (world.tick === 90) for (const p of world.players) damage(world, [], p, null, 999, 'foe') }
  }
  for (let n = 0; n < num('ff', 0) * 30; n++) step()
  let last = performance.now(), due = 0, frames = 0
  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (!has('still') || frames < 40) for (due += dt; due > 1 / 30; due -= 1 / 30) step()
    const view = session.view()
    if (!has('auto')) input.frame(view, self, dt)
    renderer.frame(view, self, input.camera, dt)
    hud.update(view, self, input.camera, 0, innerHeight)
    input.usable = hud.usable
    window.__stats = { ...renderer.stats(), foes: view.foes.length, stage: view.objective.mission?.stage }
    if (++frames === 3) void renderer.ready?.then(() => { window.__ready = true })
    requestAnimationFrame(loop)
  }
  Object.assign(window, { __mission: { world, self, cam: () => renderer.aim().from } })
  requestAnimationFrame(loop)
}
