// Smooth, bevelled gadgets and moving parts of the maps.
import { Smooth, type Level, type P3 } from '../bevel.ts'
import type { Part } from '../glb.ts'
import { blend } from '../solids.ts'
import * as p from '../palette.ts'
import type { Mat } from '../voxel.ts'

const flat = (m: Mat) => m
const bev = (s: Smooth, b: number) => (s.level ? 0 : b)
const make = (level: Level, height: number, draw: (s: Smooth) => void, ground = true, dark = 0.44) => {
  const s = new Smooth(level, { ground, dark })
  draw(s)
  return s.done(height)
}
/** Passes a target segment count after bevel.ts's level multiplier ([1.5, 0.75, 0.45]). */
const seg = (s: Smooth, n0: number, n1: number, n2: number) => {
  const want = [n0, n1, n2][s.level]!
  const k = [1.5, 0.75, 0.45][s.level]!
  return Math.max(4, want < 7 && s.level === 0 ? want : Math.round(want / k))
}

/** A mirror disco ball with coral belt, ribbon cap, curved rope fuse and glowing spark. */
function drawPartyBomb(s: Smooth) {
  if (s.level === 2) {
    s.lathe((i) => (i === 1 ? p.coralGun : p.steelPale), 0, -0.195, 0, [[0, 0], [0.16, 0.05], [0.196, 0.14], [0.196, 0.25], [0.16, 0.34], [0, 0.39]], seg(s, 14, 10, 6), true)
    s.can(p.iron, 0, 0.17, 0, 0.068, 0.045, seg(s, 10, 6, 4))
    s.tube(p.ropeFlat, [[0, 0.21, 0], [0.08, 0.31, 0]], 0.013, 3)
    s.ball(p.ember, 0.085, 0.32, 0, 0.036, 0.036, seg(s, 8, 5, 4))
    return
  }
  const n = s.level === 1 ? 8 : 18, rows = s.level === 1 ? 4 : 8
  const tones = [p.steelPale, p.linen, p.tealPale, p.eyeWhite, p.padRing, p.tealGun]
  // Faceted mirror ball: flat quad panels catch light like real disco glass tiles.
  for (let r = 0; r < rows; r++) {
    const t0 = ((r / rows) - 0.5) * Math.PI * 0.96, t1 = (((r + 1) / rows) - 0.5) * Math.PI * 0.96
    const R = 0.196
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2
      const pt = (t: number, a: number): P3 => [Math.cos(t) * Math.sin(a) * R, Math.sin(t) * R, Math.cos(t) * Math.cos(a) * R]
      const m = r === Math.floor(rows / 2) ? p.coralGun : tones[(i * 3 + r * 5) % tones.length]!
      const tone = 0.88 + ((i * 7 + r * 11) % 5) * 0.055
      s.face(m, [pt(t0, a0), pt(t0, a1), pt(t1, a1), pt(t1, a0)], undefined, tone)
    }
  }
  // Bottom/top polar caps
  s.can(p.iron, 0, -0.196, 0, 0.06, 0.025, seg(s, 10, 6, 4))
  s.can(p.iron, 0, 0.17, 0, 0.068, 0.045, seg(s, 12, 6, 4))
  s.near(() => {
    s.can(p.steelPale, 0, 0.212, 0, 0.046, 0.024, 10)
    for (const side of [-1, 1]) {
      s.at(side * 0.06, 0.205, 0, 0, () => s.box(p.redPaint, 0, -0.015, 0, 0.07, 0.032, 0.055, 0.008), 0, side * 22)
    }
  })
  // Curved rope fuse + glowing spark
  if (s.level === 0) s.tube(p.ropeFlat, [[0, 0.23, 0], [0.02, 0.275, 0], [0.065, 0.295, 0], [0.09, 0.32, 0]], 0.013, 6)
  else s.tube(p.ropeFlat, [[0, 0.21, 0], [0.08, 0.31, 0]], 0.013, 3)
  s.ball(p.ember, 0.09, 0.33, 0, 0.034, 0.034, seg(s, 8, 4, 4))
  s.near(() => {
    for (let k = 0; k < 4; k++) {
      s.at(0.09, 0.33, 0, k * 45, () => s.box(p.ember, 0, -0.005, 0, 0.09, 0.01, 0.01, 0, { ghost: true }), 0, k * 25)
    }
  })
}

/** Bar stool base for the toaster turret. */
function drawTurretBase(s: Smooth) {
  if (s.level === 2) {
    s.box(p.woodGrip, 0, 0, 0, 0.62, 0.06, 0.62, 0)
    s.box(p.woodGrip, 0, 0.06, 0, 0.26, 0.62, 0.26, 0)
    s.box(p.coralGun, 0, 0.68, 0, 0.56, 0.1, 0.56, 0)
    s.box(p.chrome, 0, 0.78, 0, 0.22, 0.14, 0.22, 0)
    return
  }
  if (s.level === 2) {
    s.at(0, 0, -0.02, 0, () => s.lathe((i) => (i === 0 ? p.linen : p.coralGun), 0, 0, 0, [[0, 0], [0.06, 0.14], [0.074, 0.32], [0.04, 0.48], [0, 0.52]], seg(s, 14, 6, 4), true), -90)
    s.prism(p.teal, 'x', -0.018, 0.018, [[-0.22, 0.065], [-0.36, 0.06], [-0.3, 0.145]])
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a)
      s.tube(p.steelPale, [[cx * 0.04, cy * 0.04, -0.08], [cx * 0.16, cy * 0.16, -0.14], [cx * 0.165, cy * 0.165, -0.26]], 0.016, 3)
    }
    return
  }
  if (s.level === 1) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      s.tube(p.woodGrip, [[sx * 0.3, 0, sz * 0.3], [sx * 0.11, 0.69, sz * 0.11]], 0.038, 4)
    }
    s.can(p.coralGun, 0, 0.68, 0, 0.29, 0.12, seg(s, 18, 10, 6))
    s.can(p.chrome, 0, 0.8, 0, 0.11, 0.12, seg(s, 12, 6, 4))
    return
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    s.tube(p.woodGrip, [[sx * 0.3, 0.03, sz * 0.3], [sx * 0.11, 0.69, sz * 0.11]], 0.036, seg(s, 8, 5, 3))
    s.can(p.rubber, sx * 0.3, 0, sz * 0.3, 0.044, 0.045, seg(s, 10, 6, 4))
  }
  // Steel footrest ring bracing
  const r = 0.23, y = 0.25, m = seg(s, 16, 10, 6)
  const pts: P3[] = Array.from({ length: m + 1 }, (_, i) => [Math.cos((i / m) * Math.PI * 2) * r, y, Math.sin((i / m) * Math.PI * 2) * r])
  s.tube(p.steel, pts, 0.018, 6)
  // Swivel plate & coral collar
  s.lathe(
    (i) => (i === 1 ? p.coralGun : p.chrome),
    0, 0.68, 0,
    [[0, 0], [0.25, 0], [0.27, 0.04], [0.29, 0.06], [0.29, 0.12], [0.25, 0.14], [0.11, 0.14], [0.11, 0.24], [0, 0.24]],
    seg(s, 20, 12, 6),
    false,
  )
}

/** Smooth rounded chrome toaster turret head; looks to -Z. */
function drawTurretHead(s: Smooth) {
  if (s.level === 2) {
    s.box(p.chrome, 0, 0, 0, 0.64, 0.48, 0.88, 0)
    s.box(p.team, 0, 0.17, 0, 0.66, 0.12, 0.9, 0)
    for (const x of [-0.13, 0.13]) s.box(p.toast, x, 0.48, 0, 0.08, 0.24, 0.44, 0)
    s.box(p.gunmetal, 0, 0.1, -0.56, 0.38, 0.08, 0.24, 0)
    return
  }
  // Dark plinth + rounded chrome shell
  s.box(p.iron, 0, 0, 0, 0.56, 0.055, 0.8, bev(s, 0.015))
  s.box(p.chrome, 0, 0.045, 0, 0.64, 0.44, 0.88, bev(s, 0.09))
  // Team stripe wrapped cleanly around the toaster
  s.box(p.team, 0, 0.17, 0, 0.654, 0.12, 0.894, bev(s, 0.02))
  // Two toast slices sticking up like ears
  for (const x of [-0.13, 0.13]) {
    s.near(() => s.box(p.shadow, x, 0.48, 0, 0.12, 0.015, 0.52, 0, { skip: 'y' }))
    s.box(p.toast, x, 0.47, 0, 0.08, 0.24, 0.44, bev(s, 0.022))
    s.near(() => s.box(p.crust, x, 0.69, 0, 0.086, 0.036, 0.45, 0.012))
  }
  // Twin round gun barrels pointing to -Z
  for (const x of [-0.15, 0.15]) {
    s.at(x, 0.13, -0.44, 0, () => {
      s.can(p.gunmetal, 0, 0, 0, 0.044, 0.25, seg(s, 10, 6, 4))
      s.near(() => s.can(p.iron, 0, 0.22, 0, 0.052, 0.045, 10))
    }, -90)
  }
  // Front eye bezel + glowing red lens
  s.near(() => s.box(p.iron, 0, 0.29, -0.445, 0.24, 0.12, 0.04, 0.01))
  s.box(p.redGlass, 0, 0.308, -0.468, 0.17, 0.084, 0.02)
  // Lever, dial, and dangling power cord with plug
  s.near(() => {
    s.box(p.iron, -0.34, 0.24, -0.02, 0.05, 0.05, 0.14, 0.01)
    s.box(p.rubber, -0.365, 0.22, 0.02, 0.04, 0.08, 0.09, 0.015)
    s.at(0.325, 0.18, -0.22, 0, () => {
      s.can(p.iron, 0, 0, 0, 0.05, 0.03, 10)
      s.box(p.redPaint, 0, 0.025, 0, 0.025, 0.02, 0.06, 0.005)
    }, 0, -90)
    s.tube(p.rubber, [[0.04, 0.09, 0.44], [0.05, 0.06, 0.54], [0.05, -0.1, 0.55]], 0.016, 5)
    s.box(p.linen, 0.05, -0.17, 0.55, 0.09, 0.07, 0.05, 0.01)
  })
}

/** Kitchen barricade: fridge door, washing machine with round porthole, oven with warm glow, team banner. 3.2m x 2.2m, faces -Z. */
function drawShield(s: Smooth) {
  if (s.level === 2) {
    s.box(p.enamel, -1.1, 0, 0, 1, 1.4, 0.2, 0)
    s.box(p.white, 0, 0, 0, 1.2, 1.4, 0.2, 0)
    s.box(p.tealPale, 1.1, 0, 0, 1, 1.4, 0.2, 0)
    s.box(p.iron, 0, 1.4, 0, 3.2, 0.05, 0.28, 0)
    s.box(p.iron, 0, 1.75, 0, 3.2, 0.05, 0.28, 0)
    for (const x of [-1.5, 1.5]) s.box(p.iron, x, 1.45, 0, 0.2, 0.3, 0.22, 0)
    s.box(p.enamel, 0, 1.8, 0, 3.2, 0.4, 0.2, 0)
    s.box(p.team, 0, 1.9, 0, 3.2, 0.2, 0.25, 0)
    s.box(p.glass, 0, 0.32, -0.12, 0.65, 0.65, 0.04, 0)
    s.box(p.oven, 1.1, 0.28, -0.12, 0.62, 0.56, 0.04, 0)
    s.box(p.sack[0]!, 0, 0, 0.32, 2.5, 0.22, 0.42, 0)
    return
  }
  const b = bev(s, 0.03)
  // Main appliance panels (front face at z = -0.1, back at z = +0.1)
  s.box(p.enamel, -1.1, 0, 0, 1.0, 2.2, 0.2, b)
  s.box(p.white, 0, 0, 0, 1.18, 2.2, 0.2, b)
  s.box(p.tealPale, 1.1, 0, 0, 1.0, 2.2, 0.2, b)
  // Dark seams between appliances
  for (const x of [-0.59, 0.59]) s.box(p.iron, x, 0.04, 0, 0.04, 2.12, 0.22, 0)
  // Top view slot frame & side pillars (leaves window open between y=1.45 and y=1.75)
  s.box(p.iron, 0, 1.4, -0.02, 3.04, 0.06, 0.3, bev(s, 0.015))
  s.box(p.iron, 0, 1.74, -0.02, 3.04, 0.06, 0.3, bev(s, 0.015))
  // Cut out look: dark slot recess liner along upper front
  s.box(p.shadow, 0, 1.46, 0, 2.86, 0.28, 0.21, 0)
  // Team-coloured banner stripe along both front and back above slot
  s.box(p.team, 0, 1.9, 0, 3.22, 0.2, 0.26, bev(s, 0.02))

  // Left: FRIDGE (freezer line, rounded chrome handles, notes & magnets)
  s.box(p.rubber, -1.1, 0.62, -0.105, 0.96, 0.035, 0.03, 0)
  s.near(() => {
    // Upper & lower rounded chrome handles
    for (const [y0, y1] of [[0.24, 0.5], [0.76, 1.2]] as const) {
      s.tube(p.chrome, [[-0.73, y0, -0.11], [-0.73, y0, -0.165], [-0.73, y1, -0.165], [-0.73, y1, -0.11]], 0.018, 6)
    }
    // Sticky note + magnet + lines
    s.box(p.paper, -1.22, 0.84, -0.112, 0.32, 0.36, 0.018, 0.004)
    s.box(p.redPaint, -1.22, 1.15, -0.125, 0.08, 0.08, 0.018, 0.01)
    for (const y of [0.92, 1.0, 1.08]) s.box(p.steel, -1.22, y, -0.122, 0.2, 0.02, 0.01, 0)
    // Colourful fridge magnets
    s.box(p.orange, -0.92, 0.98, -0.115, 0.09, 0.09, 0.018, 0.01)
    s.box(p.teal, -1.36, 0.3, -0.115, 0.09, 0.09, 0.018, 0.01)
    s.box(p.redPaint, -1.12, 0.38, -0.115, 0.09, 0.09, 0.018, 0.01)
  })

  // Middle: WASHING MACHINE (round chrome porthole bezel, tumbling laundry, drawer & dial)
  s.at(0, 0.68, -0.1, 0, () => {
    const n = seg(s, 22, 12, 8)
    s.lathe(
      (i) => (i < 2 ? p.chrome : p.glass),
      0, 0, 0,
      [[0.44, 0], [0.44, 0.055], [0.34, 0.068], [0.32, 0.02], [0, 0.02]],
      n,
      true,
    )
    s.near(() => {
      // Tumbling colourful laundry blobs tucked inside the glass
      s.ball(p.redPaint, -0.11, -0.1, 0.032, 0.14, 0.09, 8)
      s.ball(p.linen, 0.08, -0.04, 0.036, 0.13, 0.09, 8)
      s.ball(p.teal, -0.04, 0.12, 0.032, 0.11, 0.08, 8)
      s.ball(p.linen, 0.16, 0.09, 0.028, 0.07, 0.07, 6)
    })
  }, -90)
  s.mid(() => {
    // Soap drawer + round control dial
    s.box(p.enamel, -0.3, 1.2, -0.12, 0.38, 0.14, 0.04, 0.01)
    s.at(0.32, 1.27, -0.11, 0, () => {
      s.can(p.iron, 0, 0, 0, 0.072, 0.04, 10)
      s.near(() => s.box(p.redPaint, 0, 0.042, 0.025, 0.02, 0.015, 0.045, 0))
    }, -90)
  })

  // Right: OVEN (dark frame, glowing warm oven window, rack & roast, chrome handle, 4 knobs)
  s.box(p.tealDark, 1.1, 0.18, -0.115, 0.78, 0.78, 0.04, bev(s, 0.015))
  s.box(p.oven, 1.1, 0.27, -0.135, 0.6, 0.56, 0.025)
  s.near(() => {
    s.box(p.steel, 1.1, 0.38, -0.15, 0.6, 0.03, 0.015)
    s.box(p.toast, 1.1, 0.41, -0.148, 0.36, 0.2, 0.02, 0.03)
    s.box(p.crust, 1.1, 0.56, -0.152, 0.24, 0.08, 0.015, 0.015)
    s.tube(p.chrome, [[0.78, 1.06, -0.11], [0.78, 1.06, -0.175], [1.42, 1.06, -0.175], [1.42, 1.06, -0.11]], 0.018, 6)
    for (let i = 0; i < 4; i++) {
      s.at(0.84 + i * 0.17, 1.24, -0.11, 0, () => s.can(p.iron, 0, 0, 0, 0.042, 0.035, 8), -90)
    }
  })

  // Rear: wooden bed slats, diagonal iron struts, plump sandbags
  for (const y of [0.3, 1.0, 1.98]) s.box(y > 1.5 ? p.iron : p.driftB, 0, y, 0.13, 3.0, 0.12, 0.06, 0)
  for (const x of [-1.05, 0, 1.05]) {
    s.box(p.driftA, x, 0, 0.14, 0.14, 1.38, 0.08, 0)
    s.mid(() => s.tube(p.iron, [[x, 0.9, 0.15], [x, 0.04, 0.54]], 0.028, 5))
    s.box(p.sack[0]!, x, 0, 0.48, 0.54, 0.17, 0.34, bev(s, 0.055))
    s.near(() => s.box(p.sack[2]!, x, 0.15, 0.46, 0.44, 0.12, 0.26, bev(s, 0.045)))
  }
}

/** Flat healing ring of radius 1 with 4 raised bevelled medical crosses. */
function drawHealRing(s: Smooth) {
  const n = 48, r0 = 0.92, r1 = 1.0
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2
    const m = i % 2 ? p.teamFlat : p.sock
    const pt = (r: number, a: number, y: number): P3 => [Math.cos(a) * r, y, Math.sin(a) * r]
    s.face(m, [pt(r0, a0, 0.028), pt(r1, a0, 0.028), pt(r1, a1, 0.028), pt(r0, a1, 0.028)])
    s.face(m, [pt(r1, a0, 0), pt(r1, a1, 0), pt(r1, a1, 0.028), pt(r1, a0, 0.028)])
    s.face(m, [pt(r0, a1, 0), pt(r0, a0, 0), pt(r0, a0, 0.028), pt(r0, a1, 0.028)])
  }
  // Four crisp bevelled medical crosses seated smoothly on the ring
  for (const [x, z] of [[0.87, 0], [-0.87, 0], [0, 0.87], [0, -0.87]] as const) {
    s.box(p.medGreen, x, 0, z, 0.26, 0.056, 0.085, 0.014)
    s.box(p.medGreen, x, 0, z, 0.085, 0.056, 0.26, 0.014)
  }
}

/** Sculpted fishing lure grapple hook. Flies to -Z; line ties at origin [0, 0, 0]. */
function drawHook(s: Smooth) {
  if (s.level === 2) {
    s.at(0, 0, -0.02, 0, () => s.lathe((i) => (i === 0 ? p.linen : p.coralGun), 0, 0, 0, [[0, 0], [0.06, 0.14], [0.074, 0.32], [0.04, 0.48], [0, 0.52]], seg(s, 14, 6, 4), true), -90)
    s.prism(p.teal, 'x', -0.018, 0.018, [[-0.22, 0.065], [-0.36, 0.06], [-0.3, 0.145]])
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a)
      s.tube(p.steelPale, [[cx * 0.04, cy * 0.04, -0.08], [cx * 0.16, cy * 0.16, -0.14], [cx * 0.165, cy * 0.165, -0.26]], 0.016, 3)
    }
    return
  }
  if (s.level === 1) {
    s.at(0, 0, -0.02, 0, () => s.lathe((i) => (i === 0 ? p.steel : i === 1 ? p.linen : p.coralGun), 0, 0, 0, [[0, 0], [0.05, 0.12], [0.074, 0.3], [0.04, 0.48], [0, 0.52]], seg(s, 14, 6, 4), true), -90)
    s.prism(p.teal, 'x', -0.018, 0.018, [[-0.22, 0.065], [-0.36, 0.06], [-0.3, 0.145]])
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a)
      s.tube(p.steelPale, [[cx * 0.04, cy * 0.04, -0.08], [cx * 0.16, cy * 0.16, -0.14], [cx * 0.165, cy * 0.165, -0.26]], 0.016, 3)
    }
    return
  }
  // Streamlined cigar lure body pointing to -Z
  s.at(0, 0, -0.02, 0, () => {
    s.lathe(
      (i) => (i === 0 ? p.chrome : i <= 2 ? p.steel : i <= 4 ? p.linen : i <= 7 ? p.coralGun : p.chrome),
      0, 0, 0,
      [[0, 0], [0.044, 0.025], [0.032, 0.075], [0.054, 0.14], [0.074, 0.22], [0.076, 0.34], [0.064, 0.43], [0.042, 0.48], [0.02, 0.51], [0, 0.52]],
      seg(s, 14, 8, 6),
      true,
    )
  }, -90)
  // Dorsal fin
  s.prism(p.teal, 'x', -0.018, 0.018, [[-0.22, 0.065], [-0.36, 0.06], [-0.3, 0.145], [-0.24, 0.13]])
  // Cute painted cartoon eyes + smile
  s.near(() => {
    for (const side of [-1, 1]) {
      s.ball(p.linen, side * 0.06, 0.018, -0.37, 0.032, 0.032, 8)
      s.ball(p.eye, side * 0.082, 0.018, -0.376, 0.018, 0.02, 6)
    }
    s.box(p.shadow, 0, -0.036, -0.465, 0.08, 0.016, 0.03, 0)
  })
  // Three swept-back curved barbed hooks
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2
    const cx = Math.cos(a), cy = Math.sin(a)
    if (s.level === 2) {
      s.tube(p.steelPale, [[cx * 0.04, cy * 0.04, -0.08], [cx * 0.16, cy * 0.16, -0.14], [cx * 0.165, cy * 0.165, -0.26]], 0.017, 3)
    } else {
      s.tube(p.steelPale, [
        [cx * 0.03, cy * 0.03, -0.08],
        [cx * 0.11, cy * 0.11, -0.085],
        [cx * 0.155, cy * 0.155, -0.13],
        [cx * 0.165, cy * 0.165, -0.2],
        [cx * 0.155, cy * 0.155, -0.27],
      ], 0.016, seg(s, 6, 4, 3))
      s.near(() => s.ball(p.steelPale, cx * 0.155, cy * 0.155, -0.275, 0.018, 0.018, 6))
    }
  }
}

/** Real round launch pad trampoline, radius 1.0, crisp chevrons readable from 60 m. */
function drawPad(s: Smooth) {
  if (s.level === 2) {
    const n = 10
    s.lathe((i) => (i === 0 ? p.coralGun : p.net), 0, 0.08, 0, [[1.0, 0], [1.0, 0.17], [0.78, 0.17], [0, 0.17]], seg(s, n, n, n), false)
    for (const side of [-1, 1]) {
      const pts: P3[] = [[0, 0.256, -0.4], [side * 0.36, 0.256, -0.12], [side * 0.36, 0.256, 0.04], [0, 0.256, -0.24]]
      s.face(p.coralGun, side < 0 ? pts : [...pts].reverse())
    }
    return
  }
  const n = seg(s, 28, 16, 10)
  // 8 sturdy steel legs with rubber feet (near only keeps lod1 crisp & lean)
  s.near(() => {
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2, r = 0.89
      const lx = Math.cos(a) * r, lz = Math.sin(a) * r
      s.can(p.steel, lx, 0.02, lz, 0.042, 0.15, 8)
      s.can(p.rubber, lx, 0, lz, 0.054, 0.03, 8)
    }
  })
  // Smooth circular iron chassis ring
  s.lathe(
    (i) => (i === 0 ? p.iron : p.rubber),
    0, s.level === 1 ? 0 : 0.08, 0,
    s.level === 1 ? [[0.83, 0], [1.0, 0], [1.0, 0.22], [0.81, 0.22]] : [[0.83, 0], [0.99, 0], [1.0, 0.03], [1.0, 0.12], [0.97, 0.15], [0.83, 0.15]],
    n,
    false,
  )
  // Alternating coral / cream padded bumper rim
  const segs = 8
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2
    const band = Math.floor(((a0 + a1) * 0.5) / (Math.PI * 2) * segs)
    const m = band % 2 ? p.padRing : p.coralGun
    const pt = (r: number, a: number, y: number): P3 => [Math.sin(a) * r, y, Math.cos(a) * r]
    if (s.level === 2) {
    s.at(0, 0, -0.02, 0, () => s.lathe((i) => (i === 0 ? p.linen : p.coralGun), 0, 0, 0, [[0, 0], [0.06, 0.14], [0.074, 0.32], [0.04, 0.48], [0, 0.52]], seg(s, 14, 6, 4), true), -90)
    s.prism(p.teal, 'x', -0.018, 0.018, [[-0.22, 0.065], [-0.36, 0.06], [-0.3, 0.145]])
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a)
      s.tube(p.steelPale, [[cx * 0.04, cy * 0.04, -0.08], [cx * 0.16, cy * 0.16, -0.14], [cx * 0.165, cy * 0.165, -0.26]], 0.016, 3)
    }
    return
  }
  if (s.level === 1) {
      s.face(m, [pt(0.81, a0, 0.24), pt(0.99, a0, 0.24), pt(0.99, a1, 0.24), pt(0.81, a1, 0.24)])
    } else {
      s.face(m, [pt(0.81, a0, 0.255), pt(0.97, a0, 0.255), pt(0.97, a1, 0.255), pt(0.81, a1, 0.255)])
      s.face(m, [pt(0.97, a0, 0.20), pt(1.0, a0, 0.228), pt(1.0, a1, 0.228), pt(0.97, a1, 0.20)])
      s.face(m, [pt(1.0, a0, 0.228), pt(0.97, a0, 0.255), pt(0.97, a1, 0.255), pt(1.0, a1, 0.228)])
      s.face(m, [pt(0.81, a1, 0.20), pt(0.81, a0, 0.20), pt(0.81, a0, 0.255), pt(0.81, a1, 0.255)])
    }
  }
  // Taut dark rubberized jump mat disc
  s.lathe(p.net, 0, 0.145, 0, [[0.81, 0], [0.81, 0.068], [0, 0.072]], n, false)
  // Coiled chrome springs connecting the jump mat to the outer ring
  s.near(() => {
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      s.tube(p.chrome, [
        [Math.sin(a) * 0.72, 0.205, Math.cos(a) * 0.72],
        [Math.sin(a) * 0.85, 0.212, Math.cos(a) * 0.85],
      ], 0.022, 5)
    }
  })
  // Crisp painted ring + bold double chevron pointing up (-Z), winding fixed to face +Y!
  const rn = seg(s, 24, 14, 8)
  for (let i = 0; i < rn; i++) {
    const a0 = (i / rn) * Math.PI * 2, a1 = ((i + 1) / rn) * Math.PI * 2
    const pt = (r: number, a: number): P3 => [Math.sin(a) * r, 0.226, Math.cos(a) * r]
    s.face(p.padRing, [pt(0.57, a0), pt(0.66, a0), pt(0.66, a1), pt(0.57, a1)])
  }
  const chev = (zTip: number, m: Mat) => {
    const w = 0.37, d = 0.165, h = 0.28, y = 0.232
    for (const side of [-1, 1]) {
      const pts: P3[] = [
        [0, y, zTip],
        [side * w, y, zTip + h],
        [side * w, y, zTip + h + d],
        [0, y, zTip + d],
      ]
      s.face(m, side < 0 ? pts : [...pts].reverse())
    }
  }
  chev(-0.42, p.coralGun)
  chev(-0.1, p.coralGun)
}

/** Real round floor fan housing, radius 1.0, streamers, guard cross & hub. */
function drawVent(s: Smooth) {
  if (s.level === 2) {
    s.lathe((i) => (i === 0 ? p.tealGun : p.shadow), 0, 0, 0, [[1.0, 0], [1.0, 0.28], [0.82, 0.28], [0, 0.2]], seg(s, 10, 10, 10), false)
    s.box(p.coralGun, 0, 0.22, 0, 0.42, 0.12, 0.42, 0)
    s.sheet(p.redPaint, [[-0.04, 0.28, -0.56], [0.04, 0.28, -0.56], [0.04, 0.96, -0.56], [-0.04, 0.96, -0.56]])
    return
  }
  const n = seg(s, 28, 10, 10)
  // Solid iron base ring + recessed dark fan pit
  s.lathe(
    (i) => (i === 0 ? p.iron : p.shadow),
    0, 0, 0,
    s.level === 1 ? [[1.0, 0], [1.0, 0.08], [0, 0.06]] : [[1.0, 0], [1.0, 0.08], [0.86, 0.08], [0, 0.06]],
    n,
    false,
  )
  // Smooth round teal metal shroud
  s.lathe(
    (i) => (i === 1 ? p.tealGun : p.iron),
    0, 0.07, 0,
    s.level === 1 ? [[0.85, 0], [1.0, 0], [1.0, 0.22], [0.85, 0.22]] : [[0.85, 0], [1.0, 0.02], [1.0, 0.18], [0.95, 0.22], [0.85, 0.22], [0.83, 0.02]],
    n,
    false,
  )
  // Painted hazard pads around the top lip
  const pads = s.level === 1 ? 4 : 8
  for (let i = 0; i < pads; i++) {
    const a = (i / pads) * Math.PI * 2, r = 0.91
    s.at(Math.sin(a) * r, 0.285, Math.cos(a) * r, (a * 180) / Math.PI, () => {
      s.box(i % 2 ? p.cream2 : p.coralGun, 0, 0, 0, 0.26, 0.045, 0.13, bev(s, 0.012))
    })
  }
  // Cross guard bars + raised coral hub dome
  s.box(p.iron, 0, 0.24, 0, 1.82, 0.04, 0.08, bev(s, 0.01))
  s.box(p.iron, 0, 0.24, 0, 0.08, 0.04, 1.82, bev(s, 0.01))
  s.lathe(p.coralGun, 0, 0.24, 0, [[0.2, 0], [0.22, 0.04], [0.16, 0.1], [0, 0.12]], seg(s, 16, 6, 6), true)
  // Four fluttering curved cloth streamers tied to the guard
  const ribbons: [number, number, number, Mat][] = [
    [-0.56, 0, 0.58, p.redPaint],
    [0.56, 0, 0.68, p.linen],
    [0, -0.56, 0.72, p.linen],
    [0, 0.56, 0.54, p.redPaint],
  ]
  for (const [rx, rz, h, m] of ribbons) {
    const segs = s.level === 0 ? 5 : 1
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs
      const w0 = Math.sin(t0 * 3.8 + rx * 4) * 0.09, w1 = Math.sin(t1 * 3.8 + rx * 4) * 0.09
      const hw = 0.048 * (1 - t0 * 0.35)
      s.sheet(m, [
        [rx + w0 - hw, 0.28 + t0 * h, rz],
        [rx + w0 + hw, 0.28 + t0 * h, rz],
        [rx + w1 + hw, 0.28 + t1 * h, rz + 0.02],
        [rx + w1 - hw, 0.28 + t1 * h, rz + 0.02],
      ])
    }
  }
}

/** Spinning pitched fan blades for the vent child node. */
function drawVentBlades(s: Smooth) {
  s.can(p.iron, 0, 0, 0, 0.14, 0.09, seg(s, 12, 6, 4))
  for (let i = 0; i < 4; i++) {
    s.at(0, 0.045, 0, i * 90, () => {
      if (s.level >= 1) {
        s.sheet(p.cream2, [[0.1, 0.01, -0.14], [0.78, 0.01, -0.17], [0.78, 0.01, 0.17], [0.1, 0.01, 0.14]])
      } else {
        s.sheet(p.cream2, [[0.09, 0.02, -0.1], [0.46, 0.03, -0.2], [0.76, 0.025, -0.15], [0.79, 0.0, 0.12], [0.48, -0.01, 0.18], [0.09, 0.0, 0.1]])
      }
    })
  }
}

/** Zipline mast, ~3.05m tall. Cable passes along Z over wheel at y=2.9m. */
function drawZipPost(s: Smooth) {
  if (s.level === 2) {
    s.can(p.rust, 0, 0, 0, 0.42, 0.56, seg(s, 18, 12, 6))
    s.can(p.beamPale, 0, 0.56, 0, 0.11, 2.1, seg(s, 10, 6, 4))
    s.box(p.coralGun, 0, 2.66, 0, 0.34, 0.4, 0.34, 0)
    s.box(p.linen, 0, 1.04, -0.22, 0.72, 0.5, 0.05, 0)
    s.sheet(p.redPaint, [[0.11, 2.2, 0], [0.58, 2.38, 0.04], [0.11, 2.54, 0]])
    return
  }
  // Smooth rusty concrete-filled steel barrel with hoops
  s.lathe(
    (i) => (i === 1 || i === 3 ? p.iron : i === 5 ? p.concrete : p.rust),
    0, 0, 0,
    s.level === 1
      ? [[0.4, 0], [0.42, 0.56], [0, 0.56]]
      : [[0.4, 0], [0.41, 0.05], [0.43, 0.08], [0.41, 0.1], [0.41, 0.4], [0.43, 0.43], [0.41, 0.46], [0.41, 0.56], [0.36, 0.56], [0, 0.55]],
    seg(s, 18, 8, 6),
    false,
  )
  // Tapered wooden mast with iron collars
  s.can(p.beamPale, 0, 0.42, 0, 0.115, 2.38, seg(s, 10, 6, 4), 0.1)
  s.near(() => {
    for (const y of [0.75, 1.75, 2.52]) s.can(p.iron, 0, y, 0, 0.135, 0.09, 10)
  })
  // Pulley fork + round coral/chrome wheel centred at y=2.9m
  s.box(p.iron, 0, 2.58, 0, 0.36, 0.08, 0.18, bev(s, 0.015))
  for (const x of [-0.13, 0.13]) s.box(p.iron, x, 2.64, 0, 0.07, 0.38, 0.16, bev(s, 0.015))
  s.at(0, 2.9, 0, 0, () => {
    s.lathe(
      (i) => (i === 1 ? p.coralGun : p.chrome),
      0, -0.07, 0,
      s.level === 1
        ? [[0.19, 0], [0.19, 0.14], [0, 0.14]]
        : [[0.19, 0], [0.19, 0.03], [0.14, 0.04], [0.14, 0.1], [0.19, 0.11], [0.19, 0.14], [0.06, 0.14], [0.06, 0]],
      seg(s, 18, 8, 6),
      false,
    )
    s.near(() => s.can(p.steelPale, 0, -0.17, 0, 0.035, 0.34, 8))
  }, 0, 90)
  // Steel ladder pegs
  s.near(() => {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1
      s.can(p.steel, side * 0.18, 0.88 + i * 0.28, 0, 0.025, 0.18, 6)
    }
  })
  // Knee-height "TOO SHORT" sign board with crisp stick person
  s.box(p.driftD, 0, 1.0, -0.2, 0.78, 0.56, 0.06, bev(s, 0.015))
  s.box(p.linen, 0, 1.04, -0.24, 0.68, 0.46, 0.03)
  s.near(() => {
    s.box(p.teal, -0.15, 1.1, -0.26, 0.14, 0.16, 0.015)
    s.ball(p.skinWarm, -0.15, 1.32, -0.26, 0.055, 0.055, 6)
    s.box(p.redPaint, -0.15, 1.36, -0.26, 0.16, 0.045, 0.015)
    s.box(p.redPaint, 0.13, 1.35, -0.26, 0.24, 0.045, 0.015)
    s.box(p.redPaint, 0.02, 1.31, -0.26, 0.04, 0.12, 0.015)
  })
  // Fluttering triangular striped pennant
  s.sheet(p.redPaint, [[0.11, 2.2, 0], [0.58, 2.38, 0.04], [0.11, 2.54, 0]])
  s.near(() => s.sheet(p.linen, [[0.24, 2.25, 0.015], [0.46, 2.34, 0.035], [0.46, 2.41, 0.035], [0.24, 2.49, 0.015]]))
}

/** Coat hanger pulley handle. Origin [0, 0, 0] sits on the cable running along Z. */
function drawZipHandle(s: Smooth) {
  if (s.level === 2) {
    s.box(p.coralGun, 0, -0.14, 0, 0.1, 0.14, 0.12, 0)
    s.tube(p.chrome, [[-0.34, -0.49, 0], [0, -0.2, 0], [0.34, -0.49, 0]], 0.02, 3)
    s.box(p.woodGrip, 0, -0.53, 0, 0.74, 0.06, 0.06, 0)
    return
  }
  if (s.level === 2) {
    s.at(0, 0, -0.02, 0, () => s.lathe((i) => (i === 0 ? p.linen : p.coralGun), 0, 0, 0, [[0, 0], [0.06, 0.14], [0.074, 0.32], [0.04, 0.48], [0, 0.52]], seg(s, 14, 6, 4), true), -90)
    s.prism(p.teal, 'x', -0.018, 0.018, [[-0.22, 0.065], [-0.36, 0.06], [-0.3, 0.145]])
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a)
      s.tube(p.steelPale, [[cx * 0.04, cy * 0.04, -0.08], [cx * 0.16, cy * 0.16, -0.14], [cx * 0.165, cy * 0.165, -0.26]], 0.016, 3)
    }
    return
  }
  if (s.level === 1) {
    s.at(0, -0.05, 0, 0, () => s.can(p.coralGun, 0, -0.035, 0, 0.075, 0.07, seg(s, 14, 8, 6)), 0, 90)
    s.tube(p.chrome, [[-0.34, -0.49, 0], [0, -0.2, 0], [0.34, -0.49, 0]], 0.02, 3)
    s.at(0, -0.5, 0, 0, () => s.can(p.woodGrip, 0, -0.37, 0, 0.034, 0.74, seg(s, 10, 6, 4)), 0, -90)
    return
  }
  // Round coral/steel pulley wheel inside iron cheeks + solid axle pin
  s.at(0, -0.05, 0, 0, () => {
    s.lathe(
      (i) => (i === 1 ? p.coralGun : p.steelPale),
      0, -0.035, 0,
      [[0.075, 0], [0.075, 0.018], [0.052, 0.024], [0.052, 0.046], [0.075, 0.052], [0.075, 0.07]],
      seg(s, 14, 10, 6),
      false,
    )
    s.can(p.iron, 0, -0.06, 0, 0.028, 0.12, 8)
  }, 0, 90)
  for (const x of [-0.048, 0.048]) s.box(p.iron, x, -0.15, 0, 0.022, 0.15, 0.05, 0)
  s.box(p.iron, 0, -0.17, 0, 0.12, 0.03, 0.055, 0)
  s.can(p.chrome, 0, -0.25, 0, 0.02, 0.09, seg(s, 8, 5, 3))
  // Curved chrome hanger arms
  s.tube(p.chrome, [[-0.35, -0.49, 0], [-0.35, -0.42, 0], [0, -0.24, 0], [0.35, -0.42, 0], [0.35, -0.49, 0]], 0.018, seg(s, 6, 4, 3))
  // Wooden grip bar with red grip wraps
  s.at(0, -0.5, 0, 0, () => {
    s.can(p.woodGrip, 0, -0.37, 0, 0.034, 0.74, seg(s, 10, 6, 4))
    for (const y of [-0.19, 0.19]) s.can(p.redPaint, 0, y - 0.085, 0, 0.039, 0.17, seg(s, 10, 6, 4))
  }, 0, -90)
  // Cute hanging dry-clean tag
  s.box(p.linen, 0, -0.47, -0.04, 0.09, 0.11, 0.012, 0.004)
  s.box(p.teal, 0, -0.42, -0.048, 0.05, 0.02, 0.008, 0)
}

const part = (name: string, level: Level, height: number, draw: (s: Smooth) => void, o: { ground?: boolean; dark?: number; at?: P3; children?: Part[] } = {}): Part => ({
  name,
  ...(o.at && { at: o.at }),
  mesh: make(level, height, draw, o.ground ?? true, o.dark ?? 0.44),
  ...(o.children && { children: o.children }),
})

const simple = (name: string, height: number, draw: (s: Smooth) => void, ground = true) => ({
  full: () => part(name, 0, height, draw, { ground }),
  lod1: () => part(name, 1, height, draw, { ground }),
  lod2: () => part(name, 2, height, draw, { ground }),
})

const TURRET = {
  full: () => ({ name: 'turret', children: [part('base', 0, 1, drawTurretBase), part('head', 0, 0.8, drawTurretHead, { ground: false, at: [0, 0.92, 0], children: [{ name: 'muzzle', at: [0, 0.12, -0.68] }] })] }),
  lod1: () => ({ name: 'turret', children: [part('base', 1, 1, drawTurretBase), part('head', 1, 0.8, drawTurretHead, { ground: false, at: [0, 0.92, 0], children: [{ name: 'muzzle', at: [0, 0.12, -0.68] }] })] }),
  lod2: () => ({ name: 'turret', children: [part('base', 2, 1, drawTurretBase), part('head', 2, 0.8, drawTurretHead, { ground: false, at: [0, 0.92, 0], children: [{ name: 'muzzle', at: [0, 0.12, -0.68] }] })] }),
}

const VENT = {
  full: () => part('vent', 0, 1.0, drawVent, { children: [part('blades', 0, 0.3, drawVentBlades, { ground: false, at: [0, 0.12, 0] })] }),
  lod1: () => part('vent', 1, 1.0, drawVent, { children: [part('blades', 1, 0.3, drawVentBlades, { ground: false, at: [0, 0.12, 0] })] }),
  lod2: () => part('vent', 2, 1.0, drawVent, { children: [part('blades', 2, 0.3, drawVentBlades, { ground: false, at: [0, 0.12, 0] })] }),
}

const PARTY_BOMB = simple('party_bomb', 0.5, drawPartyBomb, false)
const SHIELD = simple('shield', 2.2, drawShield, true)
const HOOK = simple('hook', 0.25, drawHook, false)
const PAD = simple('pad', 0.3, drawPad, true)
const ZIP_POST = simple('zip_post', 3.1, drawZipPost, true)
const ZIP_HANDLE = simple('zip_handle', 0.55, drawZipHandle, false)

export const TOYS: Record<string, () => Part> = {
  party_bomb: PARTY_BOMB.full,
  turret: TURRET.full,
  shield: SHIELD.full,
  heal_ring: () => part('heal_ring', 0, 0.1, drawHealRing),
  hook: HOOK.full,
  pad: PAD.full,
  vent: VENT.full,
  zip_post: ZIP_POST.full,
  zip_handle: ZIP_HANDLE.full,
}

export const TOYS_FAR: Record<string, { lod1?: () => Part; lod2: () => Part }> = {
  party_bomb: { lod1: PARTY_BOMB.lod1, lod2: PARTY_BOMB.lod2 },
  turret: { lod1: TURRET.lod1, lod2: TURRET.lod2 },
  shield: { lod1: SHIELD.lod1, lod2: SHIELD.lod2 },
  hook: { lod1: HOOK.lod1, lod2: HOOK.lod2 },
  pad: { lod1: PAD.lod1, lod2: PAD.lod2 },
  vent: { lod1: VENT.lod1, lod2: VENT.lod2 },
  zip_post: { lod1: ZIP_POST.lod1, lod2: ZIP_POST.lod2 },
  zip_handle: { lod1: ZIP_HANDLE.lod1, lod2: ZIP_HANDLE.lod2 },
}

void flat; void blend
