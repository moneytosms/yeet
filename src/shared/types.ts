// Contracts shared by simulation, server and client. Units: metres, seconds, radians. Y is up.
// Yaw 0 faces -Z and grows counter-clockwise: forward = (-sin yaw, 0, -cos yaw), right = (cos yaw, 0, -sin yaw).

import type { IslandPropId } from './props/island.ts'
import type { VolcanoPropId } from './props/volcano.ts'
import type { CanyonPropId } from './props/canyon.ts'
import type { CityPropId } from './props/city.ts'

export interface Vec3 { x: number; y: number; z: number }

export type ModeId = 'ffa' | 'tdm' | 'koth' | 'ctf' | 'zone'
export type MapId = 'island' | 'volcano' | 'canyon' | 'city'
/** The last three are power weapons: found on the map, never part of a class. `duck` lobs bouncing explosive ducks, `blower` is an air cannon that only shoves. */
export type WeaponId = 'rifle' | 'smg' | 'shotgun' | 'lmg' | 'burst' | 'sniper' | 'pistol' | 'rocket' | 'duck' | 'blower'
export type ClassId = 'trooper' | 'scout' | 'sniper' | 'heavy' | 'engineer' | 'medic'
export type PickupKind = 'health' | 'shotgun' | 'sniper' | 'rocket' | 'duck' | 'blower'
/** What a class ability leaves in the world. `bomb` is the trooper's party bomb: it throws everyone, hurts little. */
export type GadgetKind = 'bomb' | 'decoy' | 'shield' | 'turret' | 'heal'
/** Short match-wide events. moon: low gravity. bigheads: heads and head hits are huge. bumper: every hit shoves hard. rockets: everyone holds one. speed: everyone runs far faster. */
export type ChaosKind = 'moon' | 'bigheads' | 'bumper' | 'rockets' | 'speed'
/** 0 means no team (free-for-all, zone). */
export type Team = 0 | 1 | 2

export const Button = { Fire: 1, Jump: 2, Sprint: 4, Slide: 8, Reload: 16, Use: 32, Aim: 64, Next: 128, Grapple: 256, Ability: 512 } as const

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
  cls: ClassId
  /** Feet position. */
  pos: Vec3
  vel: Vec3
  yaw: number
  pitch: number
  grounded: boolean
  sliding: boolean
  /** Where the grapple hook is stuck while it pulls. */
  hook: Vec3 | null
  /** Index into the map's ziplines while riding one. */
  zip: number | null
  /** Seconds until the grapple and the class ability can be used again. 0 is ready. */
  hookWait: number
  abilityWait: number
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

export interface Projectile { id: number; kind: 'rocket' | 'duck' | 'bomb'; owner: number; pos: Vec3; vel: Vec3 }
export interface Gadget {
  id: number
  kind: GadgetKind
  owner: number
  team: Team
  pos: Vec3
  /** Shield: the way it faces. Turret: where it aims. Decoy: where it runs. */
  yaw: number
  hp: number
  /** Seconds it still lasts. */
  left: number
}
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
  mapId: MapId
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
  gadgets: Gadget[]
  /** The running event and its seconds left. */
  chaos: { kind: ChaosKind; left: number } | null
  objective: Objective
}

export type GameEvent =
  | { t: 'shot'; by: number; weapon: WeaponId; from: Vec3; to: Vec3[] }
  | { t: 'hit'; by: number; to: number; dmg: number; head: boolean; pos: Vec3 }
  | { t: 'kill'; by: number | null; to: number; weapon: WeaponId | 'buggy' | 'zone' | 'fall' | 'lava' | 'bomb' | 'turret' }
  | { t: 'boom'; pos: Vec3 }
  | { t: 'pickup'; by: number; kind: PickupKind; pos: Vec3 }
  | { t: 'spawn'; id: number }
  | { t: 'reload'; by: number }
  | { t: 'jump'; by: number }
  /** The hook bit into something. */
  | { t: 'hook'; by: number; pos: Vec3 }
  /** Thrown up by a jump pad. */
  | { t: 'pad'; by: number; pos: Vec3 }
  | { t: 'zip'; by: number }
  | { t: 'ability'; by: number; cls: ClassId; pos: Vec3 }
  /** A gadget ran out or was destroyed. */
  | { t: 'gone'; kind: GadgetKind; pos: Vec3 }
  /** A shove without damage: the air cannon or the party bomb. */
  | { t: 'shove'; pos: Vec3; dir: Vec3 }
  | { t: 'chaos'; kind: ChaosKind }
  | { t: 'objective'; text: string; team: Team }
  | { t: 'phase'; phase: 'playing' | 'results' }

/** Axis-aligned solid. */
export interface Box { min: Vec3; max: Vec3 }

/** rot counts quarter turns counter-clockwise seen from above. */
export interface Prop { model: PropId; pos: Vec3; rot: 0 | 1 | 2 | 3 }

export type PropId = IslandPropId | VolcanoPropId | CanyonPropId | CityPropId

/** How a map is lit and coloured. Colours are 0xrrggbb. */
export interface MapLook {
  skyTop: number; skyLow: number; haze: number
  /** Metres at which the haze starts and is full. */
  hazeFrom: number; hazeTo: number
  /** Direction towards the sun (or moon). */
  sun: Vec3; sunColour: number; sunPower: number; ambientSky: number; ambientGround: number; ambientPower: number
  /** Ground: three mixed surface tones, shore, road, and the two tones of steep faces. */
  ground: [number, number, number]; shore: number; road: number; cliff: [number, number]
  waterDeep: number; waterShallow: number
  /** Grass tufts on flat ground, 0 to 1. */
  tufts: number
  /** Windows, lamps and signs glow. */
  night: boolean
  /** Drifting specks. */
  air: 'none' | 'ash' | 'dust' | 'rain'
}

export interface MapDef {
  id: MapId
  look: MapLook
  /** Named areas, for the interface and tests. */
  places: { name: string; pos: Vec3; radius: number }[]
  /** Two-way cables, each end reachable on foot. Riders hang below the cable. */
  ziplines: { a: Vec3; b: Vec3 }[]
  /** Throws whoever steps on it to `vel`. */
  pads: { pos: Vec3; radius: number; vel: Vec3 }[]
  /** Columns of rising air: they carry players from pos.y up to `top`. */
  vents: { pos: Vec3; radius: number; top: number }[]
  /** Deadly pools: a disc at pos.y, hurting anyone whose feet are at or below it. */
  lava: { pos: Vec3; radius: number }[]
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
