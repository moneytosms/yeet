// Contracts shared by simulation, server and client. Units: metres, seconds, radians. Y is up.
// Yaw 0 faces -Z and grows counter-clockwise: forward = (-sin yaw, 0, -cos yaw), right = (cos yaw, 0, -sin yaw).

import type { IslandPropId } from './props/island.ts'
import type { VolcanoPropId } from './props/volcano.ts'
import type { CanyonPropId } from './props/canyon.ts'
import type { CityPropId } from './props/city.ts'

export interface Vec3 { x: number; y: number; z: number }

export type ModeId = 'ffa' | 'tdm' | 'koth' | 'ctf' | 'zone' | 'gungame' | 'infection' | 'duckball' | 'missions'
export type MapId = 'island' | 'volcano' | 'canyon' | 'city'
/** rocket, duck and blower are power weapons: found on the map, never part of a class. `duck` lobs bouncing explosive ducks, `blower` is an air cannon that only shoves. `claws` is what the infected hit with: a mode hands it out. `bonk` is the silly thing each class swings: everybody without claws has it, and it is never in `guns`. */
export type WeaponId = 'rifle' | 'smg' | 'shotgun' | 'lmg' | 'burst' | 'sniper' | 'pistol' | 'rocket' | 'duck' | 'blower' | 'claws' | 'bonk'
export type ClassId = 'trooper' | 'scout' | 'sniper' | 'heavy' | 'engineer' | 'medic'
export type PickupKind = 'health' | Exclude<WeaponId, 'claws' | 'bonk'>
/** What a class ability leaves in the world. `bomb` is the trooper's party bomb: it throws everyone, hurts little. */
export type GadgetKind = 'bomb' | 'decoy' | 'shield' | 'turret' | 'heal'
/** Short match-wide events. moon: low gravity. bigheads: heads and head hits are huge. bumper: every hit shoves hard. rockets: everyone holds one. speed: everyone runs far faster. */
export type ChaosKind = 'moon' | 'bigheads' | 'bumper' | 'rockets' | 'speed'
/** How good the bots are. 'normal' is a mix. */
export type BotSkill = 'easy' | 'normal' | 'hard'
/** What the host can switch besides mode and map. */
export type MatchLength = 'short' | 'normal' | 'long'
/** `players` is how many people and bots together: bots fill up to it, and 1 means no bots. `length` scales score and time, see `goalOf`. */
export interface Rules { build: boolean; skill: BotSkill; players: number; length: MatchLength }

/** Enemies of the missions mode: wind-up ducks. nipper: small, fast, bites. gunner: shoots. roller: big and slow, barrels through. flyer: drops things from above. boss: one per map. nest: stands still and hatches more. */
export type FoeKind = 'nipper' | 'gunner' | 'roller' | 'flyer' | 'boss' | 'nest'
export interface Foe {
  id: number
  kind: FoeKind
  /** Feet, or the lowest point of a flyer. */
  pos: Vec3
  yaw: number
  /** Share of full health, 0 to 1. */
  hp: number
  /** What the client animates. wind: about to attack, so players can see it coming. */
  act: 'walk' | 'wind' | 'hit' | 'stun'
}

export type PieceKind = 'wall' | 'floor' | 'ramp'
/** Something a player built. Stands on a 3 m grid. */
export interface Piece {
  id: number
  kind: PieceKind
  /** Middle of the bottom. */
  pos: Vec3
  /** Quarter turns, as for props. A ramp rises the way it faces: rot 0 towards -Z. */
  rot: 0 | 1 | 2 | 3
  owner: number
  team: Team
  /** Share of full health, 0 to 1. */
  hp: number
}

/** 0 means no team (free-for-all, zone). */
export type Team = 0 | 1 | 2

export const Button = { Fire: 1, Jump: 2, Sprint: 4, Slide: 8, Reload: 16, Use: 32, Aim: 64, Next: 128, Grapple: 256, Ability: 512,
  /** Places a piece, when the room allows building. PieceA and PieceB say which: neither is a wall, A a floor, B a ramp. */
  Build: 1024, PieceA: 2048, PieceB: 4096,
  /** Straight to a gun: the two of your class, then the one you picked up. Prev steps back where Next steps on. */
  Slot1: 8192, Slot2: 16384, Slot3: 32768, Prev: 65536,
  /** Sent with Build: quarter turns away from the way you face, as two bits. */
  TurnA: 131072, TurnB: 262144,
  /** How much quiet help the device gets, as two bits: an index into HELP.angles. */
  HelpA: 524288, HelpB: 1048576,
  /** A quick swing without putting the gun away, and the thing you swing as your weapon. */
  Melee: 2097152, Slot4: 4194304 } as const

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
  /** What is carried, in slot order: the class's two guns, then the one picked up. The sim fills it from `ammo` every tick. */
  guns: WeaponId[]
  /** Rounds in the magazine per owned weapon. A missing key means not owned. Keys stand in slot order. */
  ammo: Partial<Record<WeaponId, number>>
  /** Rounds carried besides the magazine. A missing key never runs out. A client is only told its own. */
  spare: Partial<Record<WeaponId, number>>
  reloading: boolean
  /** Share of the reload done, 0 to 1, or of the shell going in. 0 when not reloading. */
  reload: number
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

/** cork, egg, magma and taxi come from the ducks of the missions mode: owner 0, or the player who blew them back. */
export interface Projectile { id: number; kind: 'rocket' | 'duck' | 'bomb' | 'cork' | 'egg' | 'magma' | 'taxi'; owner: number; pos: Vec3; vel: Vec3 }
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
/** `rounds` is set on a gun somebody dropped: what is left in it. A gun that belongs to the map is full. */
export interface Pickup { id: number; kind: PickupKind; pos: Vec3; available: boolean; rounds?: number }

/** Mode data the client draws. Unused fields stay undefined. */
export interface Objective {
  /** King of the hill: current hill, and who holds it. */
  hill?: { pos: Vec3; radius: number; team: Team; contested: boolean }
  /** Capture the flag: index 0 is team 1's flag, index 1 is team 2's. */
  flags?: { pos: Vec3; carrier: number | null; home: boolean }[]
  /** Shrinking zone. */
  zone?: { x: number; z: number; radius: number }
  /** Duck ball: the giant duck, and the goal each team attacks (index 0 is where team 1 scores). */
  ball?: { pos: Vec3; vel: Vec3; radius: number; goals: [Goal, Goal] }
  mission?: Mission
}
/** Stands on the ground. yaw is the way out of the goal, onto the pitch. */
export interface Goal { pos: Vec3; yaw: number; width: number; height: number }
export interface Mission {
  /** Stage in play, counted from 1. */
  stage: number
  stages: number
  /** What to do now, in a few words. */
  text: string
  /** Where to do it. */
  goal: { pos: Vec3; radius: number } | null
  /** Progress of the stage, 0 to 1. */
  done: number
  /** Respawns the team has left. */
  lives: number
  boss: { name: string; hp: number } | null
  /** Winding keys to fetch, the generator to defend, the cart to walk home. `hp` is the share left; a carried key has its carrier. */
  things?: MissionThing[]
  /** Where something is about to hurt. */
  warn?: Warning[]
}
export interface MissionThing { kind: 'key' | 'generator' | 'cart'; pos: Vec3; yaw: number; hp: number; carrier: number | null }
/** spot: lands on this disc when `done` reaches 1. wave: a ring at `radius` right now, jump it. line: about to charge this far along yaw. */
export interface Warning { kind: 'spot' | 'wave' | 'line'; pos: Vec3; radius: number; yaw: number; done: number }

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
  foes: Foe[]
  /** Whether this room allows building, and what stands. */
  build: boolean
  length: MatchLength
  pieces: Piece[]
  /** The running event and its seconds left. */
  chaos: { kind: ChaosKind; left: number } | null
  objective: Objective
}

export type GameEvent =
  | { t: 'shot'; by: number; weapon: WeaponId; from: Vec3; to: Vec3[] }
  | { t: 'hit'; by: number; to: number; dmg: number; head: boolean; pos: Vec3 }
  | { t: 'kill'; by: number | null; to: number; weapon: WeaponId | 'buggy' | 'zone' | 'fall' | 'lava' | 'bomb' | 'turret' | 'foe' | 'ball' }
  | { t: 'boom'; pos: Vec3 }
  | { t: 'pickup'; by: number; kind: PickupKind; pos: Vec3 }
  | { t: 'spawn'; id: number }
  | { t: 'reload'; by: number }
  | { t: 'jump'; by: number }
  /** Somebody swings their silly thing, and what it met a moment later. */
  | { t: 'swing'; by: number }
  | { t: 'bonk'; by: number; on: 'body' | 'back' | 'thing'; pos: Vec3 }
  /** Nothing left to shoot with that gun. Only ever raised on the device it happens on. */
  | { t: 'dry'; by: number }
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
  /** A foe was hurt, or beaten. */
  | { t: 'foehit'; by: number; to: number; dmg: number; head: boolean; pos: Vec3 }
  | { t: 'foedown'; by: number | null; kind: FoeKind; pos: Vec3 }
  /** A foe attacked: a bite, a shot, a slam. */
  | { t: 'foeact'; kind: FoeKind; pos: Vec3 }
  | { t: 'built'; by: number; pos: Vec3 }
  | { t: 'broke'; pos: Vec3 }
  /** Duck ball: the duck was struck hard, or went in. */
  | { t: 'bounce'; pos: Vec3; power: number }
  | { t: 'goal'; team: Team; by: number | null; pos: Vec3 }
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
