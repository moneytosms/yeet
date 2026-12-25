// Shared soldier builder, exact actors.ts-style weapon attachment, bevelled pedestal,
// and per-class idle habits used by both the start-screen LobbyStage and RoomLineup.
import * as THREE from 'three'
import { CLASSES } from '../../shared/constants.ts'
import type { ClassId, MapId, Player } from '../../shared/types.ts'
import { TEAM_COLOURS } from '../render/actors.ts'
import { getMap } from '../../shared/maps.ts'
import { flat, joint, type Model } from '../render/models.ts'
import { GLOW } from '../render/pool.ts'
import { CUPPED, JOINTS, newRig, pose, rig, type JointName, type Motion } from '../render/pose.ts'

export interface BuiltSoldier {
  root: THREE.Group
  joints: Partial<Record<JointName, THREE.Group>>
  weaponPivot: THREE.Group
  /** Where the left hand goes on the gun. */
  hold: THREE.Vector3
  model: Model
  gun: THREE.Object3D | null
}

export const CONFETTI_COLOURS = [0xd95f45, 0x3c7871, 0xf6eedd, 0xf7e07f, 0x64864d, 0xb0502f]

export function classTeamColor(cls: ClassId, overrideTeam?: number): THREE.Color {
  if (overrideTeam === 1 || overrideTeam === 2) return TEAM_COLOURS[overrideTeam].clone()
  return TEAM_COLOURS[cls === 'scout' || cls === 'medic' || cls === 'sniper' ? 2 : 1].clone()
}

export function applyLobbyLights(
  mapId: MapId,
  hemi: THREE.HemisphereLight,
  key: THREE.DirectionalLight,
  rim: THREE.DirectionalLight,
) {
  try {
    const look = getMap(mapId).look
    if (look.night) {
      hemi.color.setHex(0xdff0ec)
      hemi.groundColor.setHex(0x283635)
      hemi.intensity = 1.65
      key.color.setHex(0xffebd0)
      key.intensity = 2.4
      rim.color.setHex(0x74cfc2)
      rim.intensity = 1.5
      GLOW.value = 0.85
    } else {
      hemi.color.setHex(0xfff4df)
      hemi.groundColor.setHex(0x526350)
      hemi.intensity = 1.48
      key.color.setHex(look.sunColour).lerp(new THREE.Color(0xfff0d6), 0.55)
      key.intensity = 2.25
      rim.color.setHex(0x86c4b7)
      rim.intensity = 1.2
      GLOW.value = 0.25
    }
  } catch { /* map not ready */ }
}

/** Crisp bevelled painted pedestal matching the palette (no voxel blocks). */
export function buildPedestal(scale = 1): THREE.Group {
  const g = new THREE.Group()
  const rimMat = new THREE.MeshLambertMaterial({ color: 0x17261f })
  const topMat = new THREE.MeshLambertMaterial({ color: 0xe9d8bb })
  const ringMat = new THREE.MeshLambertMaterial({ color: 0xb0502f })
  const trimMat = new THREE.MeshLambertMaterial({ color: 0x3c7871 })

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92 * scale, 1.02 * scale, 0.13 * scale, 28), rimMat)
  base.position.y = -0.13 * scale

  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.86 * scale, 0.9 * scale, 0.08 * scale, 28), ringMat)
  lip.position.y = -0.05 * scale

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.78 * scale, 0.82 * scale, 0.05 * scale, 28), topMat)
  deck.position.y = -0.01 * scale

  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.81 * scale, 0.026 * scale, 6, 36), trimMat)
  arc.rotation.x = Math.PI / 2
  arc.position.y = 0.012 * scale

  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x17261f, transparent: true, opacity: 0.28, depthWrite: false })
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.56 * scale, 24), shadowMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.018 * scale

  g.add(base, lip, deck, arc, shadow)
  return g
}

/** Builds a soldier rig whose weapon lives directly in `root` space (identical to render/actors.ts). */
export function buildSoldier(model: Model, gunModel: Model | null, mat: THREE.Material): BuiltSoldier {
  const root = new THREE.Group()
  const joints: Partial<Record<JointName, THREE.Group>> = {}
  // Every joint sits in `root` with a matrix of its own, worked out by `rig` as in a match.
  for (const j of model) {
    const g = new THREE.Group()
    g.name = j.name
    g.matrixAutoUpdate = false
    if (j.geo) g.add(new THREE.Mesh(j.geo, mat))
    if (j.name) joints[j.name as JointName] = g
    root.add(g)
  }

  // Attach weaponPivot to `root` (NOT a hand) so orientation matches render/actors.ts exactly!
  const weaponPivot = new THREE.Group()
  weaponPivot.matrixAutoUpdate = false
  let gun: THREE.Object3D | null = null
  const gunGeo = gunModel ? flat(gunModel) : null
  if (gunGeo) {
    gun = new THREE.Mesh(gunGeo, mat)
    weaponPivot.add(gun)
  }
  root.add(weaponPivot)

  const hold = gunModel ? joint(gunModel, 'hold').pivot : CUPPED
  return { root, joints, weaponPivot, hold: hold.lengthSq() > 0 ? hold : CUPPED, model, gun }
}

const tmpRig = newRig()
const tmpFakePlayer: Player = {
  id: 1, name: '', bot: false, team: 1, cls: 'trooper',
  pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 },
  yaw: 0, pitch: 0, grounded: true, sliding: false,
  hook: null, zip: null, hookWait: 0, abilityWait: 0,
  hp: 100, alive: true, weapon: 'rifle', guns: ['rifle', 'pistol'], ammo: {},
  reloading: false, reload: 0, vehicle: null, seat: 0,
  kills: 0, deaths: 0, score: 0, lastSeq: 0,
}

/** Proud in-game two-handed grip + unique small idle habit for each of the 6 classes. */
export function applyClassIdle(
  s: BuiltSoldier,
  cls: ClassId,
  time: number,
  phase = 0,
  hopY = 0,
  squash = 0,
) {
  const t = time + phase
  const primary = CLASSES[cls].guns[0]
  tmpFakePlayer.cls = cls
  tmpFakePlayer.weapon = primary
  tmpFakePlayer.guns = [...CLASSES[cls].guns]
  tmpFakePlayer.grounded = hopY <= 0.02

  // Each class gets its own playful idle rhythm.
  let bob = Math.sin(t * 2.1) * 0.02
  let bodyYawOff = Math.sin(t * 0.75) * 0.05
  let bodyPitchOff = 0
  let bodyRollOff = 0
  let headPitchOff = Math.sin(t * 1.4) * 0.04
  let headYawOff = Math.sin(t * 0.55) * 0.14
  let headRollOff = 0
  let gunPitch = 0.06
  let gunYaw = 0.42 // Angled across front so the full gun profile (barrel, mag, scope) pops!
  let gunRoll = 0
  let dropExtra = 0

  switch (cls) {
    case 'trooper': {
      // Confident nod bouncing the duck on his helmet + proud steady gun sway!
      const nod = Math.pow(Math.max(0, Math.sin(t * 1.7)), 3) * 0.14
      headPitchOff = -0.05 + nod
      gunYaw = 0.42 + Math.sin(t * 1.0) * 0.06
      gunPitch = 0.08 + Math.sin(t * 1.7) * 0.04
      break
    }
    case 'scout': {
      // Fidgety bounce & snappy left-right glances.
      dropExtra = Math.abs(Math.sin(t * 4.4)) * 0.055
      headYawOff = Math.sin(t * 2.2) * 0.28
      headPitchOff = -0.04 + Math.sin(t * 4.4) * 0.05
      bodyYawOff = Math.sin(t * 2.2) * 0.12
      gunYaw = 0.54 + Math.sin(t * 2.2) * 0.1
      gunPitch = 0.14 + Math.sin(t * 4.4) * 0.06
      break
    }
    case 'sniper': {
      // Calm deep breath; periodically lowers cheek toward the scope.
      const check = Math.pow(Math.max(0, Math.sin(t * 0.72)), 4)
      headPitchOff = 0.04 + check * 0.18
      headRollOff = -check * 0.14
      headYawOff = Math.sin(t * 0.4) * 0.08 * (1 - check)
      bodyPitchOff = -check * 0.05
      gunPitch = 0.02 + check * 0.06
      gunYaw = 0.34 - check * 0.22
      bob = Math.sin(t * 1.2) * 0.012
      break
    }
    case 'heavy': {
      // Heavy grounded side-to-side weight shift & shoulder roll.
      const sway = Math.sin(t * 1.1)
      bodyRollOff = sway * 0.075
      bodyYawOff = sway * 0.09
      headRollOff = -sway * 0.05
      dropExtra = Math.abs(sway) * 0.025
      gunPitch = -0.04 + Math.sin(t * 1.1 + 0.6) * 0.04
      gunYaw = 0.46 + sway * 0.05
      break
    }
    case 'engineer': {
      // Curious sideways head-cock inspecting the shotgun.
      const tilt = Math.sin(t * 1.05)
      headRollOff = 0.18 + tilt * 0.08
      headPitchOff = 0.09 + Math.sin(t * 2.1) * 0.03
      headYawOff = -0.14 + tilt * 0.08
      gunPitch = 0.22 + Math.sin(t * 1.5) * 0.05
      gunYaw = 0.56
      gunRoll = 0.12
      break
    }
    case 'medic': {
      // Upbeat alert perk-up sway with cheerful head tilt.
      dropExtra = Math.abs(Math.sin(t * 2.8)) * 0.032
      headRollOff = Math.sin(t * 1.4) * 0.15
      headYawOff = Math.sin(t * 0.9) * 0.16
      bodyRollOff = -Math.sin(t * 1.4) * 0.035
      gunPitch = 0.1 + Math.sin(t * 2.8) * 0.04
      gunYaw = 0.48
      break
    }
  }

  const motion: Motion = {
    phase: 0, recoil: 0, flinch: 0,
    airborne: hopY > 0.02 ? 0.35 : 0,
    land: Math.max(0, squash * 0.8 + dropExtra * 2),
  }
  const P = pose(tmpFakePlayer, motion, 0, gunPitch * 0.35, false, t)

  P.body = [P.body[0] + bodyPitchOff + bob, bodyYawOff - 0.12, bodyRollOff]
  P.head = [headPitchOff, headYawOff + 0.12, headRollOff]
  P.drop = dropExtra * 0.8
  // Held across the chest, broadside to whoever looks, so that the whole gun shows.
  P.at = [0.2, 0.2 + bob, P.at[2] - 0.03]
  P.turn = [0.32 + gunPitch, 0.95 + (gunYaw - 0.42) * 0.45, gunRoll]
  tmpRig.root.makeTranslation(0, -P.drop, 0)
  rig(tmpRig, s.model, P, 0, s.hold)
  for (const n of JOINTS) s.joints[n]?.matrix.copy(tmpRig[n])
  s.weaponPivot.matrix.copy(tmpRig.gun)
}
