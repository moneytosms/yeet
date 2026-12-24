// The parts of the interface that need no page.
import { MODES, WEAPONS } from '../../shared/constants.ts'
import { CODE_RE, NAME_MAX } from '../../shared/protocol.ts'
import type { ModeId, Player, Snapshot, Team, Vec3 } from '../../shared/types.ts'
import type { Settings } from './deps.ts'

export const MODE_IDS = Object.keys(MODES) as ModeId[]
export const stepMode = (mode: ModeId, by: number) => MODE_IDS[(MODE_IDS.indexOf(mode) + by + MODE_IDS.length) % MODE_IDS.length]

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

export const DEFAULT_SETTINGS: Settings = { sensitivity: 1, volume: 0.8, quality: 'auto', camera: 'third', leftHanded: false }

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

/** Gap from the centre to each crosshair arm, in pixels. kick is the extra spread from firing. */
export function crosshairGap(weapon: Player['weapon'], aiming: boolean, kick: number, height: number): number {
  const def = WEAPONS[weapon]
  const spread = (aiming ? def.aimSpread : def.spread) + kick
  // Half the screen covers about 35 degrees.
  return Math.round(Math.max(3, spread * height * 0.71))
}

export const teamName = (team: Team) => team === 1 ? 'Terracotta' : 'Teal'
export const ranked = (players: Player[]) => [...players].sort((a, b) => b.score - a.score || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id)

/** The headline of the results screen. */
export function verdict(s: Snapshot, selfId: number): string {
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

export interface Marker { label: string; angle: number; distance: number; team: Team }

export function markers(s: Snapshot, me: Player): Marker[] {
  const mark = (label: string, to: { x: number; z: number }, team: Team = 0): Marker =>
    ({ label, angle: bearing(me.pos, me.yaw, to), distance: Math.round(Math.hypot(to.x - me.pos.x, to.z - me.pos.z)), team })
  const { hill, flags, zone } = s.objective
  if (hill) return [mark(hill.contested ? 'Hill, contested' : hill.team ? (hill.team === me.team ? 'Hill, yours' : 'Hill, theirs') : 'Hill', hill.pos, hill.team)]
  if (flags) return flags.map((f, i) => {
    const mine = me.team === i + 1
    const state = f.carrier === me.id ? ', carried by you' : f.carrier !== null ? ', taken' : f.home ? '' : ', dropped'
    return mark(`${mine ? 'Your' : 'Enemy'} flag${state}`, f.pos, (i + 1) as Team)
  })
  if (zone) {
    const outside = Math.hypot(zone.x - me.pos.x, zone.z - me.pos.z) - zone.radius
    const m = mark(outside > 0 ? 'Get back inside' : 'Zone centre', zone)
    return [outside > 0 ? { ...m, distance: Math.ceil(outside) } : m]
  }
  return []
}
