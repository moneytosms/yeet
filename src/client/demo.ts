// ?demo=1 : a staged scene for looking at and for screenshots.
// map=island|volcano|canyon|city|test  x= z= (y=)  yaw= pitch= : where you stand on a real map
// scene=match|classes|guns|gadgets|routes|swing|event|fall|bodies|build|menu : what happens in front of you
// scene=build: all 72 pieces standing, the front ones cracked; kind=wall|floor|ramp turn=0..3 shows the next one.
// cls=<class> weapon=<gun> aim=1 cam=third|first|top drive=1 touch=1 time=<s> chaos=<event>
// scene=mission: a real mission; see mission-demo.ts for its switches.
// look=<map>: another map's light on this one. night=1 air=ash|dust|rain quality=low|medium|high calm=1 still=1 (time stands)
// scene=swing: the hook held down with the real movement, heading go=, seen from the side with side=<m>. time= is when.
// swap=<map>: change to that map once drawn, to check that worlds swap cleanly.
import { CLASSES, PLAYER, WEAPONS, ZIP } from '../shared/constants.ts'
import { ISLAND } from '../shared/map.ts'
import { getMap, MAP_IDS } from '../shared/maps.ts'
import { Moved, movePlayer } from '../shared/movement.ts'
import { BALL_RADIUS, getPitch } from '../shared/pitches.ts'
import { propBoxes } from '../shared/props.ts'
import { Button, type ChaosKind, type ClassId, type GadgetKind, type GameEvent, type MapDef, type MapId, type MapLook, type PieceKind, type Player, type PropId, type Snapshot, type Vec3, type WeaponId } from '../shared/types.ts'
import { createControls } from './input/index.ts'
import type { CameraMode } from './render/api.ts'
import { createCrosshair } from './ui/crosshair.ts'
import { createRenderer } from './render/index.ts'
import { rayWorld } from '../shared/space.ts'
import { floorBelow } from './render/near.ts'

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** A tall, wide island with every kind of route on it: the hardest thing the renderer has to draw. */
export function testMap(): MapDef {
  const heightAt = (x: number, z: number) => {
    const wobble = Math.sin(x * 0.09) * 3 + Math.cos(z * 0.11) * 3 + Math.sin((x + z) * 0.05) * 6
    const r = Math.hypot(x, z) + wobble, peak = Math.hypot(x, z + 85)
    const rolling = (Math.sin(x * 0.07 + 1) * Math.cos(z * 0.06) + 1) * 1.6 * smooth(20, 40, Math.hypot(x, z - 10))
    const mountain = 58 * smooth(78, 14, peak) - 20 * smooth(15, 9, peak)
    const mesa = 17 * smooth(27, 24, Math.hypot(x - 62, z - 8)) + 11 * smooth(23, 20, Math.hypot(x + 58, z - 4))
    return -4 + (5 + rolling + mountain + mesa) * smooth(176, 150, r)
  }
  const at = (x: number, z: number, up = 0): Vec3 => ({ x, y: heightAt(x, z) + up, z })
  const props: MapDef['props'] = []
  const put = (model: PropId, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0, y = heightAt(x, z)) => props.push({ model, pos: { x, y, z }, rot })
  put('house_a', -13, -9); put('house_b', 13, -14); put('tower', 5, -27); put('warehouse', 24, 8, 1)
  put('container', -17, 7, 1); put('container', -17, 10.2, 1); put('crate', -6, 1); put('crate', -4.5, 1.2, 1); put('crate', -5.3, 1.1, 0, heightAt(-5, 1) + 1.4)
  put('barrel', 6, -3); put('barrel', 7, -3.4); put('sandbags', 4, 3); put('wall', -20, -20); put('lamp', -7, -5); put('lamp', 8, -8); put('lamp', -9, 8); put('lamp', 11, 5)
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const far = (x: number, z: number, d: number) => props.every((p) => Math.hypot(p.pos.x - x, p.pos.z - z) > d)
  // Villages, then trees and rocks.
  for (let i = 0; i < 70; i++) {
    const a = rand() * 6.3, r = 45 + rand() * 95, x = Math.cos(a) * r, z = Math.sin(a) * r
    if (heightAt(x, z) > 0.3 && Math.abs(heightAt(x + 4, z) - heightAt(x - 4, z)) < 2 && far(x, z, 11)) put((['house_a', 'house_b', 'warehouse', 'tower'] as const)[i % 4], x, z, (i % 4) as 0)
  }
  for (let i = 0; i < 1100; i++) {
    const a = rand() * 6.3, r = 14 + Math.sqrt(rand()) * 150, x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z), k = rand()
    if (h < -0.6 || !far(x, z, 5) || (Math.abs(x) < 9 && z > -20 && z < 24)) continue
    put(h < 1.5 ? (k < 0.75 ? 'palm' : 'rock_b') : k < 0.4 ? 'pine' : k < 0.6 ? 'bush' : k < 0.8 ? 'crate' : k < 0.9 ? 'rock_b' : 'rock_a', x, z, (Math.floor(rand() * 4) % 4) as 0)
  }
  return {
    id: 'island', look: ISLAND.look, places: [], radius: 170, waterY: -1, heightAt, props, boxes: props.flatMap(propBoxes),
    roadAt: (x, z) => smooth(3.4, 2.4, Math.abs(z - 27 - Math.sin(x * 0.05) * 6)),
    ziplines: [{ a: at(44, 4, 2.6), b: at(6, 16, 2.8) }, { a: at(-40, 2, 2.6), b: at(-8, 16, 2.8) }, { a: at(10, -68, 3), b: at(14, 6, 3) }],
    pads: [{ pos: at(-5, 5), radius: 1.2, vel: { x: 0, y: 17, z: -8 } }, { pos: at(33, 14), radius: 1.2, vel: { x: 9, y: 22, z: -1 } }],
    vents: [{ pos: at(9, -1), radius: 1.6, top: 22 }, { pos: at(-30, 14), radius: 1.6, top: 20 }],
    lava: [{ pos: at(0, -85, 1.2), radius: 10 }, { pos: at(-13, 24, 0.12), radius: 5 }],
    spawns: [{ pos: at(0, 12), yaw: 0, team: 0 }], vehicleSpawns: [{ pos: at(9, 5), yaw: 0.6 }, { pos: at(-30, 30), yaw: 2 }],
    pickups: [{ kind: 'health', pos: at(-3, 6) }, { kind: 'duck', pos: at(3.2, -5) }, { kind: 'blower', pos: at(-7, -15) }, { kind: 'rocket', pos: at(11, -1) }],
    hills: [{ pos: at(0, -12), radius: 5 }], flags: [at(-8, 4), at(12, -24)],
  }
}

const NAMES = ['You', 'Maya', 'Rook', 'Juno', 'Tamsin', 'Bram', 'Ivo', 'Nell'], TEAMS = [1, 1, 2, 2, 1, 2, 1, 2] as const
const CLS = Object.keys(CLASSES) as ClassId[], GUNS = Object.keys(WEAPONS) as WeaponId[], GADGETS: GadgetKind[] = ['bomb', 'decoy', 'shield', 'turret', 'heal']

function makePlayer(i: number): Player {
  const cls = CLS[i % CLS.length], weapon = CLASSES[cls].guns[0]
  return {
    id: i + 1, name: NAMES[i], team: TEAMS[i], cls, weapon, hook: null, zip: null, hookWait: 0, abilityWait: 0, bot: i > 0, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0,
    grounded: true, sliding: false, hp: 100, alive: true, guns: [...CLASSES[cls].guns], ammo: { [weapon]: 20 }, spare: { [weapon]: WEAPONS[weapon].spare }, reloading: false, reload: 0, vehicle: null, seat: 0, kills: 0, deaths: i, score: 0, lastSeq: 0,
  }
}

export async function run(canvas: HTMLCanvasElement, ui: HTMLElement, query: URLSearchParams) {
  if (query.get('scene') === 'mission') return (await import('./mission-demo.ts')).run(canvas, ui, query)
  const num = (key: string, or: number) => (query.has(key) ? Number(query.get(key)) : or)
  const has = (key: string) => query.get(key) === '1'
  const named = query.get('map') as MapId | 'test' | null, scene = query.get('scene') ?? 'match'
  const base = named && named !== 'test' ? getMap(named) : testMap()
  const light = query.get('look') as MapId | null
  const map: MapDef = { ...base, look: { ...(light ? getMap(light).look : base.look), ...(has('night') ? { ...NIGHT } : {}), ...(query.has('air') ? { air: query.get('air') as MapLook['air'] } : {}) } }
  const renderer = await createRenderer(canvas, map)
  if (query.has('quality')) renderer.setQuality(query.get('quality') as 'high')
  if (has('calm')) renderer.reduceMotion = true
  const cam = query.get('cam')
  const controls = createControls(canvas, ui, map, { mode: cam === 'first' || cam === 'top' ? (cam as CameraMode) : 'third', touch: has('touch') ? true : undefined })
  addEventListener('resize', () => renderer.resize())
  const cross = scene === 'menu' ? null : createCrosshair()
  if (cross) ui.appendChild(cross.el)

  // Where the scene plays: on the test map the middle, elsewhere the first spawn unless told.
  const spawn = map.spawns[0], home = { x: num('x', spawn.pos.x), z: num('z', spawn.pos.z) }, yaw0 = num('yaw', spawn.yaw)
  controls.camera.yaw = yaw0
  controls.camera.pitch = num('pitch', -0.08)
  const high = num('y', query.has('x') ? 500 : spawn.pos.y + 1)
  const floor = (x: number, z: number) => floorBelow(map, x, high, z)
  /** A place `ahead` metres in front of the start and `right` of it. */
  const spot = (ahead: number, right: number, up = 0): Vec3 => {
    const x = home.x - Math.sin(yaw0) * ahead + Math.cos(yaw0) * right, z = home.z - Math.cos(yaw0) * ahead - Math.sin(yaw0) * right
    return { x, y: floor(x, z) + up, z }
  }

  const players = NAMES.map((_, i) => makePlayer(i)), self = players[0]
  if (query.has('cls')) { self.cls = query.get('cls') as ClassId; self.weapon = CLASSES[self.cls].guns[0] }
  if (query.has('weapon')) self.weapon = query.get('weapon') as WeaponId
  self.guns = [...new Set([...CLASSES[self.cls].guns, self.weapon])]
  if (self.weapon !== 'bonk') self.ammo = { [self.weapon]: query.has('reload') ? 0 : WEAPONS[self.weapon].mag }
  self.spare = { [self.weapon]: num('spare', WEAPONS[self.weapon].spare) }
  if (query.has('reload')) Object.assign(self, { reloading: true, reload: num('reload', 0) })
  self.pos = spot(0, 0)
  const driving = has('drive'), chaos = query.get('chaos') as ChaosKind | null
  let selfVy = 0

  const view: Snapshot = {
    tick: 0, mapId: map.id, gadgets: [], foes: [], build: false, length: 'normal', pieces: [], chaos: null, mode: scene === 'match' ? 'tdm' : 'ffa', phase: 'playing', timeLeft: 200, teamScores: [0, 12, 9], winner: null, players,
    vehicles: map.vehicleSpawns.map((s, i) => ({ id: i + 1, pos: { ...s.pos }, yaw: s.yaw, vel: { x: 0, y: 0, z: 0 }, hp: 250, alive: true, seats: [null, null] })),
    projectiles: [], pickups: map.pickups.map((p, i) => ({ id: i + 1, kind: p.kind, pos: p.pos, available: true })), objective: {},
  }

  const place = (p: Player, to: Vec3, dt: number, up = 0) => {
    const y = to.y + up
    if (dt > 0) p.vel = { x: (to.x - p.pos.x) / dt, y: (y - p.pos.y) / dt, z: (to.z - p.pos.z) / dt }
    p.pos = { x: to.x, y, z: to.z }
  }
  const face = (p: Player, to: Vec3) => { p.yaw = Math.atan2(p.pos.x - to.x, p.pos.z - to.z) }
  const stand = (p: Player, ahead: number, right: number) => { place(p, spot(ahead, right), 0); p.vel = { x: 0, y: 0, z: 0 }; face(p, self.pos) }
  const chest = (p: Player): Vec3 => ({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z })
  const jitter = (v: Vec3, s: number): Vec3 => ({ x: v.x + (Math.random() - 0.5) * s, y: v.y + (Math.random() - 0.5) * s, z: v.z + (Math.random() - 0.5) * s })
  const gone = (p: Player) => { p.pos = { x: 0, y: -60, z: 0 }; p.alive = false; p.deaths = 0 }
  let ev: GameEvent[] = []

  /** Kills on a clock: down for 3 of every 5 seconds. */
  const dying = (p: Player, t: number, dt: number, by: Player, weapon: WeaponId | 'lava' | 'bomb', offset: number) => {
    const was = p.alive
    p.alive = (t + offset) % 5 < 2
    if (was && !p.alive && dt > 0) { p.deaths++; ev.push({ t: 'kill', by: by.id, to: p.id, weapon }) }
  }
  const every = (t: number, dt: number, period: number, offset = 0) => Math.floor((t + offset) / period) !== Math.floor((t - dt + offset) / period)
  /** A thing that bounces: height and vertical speed, on a clock. */
  const bounce = (t: number, top: number, g = 20) => { const T = 2 * Math.sqrt((2 * top) / g), k = t % T; return { y: Math.sqrt(2 * g * top) * k - (g * k * k) / 2, v: Math.sqrt(2 * g * top) - g * k } }

  /** Real movement for the swing scene, a tick at a time. */
  let swung = -1
  const swinger = query.has('side') ? players[1] : self
  const SCENES: Record<string, (t: number, dt: number) => void> = {
    menu() {},
    match(t, dt) {
      const [, maya, rook, juno, tamsin, bram, ivo, nell] = players
      const circle = (p: Player, ahead: number, right: number, r: number, speed: number) => {
        const a = (t * speed) / r
        place(p, spot(ahead + Math.sin(a) * r, right + Math.cos(a) * r), dt)
        p.yaw = Math.atan2(-p.vel.x, -p.vel.z)
      }
      circle(maya, 10, -4, 3.2, 5)
      circle(rook, 21, 2, 6, 9)
      const hop = Math.max(0, Math.sin(t * 2.6))
      place(juno, spot(13, 4.5), dt, hop * 1.3)
      juno.grounded = hop < 0.02
      face(juno, self.pos)
      const k = t % 2.4
      tamsin.sliding = k < 1.3
      place(tamsin, spot(6, -7 + k * 3.4), k < dt ? 0 : dt)
      tamsin.yaw = yaw0 - Math.PI / 2
      stand(bram, 19, -5.5)
      bram.reloading = t % 4 < 2
      stand(nell, 6.5, 2.6)
      dying(nell, t, dt, self, self.weapon, 0)
      const car = view.vehicles[0]
      if (car) {
        const a = t * 0.45, to = spot(-5 + Math.sin(a) * 9, 17 + Math.cos(a) * 9)
        if (dt > 0) { car.vel = { x: (to.x - car.pos.x) / dt, y: 0, z: (to.z - car.pos.z) / dt }; car.yaw = Math.atan2(-car.vel.x, -car.vel.z) }
        car.pos = to
        car.seats = [ivo.id, driving ? self.id : null]
        ivo.vehicle = car.id
        ivo.pos = { ...car.pos }
        ivo.yaw = car.yaw
        if (driving) { self.vehicle = car.id; self.seat = 1; self.pos = { ...car.pos } }
      } else stand(ivo, 12, 12)
      const shoot = (by: Player, to: Vec3) => ev.push({ t: 'shot', by: by.id, weapon: by.weapon, from: chest(by), to: [to] })
      if (every(t, dt, 0.14) && t % 3 < 1) shoot(rook, jitter(chest(maya), 1.6))
      if (every(t, dt, 1.5, 0.3)) shoot(juno, jitter(chest(maya), 2))
      if (every(t, dt, 0.5) && nell.alive) ev.push({ t: 'hit', by: self.id, to: nell.id, dmg: 17, head: false, pos: chest(nell) })
      if (every(t, dt, 2.7, 0.2)) ev.push({ t: 'boom', pos: spot(15, -9, 0.6) })
      const r = (t % 2) / 2, from = spot(28, -18), to = spot(24, 16)
      view.projectiles = [{ id: 1, kind: 'rocket', owner: 6, pos: { x: from.x + (to.x - from.x) * r, y: from.y + 4.5, z: from.z + (to.z - from.z) * r }, vel: { x: to.x - from.x, y: 0, z: to.z - from.z } }]
    },
    /** All six in a row, turning. */
    classes(t) {
      players.forEach((p, i) => { if (i) { if (i > 6) return gone(p); p.cls = CLS[i - 1]; p.weapon = CLASSES[p.cls].guns[0]; p.team = has('teams') ? TEAMS[i] : 0; stand(p, 4.2, (i - 3.5) * 1.35); p.yaw += t * num('spin', 0) } })
    },
    guns() {
      const from = num('from', 0)
      players.forEach((p, i) => { if (i) { if (i > 5) return gone(p); p.weapon = GUNS[(from + i - 1) % GUNS.length]; p.guns = [p.weapon, GUNS[(from + i + 1) % GUNS.length]]; stand(p, 3.6, (i - 3) * 1.6); p.yaw += i % 2 ? 1.1 : 3.6 } })
      // And as they lie when dropped
      view.pickups = GUNS.flatMap((kind, i) => (kind === 'claws' || kind === 'bonk' ? [] : [{ id: 500 + i, kind, pos: spot(1 + (i % 2) * 0.9, (i - 4.5) * 0.62), available: true, rounds: 5 }]))
    },
    gadgets(t, dt) {
      players.slice(1).forEach((p, i) => { if (i < 5) stand(p, 9, (i - 2) * 3.6); else gone(p) })
      const only = query.get('gadget') as GadgetKind | null, list = only ? [only] : GADGETS
      view.gadgets = list.map((kind, i) => {
        const at = spot(only ? 5 : 6, only ? 0 : (i - 2) * 4)
        return { id: i + 1, kind, owner: 3, team: 2, pos: kind === 'decoy' ? spot(7 + Math.sin(t) * 4, 7 + Math.cos(t) * 4) : at, yaw: kind === 'decoy' ? yaw0 - t + Math.PI : kind === 'turret' ? yaw0 + Math.PI + Math.sin(t) : yaw0 + 0.3, hp: 100, left: 6 - (t % 6) }
      })
      const turret = view.gadgets.find((g) => g.kind === 'turret')
      if (turret && every(t, dt, 0.25) && t % 3 < 1.5) ev.push({ t: 'shot', by: 3, weapon: 'smg', from: { x: turret.pos.x, y: turret.pos.y + 0.9, z: turret.pos.z }, to: [spot(0, -6, 0.2)] })
      if (every(t, dt, 6)) for (const g of view.gadgets) ev.push({ t: 'gone', kind: g.kind, pos: g.pos })
    },
    /** One on the rope, one on the zipline, one on a pad, and the ducks. */
    routes(t, dt) {
      const [, a, b, c, d] = players
      for (const p of players.slice(5)) gone(p)
      const k = (t % 2.4) / 1.6, from = spot(9, -6), hook = spot(26, -7, 13)
      a.hook = k < 1 ? hook : null
      const s = Math.max(0, Math.min(1, k * 1.25 - 0.25)) ** 1.4 * 0.86
      place(a, { x: from.x + (hook.x - from.x) * s, y: from.y + (hook.y - from.y) * s, z: from.z + (hook.z - from.z) * s }, dt)
      a.grounded = s === 0
      a.yaw = yaw0
      const line = map.ziplines[0]
      if (line) {
        const z = (t * 0.22) % 1
        b.zip = 0
        b.grounded = false
        place(b, { x: line.a.x + (line.b.x - line.a.x) * z, y: line.a.y + (line.b.y - line.a.y) * z - ZIP.hang, z: line.a.z + (line.b.z - line.a.z) * z }, dt)
        b.yaw = Math.atan2(line.a.x - line.b.x, line.a.z - line.b.z)
      }
      const pad = map.pads[0]
      if (pad) {
        const u = t % 2.2, y = pad.vel.y * u - 11.5 * u * u
        if (every(t, dt, 2.2)) ev.push({ t: 'pad', by: c.id, pos: pad.pos })
        place(c, { x: pad.pos.x + pad.vel.x * u, y: Math.max(pad.pos.y, pad.pos.y + y), z: pad.pos.z + pad.vel.z * u }, dt)
        c.grounded = y <= 0
      }
      stand(d, 8, 6)
      view.projectiles = [0, 1, 2].map((i) => {
        const hop = bounce(t + i * 0.37, 1.5 + i * 0.5), at = spot(6, 1 + i * 1.4, 0.25 + hop.y)
        return { id: 10 + i, kind: 'duck', owner: 5, pos: at, vel: { x: -3, y: hop.v, z: 2 } }
      })
    },
    swing(t) {
      for (const p of players.slice(1)) if (p !== swinger) gone(p)
      if (swung < 0) { swinger.pos = spot(0, 0); swung = 0 }
      for (; swung < Math.floor(t * 30); swung++) {
        const did = movePlayer(swinger, { seq: 0, viewTick: 0, moveX: 0, moveZ: 1, yaw: num('go', yaw0), pitch: 0.15, buttons: Button.Sprint | Button.Grapple }, map)
        if (did & Moved.Hook && swinger.hook) ev.push({ t: 'hook', by: swinger.id, pos: { ...swinger.hook } })
      }
      if (swinger === self) return
      const out = num('side', 8)
      self.pos = { x: swinger.pos.x + Math.sin(yaw0) * out, y: swinger.pos.y - 0.6, z: swinger.pos.z + Math.cos(yaw0) * out }
      self.vel = { x: 0, y: 0, z: 0 }
    },
    /** An event in full swing. */
    event(t, dt) {
      view.chaos = { kind: chaos ?? 'bigheads', left: 20 }
      players.slice(1).forEach((p, i) => {
        if (chaos === 'speed') { const a = t * 1.6 + i * 0.9; place(p, spot(10 + Math.sin(a) * 6, Math.cos(a) * 8), dt); p.yaw = Math.atan2(-p.vel.x, -p.vel.z) }
        else if (chaos === 'moon') { const hop = bounce(t + i * 0.5, 5, 7); place(p, spot(8 + (i % 3) * 3, (i - 3) * 2.4), dt, hop.y); p.grounded = false; face(p, self.pos) }
        else stand(p, 5 + (i % 3) * 2, (i - 3) * 2)
        if (chaos === 'rockets') p.weapon = 'rocket'
      })
      if (chaos === 'bumper' && every(t, dt, 0.35)) { const p = players[1 + (Math.floor(t / 0.35) % 6)]; ev.push({ t: 'hit', by: 1, to: p.id, dmg: 10, head: false, pos: chest(p) }) }
    },
    fall(t, dt) {
      players.slice(1).forEach((p, i) => { const hop = bounce(t + i * 0.8, 14); place(p, spot(11, (i - 3) * 2.6), dt, hop.y); p.grounded = false; face(p, self.pos) })
    },
    bodies(t, dt) {
      players.slice(1).forEach((p, i) => { stand(p, 7 + (i % 2) * 2, (i - 3) * 2.2); dying(p, t, dt, self, (['shotgun', 'sniper', 'rifle', 'bomb', 'lava', 'shotgun', 'smg'] as const)[i], has('together') ? 0 : i * 0.6) })
    },
    build(t) {
      view.build = true
      const c = { x: Math.round(spot(9, 0).x / 3) * 3, z: Math.round(spot(9, 0).z / 3) * 3 }, y = Math.round(floor(c.x, c.z) * 10) / 10
      const put = (kind: PieceKind, x: number, up: number, z: number, rot = 0) => {
        const id = view.pieces.length + 1, broken = id % 7
        if (id <= 72) view.pieces.push({ id, kind, pos: { x: c.x + x, y: y + up, z: c.z + z }, rot: rot as 0, owner: 1 + (id >> 3) % 8, team: TEAMS[(id >> 3) % 8], hp: broken > 3 ? 1 - (broken - 3) * 0.25 : 1 })
      }
      if (!view.pieces.length && t > until - 0.5) {
        for (let i = -1; i <= 1; i++) { put('wall', i * 3, 0, 0, 0); put('ramp', i * 6, 0, 7.5, 0); put('floor', i * 3, 2.8, -1.5); put('wall', i * 3, 3, 0) }
        for (let r = 0; view.pieces.length < 72; r++) for (let i = -3; i <= 3; i++) { put('wall', i * 3, 0, -6 - r * 3, 0); put((['floor', 'ramp'] as const)[(i + r) & 1], i * 3, (i + r) & 1 ? 0 : 2.8, -7.5 - r * 3, r & 3) }
      }
      if (query.has('kind')) controls.camera.build ??= { kind: query.get('kind') as PieceKind, turn: num('turn', 0), plan: null }
      for (const p of players.slice(1)) gone(p)
    },
    duckball(t, dt) {
      view.mode = 'duckball'
      view.teamScores = [0, 3, 2]
      const pitch = getPitch(map)
      const chute = has('chute')
      const bob = chute ? 10 : Math.abs(Math.sin(t * 2.2)) * 0.6
      const ballPos = chute
        ? { x: pitch.center.x, y: pitch.center.y + 11, z: pitch.center.z }
        : spot(10, 0, BALL_RADIUS + bob)
      const ballVel = chute ? { x: 0, y: -6, z: 0 } : { x: Math.sin(yaw0 + 0.65) * 6, y: 0, z: Math.cos(yaw0 + 0.65) * 6 }
      const g0 = pitch.goals[0], g1 = pitch.goals[1]
      view.objective = {
        ball: {
          pos: ballPos,
          vel: ballVel,
          radius: BALL_RADIUS,
          goals: [
            has('goal') ? { pos: spot(22, 0), yaw: yaw0, width: 14, height: 7 } : g0,
            g1,
          ],
        },
      }
      if (every(t, dt, 2.0)) ev.push({ t: 'bounce', pos: ballPos, power: 0.75 })
      if (has('goal') && every(t, dt, 4.0, 1.0)) ev.push({ t: 'goal', team: 1, by: self.id, pos: spot(22, 0, 2) })
      stand(players[1], 14, -5); stand(players[2], 14, 5)
      for (const p of players.slice(3)) gone(p)
    },
  }

  const until = num('time', 3)
  let time = has('still') ? Math.max(0, until - 0.8) : until, last = performance.now(), acc = 0, frames = 0
  const act = SCENES[scene] ?? SCENES.match, still = has('still')
  if (chaos) view.chaos = { kind: chaos, left: 20 }
  act(time, 0)

  const loop = (now: number) => {
    const real = Math.max(0, Math.min(0.05, (now - last) / 1000)), dt = still ? Math.min(real, Math.max(0, until - time)) : real
    last = now
    time += dt
    view.tick = Math.floor(time * 30)
    view.timeLeft = Math.max(0, 200 - time)
    ev = []
    act(time, dt)
    controls.frame(view, self.id, real)
    if (has('aim')) controls.camera.aiming = true
    let buttons = 0
    for (acc += real; acc >= 1 / 30; acc -= 1 / 30) {
      const i = controls.sample(view, self.id, renderer)
      buttons |= i.buttons
      self.yaw = i.yaw
      self.pitch = i.pitch
      if (self.vehicle !== null || scene === 'swing') continue
      // Toy movement so the controls can be tried: no collision.
      const speed = i.buttons & Button.Aim ? PLAYER.aim : i.buttons & Button.Sprint ? PLAYER.sprint : PLAYER.walk
      const s = Math.sin(i.yaw), c = Math.cos(i.yaw), step = speed / 30
      const x = self.pos.x + (i.moveX * c - i.moveZ * s) * step, z = self.pos.z + (-i.moveX * s - i.moveZ * c) * step
      if (i.buttons & Button.Jump && self.grounded) { selfVy = PLAYER.jump; self.grounded = false }
      selfVy -= PLAYER.gravity / 30
      let y = self.pos.y + selfVy / 30
      const land = floorBelow(map, x, self.pos.y + 1, z)
      if (self.grounded || y <= land) { y = land; selfVy = 0; self.grounded = true }
      self.vel = { x: (x - self.pos.x) * 30, y: selfVy, z: (z - self.pos.z) * 30 }
      self.pos = { x, y, z }
      self.sliding = (i.buttons & Button.Slide) !== 0
    }
    if (every(time, dt, Math.max(0.11, WEAPONS[self.weapon].interval)) && (buttons & Button.Fire || (has('fire') && time % 2.2 < 0.9))) {
      const { from, dir } = renderer.aim(), far = rayWorld(map, from, dir, 60)
      ev.push({ t: 'shot', by: self.id, weapon: self.weapon, from: chest(self), to: [{ x: from.x + dir.x * far, y: from.y + dir.y * far, z: from.z + dir.z * far }] })
    }
    renderer.events(ev, self.id)
    cross?.events(ev, self.id)
    if (scene === 'menu') renderer.orbit(view, num('yaw', 0.6), dt)
    else renderer.frame(view, self.id, controls.camera, dt)
    cross?.update(view, self.id, controls.camera, controls.cross, renderer)
    window.__stats = renderer.stats()
    if (++frames === 3) {
      const next = query.get('swap') as MapId | null
      if (next && MAP_IDS.includes(next)) void renderer.setMap(getMap(next)).then(() => renderer.setMap(map)).then(() => { window.__ready = true })
      else void renderer.ready?.then(() => { window.__ready = true })
    }
    requestAnimationFrame(loop)
  }
  // For measuring scripts, which stand in many places in turn.
  Object.assign(window, { __demo: { view, self, cam: controls.camera, radius: map.radius, floor: (x: number, z: number) => floorBelow(map, x, 500, z), fire: (e: GameEvent) => renderer.events([e], self.id) } })
  requestAnimationFrame(loop)
}

const NIGHT: Partial<MapLook> = {
  night: true, skyTop: 0x0c1720, skyLow: 0x2b4650, haze: 0x24383f, sunColour: 0xa9cfe0, sunPower: 0.9, ambientSky: 0x6f9aa8, ambientGround: 0x3b3a36, ambientPower: 0.55, sun: { x: -0.4, y: 0.5, z: -0.7 }, waterDeep: 0x0f2c36, waterShallow: 0x1f5a5e,
}
