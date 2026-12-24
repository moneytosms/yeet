// ?demo=1 : a hand-made scene with an animated fake match. &cam=third|first|top &time=<s> &touch=1 &drive=1
import { ISLAND } from '../shared/map.ts'
import { PLAYER } from '../shared/constants.ts'
import { propBoxes } from '../shared/props.ts'
import { Button, type GameEvent, type MapDef, type Player, type PropId, type Snapshot, type Vec3, type WeaponId } from '../shared/types.ts'
import { createControls } from './input/index.ts'
import type { CameraMode } from './render/api.ts'
import { createRenderer } from './render/index.ts'

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

function heightAt(x: number, z: number): number {
  const wobble = Math.sin(x * 0.09) * 3 + Math.cos(z * 0.11) * 3 + Math.sin((x + z) * 0.05) * 4
  const r = Math.hypot(x, z * 1.08) + wobble
  const hill = (cx: number, cz: number, rad: number, h: number) => h * smooth(rad, rad * 0.25, Math.hypot(x - cx, z - cz))
  const rolling = (Math.sin(x * 0.13 + 1) * Math.cos(z * 0.12) * 0.7 + 0.7) * smooth(20, 34, Math.hypot(x, z))
  const land = 1 + rolling + hill(-34, -28, 26, 7) + hill(38, -10, 20, 4) + hill(20, 42, 18, 3)
  return -4 + (land + 4) * smooth(82, 60, r)
}

export function demoMap(): MapDef {
  const at = (x: number, z: number): Vec3 => ({ x, y: heightAt(x, z), z })
  const props: MapDef['props'] = []
  const put = (model: PropId, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0, y = heightAt(x, z)) => props.push({ model, pos: { x, y, z }, rot })
  put('house_a', -13, -9); put('house_b', 13, -14); put('tower', 5, -27); put('warehouse', 24, 8, 1)
  put('container', -17, 7, 1); put('container', -17, 10.2, 1); put('crate', -6, 1); put('crate', -4.5, 1.2, 1); put('crate', -5.3, 1.1, 0, heightAt(-5, 1) + 1.4)
  put('barrel', 6, -3); put('barrel', 7, -3.4); put('barrel', 6.4, -2.2)
  put('sandbags', 4, 3); put('sandbags', -3, -13); put('wall', -20, -20); put('wall', 17, -2, 1)
  for (let i = 0; i < 5; i++) put('fence', -22 + i * 4, -2)
  put('lamp', -7, -5); put('lamp', 8, -8); put('ramp', -10, 17, 3); put('bridge', -46, 10, 1, 0.2)
  put('dock', 4, 66, 0, -0.5); put('boat', 9, 71, 0, -1.5); put('rock_a', -24, 16); put('rock_a', 30, -24, 1); put('rock_b', 9, 9)
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2, r = 14 + Math.sqrt(rand()) * 54
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z)
    if (h < -0.6 || props.some((p) => Math.hypot(p.pos.x - x, p.pos.z - z) < 6) || (Math.abs(x) < 9 && z > -20 && z < 24)) continue
    const k = rand()
    put(h < 0.6 ? (k < 0.75 ? 'palm' : 'rock_b') : k < 0.42 ? 'pine' : k < 0.72 ? 'bush' : k < 0.86 ? 'palm' : k < 0.94 ? 'rock_b' : 'rock_a', x, z, (Math.floor(rand() * 4) % 4) as 0)
  }
  return {
    id: 'island', look: ISLAND.look, places: [], ziplines: [], pads: [], vents: [], lava: [], radius: 75, waterY: -1, heightAt, props, boxes: props.flatMap(propBoxes), spawns: [],
    vehicleSpawns: [{ pos: at(9, 5), yaw: 0.6 }, { pos: at(-30, 30), yaw: 2 }],
    pickups: [{ kind: 'health', pos: at(-3, 6) }, { kind: 'shotgun', pos: at(3.2, -5) }, { kind: 'sniper', pos: at(-7, -15) }, { kind: 'rocket', pos: at(11, -1) }],
    hills: [{ pos: at(0, -12), radius: 5 }], flags: [at(-8, 4), at(12, -24)],
  }
}

function makePlayer(id: number, name: string, team: 1 | 2, weapon: WeaponId): Player {
  return {
    id, name, team, weapon, cls: 'trooper', hook: null, zip: null, hookWait: 0, abilityWait: 0, bot: id > 1, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false,
    hp: 100, alive: true, ammo: { [weapon]: 20 }, reloading: false, vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0,
  }
}

export async function run(canvas: HTMLCanvasElement, ui: HTMLElement, query: URLSearchParams) {
  const map = demoMap()
  const renderer = await createRenderer(canvas, map)
  const cam = query.get('cam')
  const controls = createControls(canvas, ui, map, {
    mode: cam === 'first' || cam === 'top' ? (cam as CameraMode) : 'third',
    touch: query.get('touch') === '1' ? true : undefined,
  })
  const driving = query.get('drive') === '1'
  addEventListener('resize', () => renderer.resize())
  if (!controls.touch) {
    const cross = document.createElement('div')
    cross.style.cssText = 'position:fixed;left:50%;top:50%;width:4px;height:4px;margin:-3px;border-radius:50%;background:#fff;border:1px solid #0008;pointer-events:none'
    if (cam !== 'top') ui.appendChild(cross)
  }

  const names = ['You', 'Maya', 'Rook', 'Juno', 'Tamsin', 'Bram', 'Ivo', 'Nell']
  const teams = [1, 1, 2, 2, 1, 2, 1, 2] as const
  const guns: WeaponId[] = ['rifle', 'shotgun', 'rifle', 'sniper', 'rifle', 'rocket', 'rifle', 'rifle']
  const players = names.map((n, i) => makePlayer(i + 1, n, teams[i], guns[i]))
  const self = players[0]
  self.pos = { x: 0, y: heightAt(0, 12), z: 12 }
  let selfVy = 0

  const view: Snapshot = {
    tick: 0, mapId: 'island', gadgets: [], chaos: null, mode: 'tdm', phase: 'playing', timeLeft: 200, teamScores: [0, 12, 9], winner: null, players,
    vehicles: map.vehicleSpawns.map((s, i) => ({ id: i + 1, pos: { ...s.pos }, yaw: s.yaw, vel: { x: 0, y: 0, z: 0 }, hp: 250, alive: true, seats: [null, null] })),
    projectiles: [{ id: 1, kind: 'rocket', owner: 6, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } }],
    pickups: map.pickups.map((p, i) => ({ id: i + 1, kind: p.kind, pos: p.pos, available: true })),
    objective: {
      hill: { pos: map.hills[0].pos, radius: map.hills[0].radius, team: 1, contested: false },
      flags: map.flags.map((pos) => ({ pos, carrier: null, home: true })),
      zone: { x: 0, z: 0, radius: 46 },
    },
  }

  /** Puts a player at a point on the ground and derives velocity from the last one. */
  const place = (p: Player, x: number, z: number, dt: number, up = 0) => {
    const y = heightAt(x, z) + up
    if (dt > 0) p.vel = { x: (x - p.pos.x) / dt, y: (y - p.pos.y) / dt, z: (z - p.pos.z) / dt }
    p.pos = { x, y, z }
  }
  const face = (p: Player, x: number, z: number) => { p.yaw = Math.atan2(-(x - p.pos.x), -(z - p.pos.z)) }

  function animate(t: number, dt: number) {
    const [, maya, rook, juno, tamsin, bram, ivo, nell] = players
    const circle = (p: Player, cx: number, cz: number, r: number, speed: number) => {
      const a = (t * speed) / r
      place(p, cx + Math.cos(a) * r, cz + Math.sin(a) * r, dt)
      p.yaw = Math.atan2(Math.sin(a), -Math.cos(a))
    }
    circle(maya, -4, 2, 3.2, 5)
    circle(rook, 2, -9, 6, 9)
    const hop = Math.max(0, Math.sin(t * 2.6))
    place(juno, 4.5, -1, dt, hop * 1.3)
    juno.grounded = hop < 0.02
    face(juno, 0, 12)
    tamsin.sliding = t % 2.4 < 1.3
    place(tamsin, -7 + (t % 2.4) * 3.4, 6, t % 2.4 < dt ? 0 : dt)
    tamsin.yaw = -Math.PI / 2
    place(bram, -5.5, -7, dt)
    face(bram, 0, 12)
    bram.reloading = t % 4 < 2
    place(nell, 2.6, 5.5, dt)
    face(nell, 0, 12)
    nell.alive = (t + 2) % 6 < 4

    const car = view.vehicles[0]
    const a = t * 0.45, x = 17 + Math.cos(a) * 9, z = 17 - Math.sin(a) * 9
    car.pos = { x, y: heightAt(x, z), z }
    car.yaw = Math.atan2(Math.sin(a), Math.cos(a))
    car.vel = { x: -Math.sin(a) * 4.05 * 2, y: 0, z: -Math.cos(a) * 4.05 * 2 }
    car.seats = [ivo.id, driving ? self.id : null]
    ivo.vehicle = car.id
    ivo.pos = { ...car.pos }
    ivo.yaw = car.yaw
    if (driving) { self.vehicle = car.id; self.seat = 1; self.pos = { ...car.pos } }

    const r = view.projectiles[0]
    const k = (t % 2) / 2
    r.pos = { x: -18 + k * 34, y: 4.5, z: -16 + k * 4 }
    r.vel = { x: 17, y: 0, z: 2 }
  }

  const chest = (p: Player): Vec3 => ({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z })
  const jitter = (v: Vec3, s: number): Vec3 => ({ x: v.x + (Math.random() - 0.5) * s, y: v.y + (Math.random() - 0.5) * s, z: v.z + (Math.random() - 0.5) * s })
  const every = (t: number, dt: number, period: number, offset = 0) => Math.floor((t + offset) / period) !== Math.floor((t - dt + offset) / period)

  function happenings(t: number, dt: number, firing: boolean): GameEvent[] {
    const ev: GameEvent[] = []
    const shoot = (by: Player, to: Vec3) => ev.push({ t: 'shot', by: by.id, weapon: by.weapon, from: chest(by), to: [to] })
    if (every(t, dt, 0.11) && (firing || t % 2.2 < 0.6)) {
      const { from, dir } = renderer.aim()
      const far = controls.camera.mode === 'top' ? { x: self.pos.x - Math.sin(self.yaw) * 14, y: self.pos.y + 1, z: self.pos.z - Math.cos(self.yaw) * 14 } : { x: from.x + dir.x * 24, y: from.y + dir.y * 24, z: from.z + dir.z * 24 }
      shoot(self, jitter(far, 0.8))
    }
    if (every(t, dt, 0.14) && t % 3 < 1) shoot(players[2], jitter(chest(players[1]), 1.6))
    if (every(t, dt, 1.5, 0.3)) shoot(players[3], jitter(chest(players[1]), 2))
    if (every(t, dt, 0.5) && players[7].alive) ev.push({ t: 'hit', by: self.id, to: players[7].id, dmg: 17, head: false, pos: chest(players[7]) })
    if (every(t, dt, 2.7, 0.2)) ev.push({ t: 'boom', pos: { x: -9, y: heightAt(-9, -3) + 0.6, z: -3 } })
    return ev
  }

  let time = Number(query.get('time') ?? 3)
  let last = performance.now(), acc = 0, frames = 0
  let firing = false
  animate(time, 0)

  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    time += dt
    view.tick = Math.floor(time * 30)
    view.timeLeft = Math.max(0, 200 - time)
    animate(time, dt)
    controls.frame(view, self.id, dt)
    for (acc += dt; acc >= 1 / 30; acc -= 1 / 30) {
      const i = controls.sample(view, self.id, renderer)
      firing = (i.buttons & Button.Fire) !== 0
      self.yaw = i.yaw
      self.pitch = i.pitch
      // Toy movement so the controls can be tried: ground following, no collision.
      if (self.vehicle === null) {
        const speed = i.buttons & Button.Aim ? PLAYER.aim : i.buttons & Button.Sprint ? PLAYER.sprint : PLAYER.walk
        const s = Math.sin(i.yaw), c = Math.cos(i.yaw), step = speed / 30
        const x = self.pos.x + (i.moveX * c - i.moveZ * s) * step, z = self.pos.z + (-i.moveX * s - i.moveZ * c) * step
        if (i.buttons & Button.Jump && self.grounded) { selfVy = PLAYER.jump; self.grounded = false }
        selfVy -= PLAYER.gravity / 30
        let y = self.pos.y + selfVy / 30
        const floor = heightAt(x, z)
        if (self.grounded || y <= floor) { y = floor; selfVy = 0; self.grounded = true }
        self.vel = { x: (x - self.pos.x) * 30, y: selfVy, z: (z - self.pos.z) * 30 }
        self.pos = { x, y, z }
        self.sliding = (i.buttons & Button.Slide) !== 0
      }
    }
    renderer.events(happenings(time, dt, firing), self.id)
    renderer.frame(view, self.id, controls.camera, dt)
    window.__stats = renderer.stats()
    if (++frames === 3) window.__ready = true
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}
