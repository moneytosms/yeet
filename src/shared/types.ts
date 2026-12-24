// Contracts shared by simulation, server and client. Units: metres, seconds, radians. Y is up.
// Yaw 0 faces -Z and grows counter-clockwise: forward = (-sin yaw, 0, -cos yaw), right = (cos yaw, 0, -sin yaw).

export interface Vec3 { x: number; y: number; z: number }

export type ModeId = 'ffa' | 'tdm' | 'koth' | 'ctf' | 'zone'
export type WeaponId = 'rifle' | 'shotgun' | 'sniper' | 'rocket'
export type PickupKind = 'health' | 'shotgun' | 'sniper' | 'rocket'
/** 0 means no team (free-for-all, zone). */
export type Team = 0 | 1 | 2

export const Button = { Fire: 1, Jump: 2, Sprint: 4, Slide: 8, Reload: 16, Use: 32, Aim: 64, Next: 128 } as const

/** One simulation tick of intent. moveX/moveZ are -1..1 relative to yaw: moveZ 1 is forward, moveX 1 is right. */
export interface Input {
  seq: number
  moveX: number
  moveZ: number
  yaw: number
  /** Positive looks up. */
  pitch: number
  /** Bitmask of Button. */
  buttons: number
  /** Server tick the player was seeing, used for lag compensation. */
  viewTick: number
}

export interface Player {
  id: number
  name: string
  bot: boolean
  team: Team
  /** Feet position. */
  pos: Vec3
  vel: Vec3
  yaw: number
  pitch: number
  grounded: boolean
  sliding: boolean
  hp: number
  alive: boolean
  weapon: WeaponId
  /** Rounds in the magazine per owned weapon. A missing key means not owned. */
  ammo: Partial<Record<WeaponId, number>>
  reloading: boolean
  vehicle: number | null
  /** 0 drives, 1 rides and shoots. */
  seat: 0 | 1
  kills: number
  deaths: number
  score: number
  /** Last input applied, for client reconciliation. */
  lastSeq: number
}

export interface Vehicle {
  id: number
  pos: Vec3
  yaw: number
  vel: Vec3
  hp: number
  alive: boolean
  seats: [number | null, number | null]
}

export interface Projectile { id: number; owner: number; pos: Vec3; vel: Vec3 }
export interface Pickup { id: number; kind: PickupKind; pos: Vec3; available: boolean }

/** Mode data the client draws. Unused fields stay undefined. */
export interface Objective {
  /** King of the hill: current hill, and who holds it. */
  hill?: { pos: Vec3; radius: number; team: Team; contested: boolean }
  /** Capture the flag: index 0 is team 1's flag, index 1 is team 2's. */
  flags?: { pos: Vec3; carrier: number | null; home: boolean }[]
  /** Shrinking zone. */
  zone?: { x: number; z: number; radius: number }
}

/** Everything a client needs to draw one moment. */
export interface Snapshot {
  tick: number
  mode: ModeId
  phase: 'playing' | 'results'
  /** Seconds left in this phase. */
  timeLeft: number
  /** Index by team; index 0 unused. */
  teamScores: [number, number, number]
  /** Winning player id or team, set in results. Null means a draw. */
  winner: { player?: number; team?: Team } | null
  players: Player[]
  vehicles: Vehicle[]
  projectiles: Projectile[]
  pickups: Pickup[]
  objective: Objective
}

export type GameEvent =
  | { t: 'shot'; by: number; weapon: WeaponId; from: Vec3; to: Vec3[] }
  | { t: 'hit'; by: number; to: number; dmg: number; head: boolean; pos: Vec3 }
  | { t: 'kill'; by: number | null; to: number; weapon: WeaponId | 'buggy' | 'zone' | 'fall' }
  | { t: 'boom'; pos: Vec3 }
  | { t: 'pickup'; by: number; kind: PickupKind; pos: Vec3 }
  | { t: 'spawn'; id: number }
  | { t: 'reload'; by: number }
  | { t: 'jump'; by: number }
  | { t: 'objective'; text: string; team: Team }
  | { t: 'phase'; phase: 'playing' | 'results' }

/** Axis-aligned solid. */
export interface Box { min: Vec3; max: Vec3 }

/** rot counts quarter turns counter-clockwise seen from above. */
export interface Prop { model: PropId; pos: Vec3; rot: 0 | 1 | 2 | 3 }

export type PropId =
  | 'house_a' | 'house_b' | 'tower' | 'warehouse' | 'dock' | 'boat' | 'container' | 'crate' | 'barrel'
  | 'wall' | 'fence' | 'sandbags' | 'palm' | 'pine' | 'bush' | 'rock_a' | 'rock_b' | 'lamp' | 'bridge' | 'ramp'

export interface MapDef {
  /** Land radius in metres; players beyond it are pushed back or drown. */
  radius: number
  waterY: number
  heightAt(x: number, z: number): number
  /** 1 on a road, 0 off it. Only used for looks. */
  roadAt?(x: number, z: number): number
  props: Prop[]
  /** World-space solids, derived from props. */
  boxes: Box[]
  spawns: { pos: Vec3; yaw: number; team: Team }[]
  vehicleSpawns: { pos: Vec3; yaw: number }[]
  pickups: { kind: PickupKind; pos: Vec3 }[]
  hills: { pos: Vec3; radius: number }[]
  flags: [Vec3, Vec3]
}
