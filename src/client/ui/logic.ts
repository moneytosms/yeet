// The parts of the interface that need no page.
import { BOSS_NAMES } from '../../shared/boss.ts'
import { CLASSES, goalOf, LENGTH_MODES, MODES, OPEN_MODES } from '../../shared/constants.ts'
import { MAPS, READY, type MapPick } from '../../shared/maps.ts'
import { CODE_RE, NAME_MAX } from '../../shared/protocol.ts'
import { cleanRules, DEFAULT_RULES } from '../../server/sim.ts'
import type { ClassId, GadgetKind, MapId, MatchLength, ModeId, Player, Rules, Snapshot, Team, Vec3, WeaponId } from '../../shared/types.ts'
import { CONTROL_DEFAULTS, parseControls } from '../input/keys.ts'
import type { Settings } from './deps.ts'

export const MODE_IDS = OPEN_MODES
export const CLASS_IDS = Object.keys(CLASSES) as ClassId[]
export const MAP_PICKS: MapPick[] = [...READY, 'shuffle']

export const WEAPON_NAMES: Record<WeaponId, string> = {
  rifle: 'Rifle', shotgun: 'Shotgun', sniper: 'Sniper', rocket: 'Rocket launcher',
  smg: 'SMG', lmg: 'Machine gun', burst: 'Burst rifle', pistol: 'Pistol',
  duck: 'Duck launcher', blower: 'Air cannon', claws: 'Claws', bonk: 'Bonk',
}
/** What each class swings. */
export const BONK_NAMES: Record<ClassId, string> = {
  trooper: 'Frying pan', scout: 'Flipper', sniper: 'Trowel', heavy: 'Rolling pin', engineer: 'Plunger', medic: 'Crutch',
}
export const GADGET_NAMES: Record<GadgetKind, string> = {
  bomb: 'Party bomb', decoy: 'Decoy', shield: 'Shield wall', turret: 'Turret', heal: 'Heal field',
}

export const stepMode = (mode: ModeId, by: number) => MODE_IDS[(MODE_IDS.indexOf(mode) + by + MODE_IDS.length) % MODE_IDS.length]
export const stepMapPick = (pick: MapPick, by: number) => MAP_PICKS[(MAP_PICKS.indexOf(pick) + by + MAP_PICKS.length) % MAP_PICKS.length]
/** Per-map preview card images under public/maps/<id>.webp. */
export const MAP_THUMBS: Partial<Record<MapId, string>> = {
  island: 'maps/island.webp',
  volcano: 'maps/volcano.webp',
  canyon: 'maps/canyon.webp',
  city: 'maps/city.webp',
}

/** Tiny inline 24x14 WebP previews sampled from public/maps/*.webp so cards show map colours immediately. */
export const MAP_PREVIEWS: Record<MapId, string> = {
  island: 'data:image/webp;base64,UklGRqYAAABXRUJQVlA4IJoAAACwBACdASoYAA4APqlEnEkmI6KhMAgAwBUJbACdMoGv/gPK6XObjL2zjGOs+aOgAP7yA+z+SwVexG/9ovx1lzCgpgUpjMIXj9MMrYEdOQ27inp8IfO5kzfgm1Ab6hfmiEgz55oGrFugK1VOnzDn/U7KAdAWZSyjIX7p+jZKlZbe5nqlrZDYtFFdsKm6G2xjGaQgwlSaKIFT/oAA',
  volcano: 'data:image/webp;base64,UklGRpQAAABXRUJQVlA4IIgAAABQBACdASoYAA4APqlEm0kmI6KhMAgAwBUJYgCdMoMYAD0xd1o0eo/MPZ8gAP7nk4CrHiJDv5IF4kNrLCCP3r6zFXtNJ9qT709d9+ERj1RTnE07oQixo+MUgqkqf9xR2KwwNP8CiJdlVpivKIyh3RA/HY9occGmUfisV1vRZQp8JEe35N93AAAA',
  canyon: 'data:image/webp;base64,UklGRqgAAABXRUJQVlA4IJwAAAAwBACdASoYAA4APqlCm0kmI6KhMAgAwBUJYgCdMoAlwRf09NMz/+C6BQAA/vHQ7hG2QvWz6uUbG77fOGzI1HMC2IWJxS1ppCrROSoceOzYuvy4aLSPjIv5plifLgTAv0r0UY13BMBYvf2FQiCssJRyUERbWjVztFQ2x5JPc445qrBSerL/ZRaXCi5IYCIht/IYq3C+AdOQUIxyQAA=',
  city: 'data:image/webp;base64,UklGRpoAAABXRUJQVlA4II4AAACQBACdASoYAA4APqlEnEkmI6KhMAgAwBUJZACdMoMjbEmjAtCRsd3/sUvp3SAA/vLDUFaiOZ+Kx9dsihQkupunS4VP+yfvPa61Y40HiACF22Fp/YLac/knI56ZSdLA/MIKzSFSwHv/bL2OWKtAk0yCM/M2DGtu3lbCiSTLXOnMw5y5WFkE85ku4gSe8gAA',
}

/** Short punchy line (<= 6 words) for every mode card, ready for all nine modes. */
export const MODE_LINES: Record<ModeId, string> = {
  ffa: 'Everyone out for themselves',
  tdm: `Two teams, first to ${MODES.tdm.target}`,
  koth: 'Hold the hill to score',
  ctf: 'Steal the flag, run home',
  zone: 'One life, shrinking circle',
  gungame: 'New gun every single kill',
  infection: 'Run fast or join them',
  duckball: 'Launch the giant rubber duck',
  missions: 'Beat waves of wind-up ducks',
}

const NAME_A = ['Soggy', 'Turbo', 'Bouncy', 'Crispy', 'Wobble', 'Bonk', 'Grumpy', 'Spicy', 'Sneaky', 'Peppy', 'Clunky', 'Toasty', 'Dizzy', 'Brisk', 'Plucky', 'Zippy']
const NAME_B = ['Duck', 'Goose', 'Turnip', 'Badger', 'Pigeon', 'Sprout', 'Pretzel', 'Biscuit', 'Ferret', 'Waffle', 'Noodle', 'Crab', 'Walrus', 'Muffin', 'Otter', 'Taco']

/** Fun arcade name within NAME_MAX so first-time players can click Play immediately. */
export function randomName(rand: () => number = Math.random): string {
  for (let i = 0; i < 8; i++) {
    const a = NAME_A[Math.floor(rand() * NAME_A.length) % NAME_A.length]
    const b = NAME_B[Math.floor(rand() * NAME_B.length) % NAME_B.length]
    const full = `${a}${b}`
    if (full.length <= NAME_MAX) return full
  }
  return 'BonkDuck'
}

export { DEFAULT_RULES }

export function parseRules(raw: string | null): Rules {
  let v: unknown = {}
  try { v = JSON.parse(raw ?? '{}') } catch { /* start from defaults */ }
  return { ...DEFAULT_RULES, ...cleanRules(v) }
}

export function parseMode(raw: string | null): ModeId {
  return raw && MODE_IDS.includes(raw as ModeId) ? raw as ModeId : 'ffa'
}

/** Concise plain-English goal text for a mode and match length, e.g. "First to 25, 6 min". */
export function lengthSummary(mode: ModeId, length: MatchLength): string {
  const { target, seconds } = goalOf(mode, length)
  const mins = Math.max(1, Math.round(seconds / 60))
  const time = `${mins} min`
  if (mode === 'zone') return `Last standing, ${time}`
  if (mode === 'infection') return `Survive ${time}`
  if (mode === 'missions') return `5 stages, ${time}`
  if (mode === 'koth') return `First to ${target} s, ${time}`
  if (mode === 'ctf' || mode === 'duckball') return `First to ${target}, ${time}`
  if (mode === 'gungame') return `${target} guns, ${time}`
  return `First to ${target}, ${time}`
}

/** Plain-English count of players/bots in a lobby of `count` total slots. */
export function playersSummary(count: number, humans = 1): string {
  const bots = Math.max(0, count - humans)
  if (count <= 1) return 'Just you, no bots'
  if (bots === 0) return `${count} players, no bots`
  return `${count} total · ${bots} ${bots === 1 ? 'bot' : 'bots'}`
}

/** Full one-line explanation of what the selected mode + rules mean. */
export function rulesSummary(mode: ModeId, rules: Rules, humans = 1): string {
  const goal = lengthSummary(mode, LENGTH_MODES.includes(mode) ? rules.length : 'normal')
  const crew = playersSummary(rules.players, humans)
  return `${goal} · ${crew}`
}

export const mapPickLabel = (pick: MapPick) => pick === 'shuffle' ? 'Shuffle' : MAPS[pick].name
export const mapPickLine = (pick: MapPick) => pick === 'shuffle' ? 'Every map in turn' : MAPS[pick].line

export function parseMapPick(raw: string | null): MapPick {
  return raw && MAP_PICKS.includes(raw as MapPick) ? raw as MapPick : 'shuffle'
}

export function parseClass(raw: string | null): ClassId {
  return raw && CLASS_IDS.includes(raw as ClassId) ? raw as ClassId : 'trooper'
}

/** Simple 1..5 comparison marks for class cards (Health and Speed only; ability wait is shown as plain seconds). */
export function classMarks(cls: ClassId): { hp: number; speed: number; ready: number } {
  const d = CLASSES[cls]
  const scale = (v: number, lo: number, hi: number) => Math.max(1, Math.min(5, Math.round(1 + ((v - lo) / (hi - lo)) * 4)))
  return {
    hp: scale(d.hp, 85, 130),
    speed: scale(d.speed, 0.85, 1.15),
    ready: scale(22 - d.cooldown, 2, 16),
  }
}

/** Plain-word descriptor for class cards; returns null for middle-of-the-pack stats. */
export function classStatWord(kind: 'health' | 'speed', cls: ClassId): string {
  const d = CLASSES[cls]
  if (kind === 'health') return d.hp >= 120 ? 'Tough' : d.hp <= 95 ? 'Light' : 'Steady'
  return d.speed >= 1.1 ? 'Fast' : d.speed >= 1.04 ? 'Quick' : d.speed <= 0.92 ? 'Slow' : 'Steady'
}

/** Plain cooldown text next to the ability name, e.g. "12 s wait". */
export const abilityWaitText = (cls: ClassId): string => `${CLASSES[cls].cooldown} s wait`

/** How long a chaos event slams in large before docking beside the timer. */
export const CHAOS_SLAM_MS = 2000

/** Edge speed streak strength (0..1) while grappling, ziplining, or falling fast. */
export function speedStreakIntensity(me: Player | undefined): number {
  if (!me || !me.alive) return 0
  const speed = Math.hypot(me.vel.x, me.vel.y, me.vel.z)
  if (me.hook !== null) return Math.max(0.7, Math.min(1, speed / 26))
  // The scout's dash: without streaks it was hard to tell that anything happened.
  if (me.cls === 'scout' && me.vehicle === null && Math.hypot(me.vel.x, me.vel.z) > 18) return 0.85
  if (me.zip !== null) return Math.max(0.62, Math.min(1, speed / 20))
  if (!me.grounded && me.vel.y < -12) return Math.max(0.18, Math.min(1, (-me.vel.y - 12) / 14))
  return 0
}

/** Picks at most one on-screen hint at a time in priority order. */
export function pickHint(o: {
  click: boolean
  buggy: 'enter' | 'exit' | null
  teach: 'grapple' | 'ability' | 'camera' | null
  cls: ClassId
  touch: boolean
}): string | null {
  if (o.click) return 'Click to aim'
  if (o.buggy) return `${o.touch ? 'Tap Use' : 'Press F'} to ${o.buggy === 'exit' ? 'get out' : 'get in the buggy'}`
  if (o.teach) return firstTimeHint(o.teach, o.cls, o.touch)
  return null
}

/** VITE_SERVER when set, otherwise the page's own origin. No trailing slash. */
export const serverAddress = (env: string | undefined, origin: string) => (env || origin).replace(/\/+$/, '')
export const inviteLink = (server: string, code: string) => `${server}/?room=${code}`

/** The code in what somebody typed or pasted (a code or a whole link), or null. */
export function parseCode(text: string): string | null {
  const s = text.trim()
  const code = (/[?&]room=([^&#]*)/i.exec(s)?.[1] ?? s).replace(/\s/g, '').toUpperCase()
  return CODE_RE.test(code) ? code : null
}

export const cleanName = (name: string) => name.trim().slice(0, NAME_MAX).trim()

/** A sentence for the player from whatever went wrong. */
export function explain(reason: string): string {
  if (/no room/i.test(reason)) return 'There is no room with that code. Check it with whoever sent it.'
  if (/full/i.test(reason)) return 'That room is full. It holds 8 players.'
  if (/connection lost/i.test(reason)) return 'The connection was lost.'
  if (/could not connect|fetch|network|load failed|could not create/i.test(reason)) return 'The server could not be reached. Check your connection and try again.'
  return reason
}

export const DEFAULT_SETTINGS: Settings = { sensitivity: 1, volume: 0.8, quality: 'auto', camera: 'first', leftHanded: false, ...CONTROL_DEFAULTS }

export function parseSettings(raw: string | null): Settings {
  let v: Partial<Settings> = {}
  try { v = JSON.parse(raw ?? '{}') ?? {} } catch { /* start from the defaults */ }
  const num = (n: unknown, min: number, max: number, or: number) => typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : or
  const one = <T>(x: unknown, all: T[], or: T) => all.includes(x as T) ? x as T : or
  const d = DEFAULT_SETTINGS
  return {
    sensitivity: num(v.sensitivity, 0.2, 3, d.sensitivity),
    volume: num(v.volume, 0, 1, d.volume),
    quality: one(v.quality, ['auto', 'low', 'medium', 'high'], d.quality),
    camera: one(v.camera, ['third', 'first', 'top'], d.camera),
    leftHanded: v.leftHanded === true,
    ...parseControls(v),
  }
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Angle of a point seen from `from` looking along yaw: 0 ahead, positive to the right. */
export function bearing(from: Vec3, yaw: number, to: { x: number; z: number }): number {
  const x = to.x - from.x, z = to.z - from.z
  return Math.atan2(x * Math.cos(yaw) - z * Math.sin(yaw), -x * Math.sin(yaw) - z * Math.cos(yaw))
}

export const teamName = (team: Team) => team === 1 ? 'Terracotta' : 'Teal'
export const ranked = (players: Player[]) => [...players].sort((a, b) => b.score - a.score || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id)

/** The headline of the results screen. */
export function verdict(s: Snapshot, selfId: number): string {
  if (s.mode === 'missions') return s.winner?.team === 1 ? `${BOSS_NAMES[s.mapId]} is beaten!` : `The ducks win. You reached stage ${Math.min(5, s.teamScores[1] + 1)} of 5`
  const me = s.players.find((p) => p.id === selfId)
  if (s.winner?.team) return me?.team === s.winner.team ? 'Your team wins' : `${teamName(s.winner.team)} wins`
  if (s.winner?.player !== undefined) return s.winner.player === selfId ? 'You win' : `${s.players.find((p) => p.id === s.winner!.player)?.name ?? 'Someone'} wins`
  return 'Draw'
}

/** Same reach as the simulation's Use button. */
const REACH = 3.2

export function buggyHint(s: Snapshot, me: Player): 'enter' | 'exit' | null {
  if (!me.alive) return null
  if (me.vehicle !== null) return 'exit'
  const near = s.vehicles.some((v) => v.alive && v.seats.includes(null)
    && Math.hypot(v.pos.x - me.pos.x, v.pos.y - me.pos.y, v.pos.z - me.pos.z) < REACH
    && !(me.team && s.players.some((p) => p.vehicle === v.id && p.team !== me.team)))
  return near ? 'enter' : null
}

export interface Marker { label: string; angle: number; distance: number; dy: number; team: Team }

export function markers(s: Snapshot, me: Player): Marker[] {
  const mark = (label: string, to: Vec3, team: Team = 0): Marker => ({
    label,
    angle: bearing(me.pos, me.yaw, to),
    distance: Math.round(Math.hypot(to.x - me.pos.x, to.z - me.pos.z)),
    dy: Math.round(to.y - me.pos.y),
    team,
  })
  const { hill, flags, zone, mission } = s.objective
  const out: Marker[] = []
  if (mission?.goal) {
    const keys = (mission.things ?? []).filter((t) => t.kind === 'key'), mine = keys.some((k) => k.carrier === me.id)
    // With a key in hand only the way back matters; without one, the nearest key does.
    const free = mine ? [] : keys.filter((k) => k.carrier === null).sort((a, b) => Math.hypot(a.pos.x - me.pos.x, a.pos.z - me.pos.z) - Math.hypot(b.pos.x - me.pos.x, b.pos.z - me.pos.z)).slice(0, 2)
    if (free.length) out.push(...free.map((k) => mark('Key', k.pos, 1)))
    else out.push(mark(mine ? 'Bring the key here' : mission.boss ? mission.boss.name : (mission.things ?? []).some((t) => t.kind === 'cart') ? 'Cart' : 'Goal', mission.goal.pos, 1))
  }
  if (hill) out.push(mark(hill.contested ? 'Hill, contested' : hill.team ? (hill.team === me.team ? 'Hill, yours' : 'Hill, theirs') : 'Hill', hill.pos, hill.team))
  if (flags) out.push(...flags.map((f, i) => {
    const mine = me.team === i + 1
    const state = f.carrier === me.id ? ', carried by you' : f.carrier !== null ? ', taken' : f.home ? '' : ', dropped'
    return mark(`${mine ? 'Your' : 'Enemy'} flag${state}`, f.pos, (i + 1) as Team)
  }))
  if (zone) {
    const outside = Math.hypot(zone.x - me.pos.x, zone.z - me.pos.z) - zone.radius
    const m = mark(outside > 0 ? 'Get back inside' : 'Zone centre', { x: zone.x, y: me.pos.y, z: zone.z })
    out.push(outside > 0 ? { ...m, distance: Math.ceil(outside) } : m)
  }
  return out
}

/** First-time hint strings, one each for grapple, class ability and camera. */
export function firstTimeHint(kind: 'grapple' | 'ability' | 'camera', cls: ClassId, touch: boolean): string {
  if (kind === 'grapple') return touch ? 'Hook: hold to swing, tap to zip' : 'E: hold to swing, tap to zip'
  if (kind === 'camera') return touch ? 'Cam button switches view' : 'V: switch camera'
  const ability = CLASSES[cls].ability
  return touch ? `Tap Skill for ${ability}` : `Q: ${ability}`
}
