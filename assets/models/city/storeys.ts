// The stackable storeys, drawn from their floor plans with upgraded architecture, rounded signage and richer interiors.
import { CITY_PLANS } from '../../../src/shared/props/city-plans.ts'
import { CITY_PROPS } from '../../../src/shared/props/city.ts'
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import { smooth, type Smooth } from '../../bevel.ts'
import { hash, type Mat } from '../../voxel.ts'
import { glow, type Coat } from '../rooms.ts'
import { cityBuilding, cityLamp, wallAC, wallArt, wallShelf, wovenRug } from './arch.ts'
import { c, city, one, type CityModel } from './kit.ts'
import { roundedText, textW } from './type.ts'

const floorOf = (a: string, b: string): [Mat, Mat] => [one(a), one(b)]
const lit = [c.glass, c.glassB, glow.warm]
const base = { step: c.woodPale, post: c.creamFlat, rail: c.trim, ceiling: one('#ddd2bd'), glass: lit }
const COATS = {
  coral: { ...base, wall: c.coral, foot: one('#8a4f40'), inner: one('#e6d3b8'), dado: one('#a86a58'), trim: c.creamFlat, frame: one('#f0e4cd'), floor: floorOf('#a9805c', '#9d7452'), shutter: one('#4f7f78') },
  mint: { ...base, wall: c.mint, foot: one('#54685d'), inner: one('#e3dcc6'), dado: one('#7fa08d'), trim: one('#dfd8c2'), frame: one('#3d544b'), floor: floorOf('#93795f', '#887057'), shutter: one('#b9705a') },
  cream: { ...base, wall: c.cream, foot: one('#a07a5f'), inner: one('#cfd6c6'), dado: one('#8c9a86'), trim: one('#b98a68'), frame: c.trim, floor: floorOf('#8f8a78', '#857f6e') },
  slate: { ...base, wall: one('#74847c'), foot: one('#3f4d47'), inner: one('#dfe0d2'), dado: one('#7d9189'), trim: one('#c9ccbb'), frame: one('#e6dfca'), floor: floorOf('#6f857d', '#677b74') },
  clay: { ...base, wall: c.clay, foot: one('#5a4038'), inner: one('#c4ab92'), dado: one('#8d6c5e'), trim: c.greyPale, frame: c.steel, floor: floorOf('#7f7565', '#756b5c') },
  hall: { ...base, wall: c.coral, foot: one('#7b4538'), inner: one('#4f7f78'), dado: one('#c98a72'), trim: c.creamFlat, frame: c.trim, floor: floorOf('#8a5a48', '#7c4f3f') },
  hotel: { ...base, wall: one('#d9c3a4'), foot: one('#4f7f78'), inner: one('#e9d9bf'), dado: one('#4f7f78'), trim: one('#f3e9d6'), frame: one('#4f7f78'), floor: floorOf('#b7614e', '#a85645') },
} satisfies Record<string, Coat>
const street = (coat: Coat, foot: string, a: Mat, b: Mat, floor: [Mat, Mat]): Coat => ({ ...coat, foot: one(foot), awning: [a, b], floor, shutter: undefined })

/** Framed name board over the door, facing the street, using clean rounded vector lettering. */
const sign = (s: Smooth, text: string, ink: Mat, back: Mat, x = 0, h = 0.56, y = 3.12, z = 7) => {
  const w = Math.max(2.2, textW(text, h) + 0.68), bh = h + 0.34
  s.box(back, x, y, z + 0.04, w, bh, 0.09, s.level ? 0 : 0.025)
  s.near(() => {
    s.box(c.steel, x, y + bh - 0.04, z + 0.075, w + 0.08, 0.06, 0.06, 0)
    s.box(c.steel, x, y - 0.02, z + 0.075, w + 0.08, 0.05, 0.05, 0)
  })
  s.mid(() => roundedText(s, ink, text, x, y + 0.17, z + 0.086, h, 0.028, 0.16))
}
type Extra = (s: Smooth) => void
const storey = (id: keyof typeof CITY_PLANS, coat: Coat, lamps: [number, number][], extra?: Extra): CityModel => smooth(id, 4, (s) => {
  cityBuilding(s, CITY_PLANS[id], coat)
  for (const [x, z] of lamps) cityLamp(s, x, 3.6, z)
  extra?.(s)
})
const two: [number, number][] = [[-3.4, 1.6], [3.6, 1.6]]

/** Rainwater downspouts with wall straps, hopper box and bottom drain elbow, plus junction box & conduit. */
const pipes = (s: Smooth) => s.near(() => {
  for (const x of [-6.2, 6.2]) {
    s.tube(c.steel, [[x, 0.08, -7.09], [x, 3.92, -7.09]], 0.065, 6)
    s.box(c.steel, x, 3.72, -7.06, 0.28, 0.22, 0.16, 0)
    for (const y of [0.9, 2.8]) s.box(c.dark, x, y, -7.05, 0.22, 0.09, 0.1, 0)
  }
  wallAC(s, -2.1, 2.4, -7.0, 180)
})
const rug = (m: Mat, edge: Mat, x: number, z: number, w: number, d: number, y = 0): Extra => (s) => wovenRug(s, m, edge, x, z, w, d, y)
const picture = (s: Smooth, m: Mat, ink: Mat, x: number, z: number, yaw: number) => wallArt(s, m, ink, c.trim, x, 1.6, z, yaw, 1.15, 0.92)

const all = (...draws: Extra[]): Extra => (s) => draws.forEach((d) => d(s))
const STREET = {
  city_shop: storey('city_shop', street(COATS.cream, '#4f7f78', c.coralFlat, c.creamFlat, floorOf('#d9cdb4', '#a9bcaa')), two, all(pipes, (s) => {
    sign(s, 'OPEN-ISH', c.warm, c.trim)
    wallArt(s, c.mintFlat, c.coralFlat, c.creamFlat, -6.59, 1.85, -4.4, 90, 1.3, 0.9)
    wallShelf(s, 3.2, 2.15, -6.58, 0, 1.8)
  })),
  city_diner: storey('city_diner', street(COATS.mint, '#b9503a', c.red, c.creamFlat, floorOf('#e4d9c0', '#b9604c')), two, all(pipes, (s) => {
    sign(s, 'EGGS', c.red, c.creamFlat, -3.6, 0.62)
    sign(s, 'MAYBE', c.amber, c.trim, 4.7, 0.5)
    wallArt(s, c.creamFlat, c.amber, c.red, -6.59, 1.75, -1.6, 90, 1.4, 0.95)
    wallShelf(s, 1.4, 2.1, -6.58, 0, 2.1)
    rug(c.red, c.creamFlat, 1.4, 4.6, 2.4, 3.2, 0.15)(s)
  })),
  city_wash: storey('city_wash', street(COATS.slate, '#93c0a8', c.mintFlat, c.creamFlat, floorOf('#d6ddcd', '#a9c4b4')), two, all(pipes, (s) => {
    sign(s, 'ONE SOCK', c.mintGlow, c.trim, -3.4, 0.44, 3.16)
    wallShelf(s, -1.2, 2.2, -6.58, 0, 2.2)
    wallArt(s, c.creamFlat, c.mintFlat, c.coralFlat, -6.59, 1.8, -4.4, 90, 1.2, 0.9)
  })),
  city_garage: storey('city_garage', street(COATS.clay, '#33403a', c.amberPaint, c.trim, floorOf('#8b8f85', '#82867c')), two, all(pipes, (s) => {
    sign(s, 'FIXED-ISH', c.amber, c.trim, 3.2, 0.44, 3.16)
    s.mid(() => { for (const z of [-0.8, 4]) s.box(c.hazard, -2.2, 0.15, z, 3, 0.02, 0.15, 0, { ghost: true }) })
    wallShelf(s, 3.2, 2.1, -6.58, 0, 2.0)
  })),
}
const ROOMS = {
  city_flat_a: storey('city_flat_a', COATS.coral, two, all(pipes, rug(one('#6f9aa0'), c.creamFlat, -3.4, 2.4, 3.6, 3.2), (s) => {
    picture(s, c.creamFlat, c.coralFlat, -6.59, -2.4, 90)
    picture(s, c.mintFlat, c.creamFlat, 6.59, 4.6, -90)
    wallShelf(s, 0.0, 2.1, -6.58, 0, 1.7)
  })),
  city_flat_b: storey('city_flat_b', COATS.mint, [[-3.4, 0], [3.4, 0], [0, 4]], all(pipes, rug(c.coralFlat, c.creamFlat, -4.4, 0.4, 3, 3.4), (s) => {
    picture(s, c.creamFlat, c.red, 6.59, 0.2, -90)
    wallShelf(s, -3.4, 2.05, -6.58, 0, 1.6)
  })),
  city_flat_c: storey('city_flat_c', { ...COATS.coral, wall: one('#cf9a78'), foot: one('#93604c'), shutter: one('#5f8551') }, [[-3.6, 4.4], [3.6, 4.4], [0, -0.8]], all(pipes, rug(c.leafB, c.creamFlat, -3.6, 4.8, 2.8, 3), (s) => {
    picture(s, c.creamFlat, c.leaf, -6.59, 3.6, 90)
    wallShelf(s, 2.8, 2.15, -6.58, 0, 1.8)
  })),
  city_flat_d: storey('city_flat_d', { ...COATS.mint, wall: one('#a9b89a'), foot: one('#66745a'), shutter: undefined }, [[-3.4, 1], [3.4, 1], [0, 5.6]], all(pipes, rug(one('#6f9aa0'), c.creamFlat, -2.6, 0.8, 4.6, 3), (s) => s.mid(() => {
    for (const x of [-4.6, 4.6]) {
      s.box(c.brick, x, 0.6, 6.74, 2, 0.35, 0.26, s.level ? 0 : 0.02)
      s.near(() => {
        s.box(c.brick, x, 0.92, 6.74, 2.08, 0.07, 0.3, 0.015, { tone: 1.08 })
        for (let n = 0; n < 5; n++) s.ball(n % 2 ? c.leaf : c.leafB, x - 0.8 + n * 0.4, 0.98, 6.78, 0.17, 0.15, 9)
      })
    }
  }))),
  city_loft_a: storey('city_loft_a', COATS.cream, [[-3.4, 2.4], [3.4, 2.4], [0, -1.4]], all(pipes, (s) => s.near(() => {
    s.tube(c.rust, [[-6.4, 3.48, -3], [-6.4, 3.48, 6.4]], 0.09, 8)
    s.tube(c.rust, [[-6.2, 3.48, -2], [6.4, 3.48, -2]], 0.09, 8)
    wallArt(s, c.coralFlat, c.creamFlat, c.amberPaint, -6.59, 1.75, -3.2, 90, 1.5, 1.0)
  }))),
  city_loft_b: storey('city_loft_b', { ...COATS.cream, wall: one('#c7a487'), inner: one('#5f8a80'), trim: one('#efe0c4') }, two, all(pipes, rug(c.red, c.amberPaint, 2.2, 3.2, 4.4, 2.6), (s) => s.mid(() => s.at(-1.86, 1.9, 4, 90, () => roundedText(s, c.red, 'HI', 0, 0, 0.02, 0.72, 0.025))))),
  city_office_a: storey('city_office_a', COATS.slate, [[-3.4, 0], [3.4, 0], [-3.4, 4], [3.4, 4]], all(pipes, (s) => s.near(() => s.at(6.59, 1.3, 5.6, -90, () => {
    s.box(c.paper, 0, 0, 0.03, 1.65, 1.05, 0.05, 0.02)
    s.box(c.woodPale, 0, 0, 0.025, 1.74, 0.06, 0.06, 0.01)
    roundedText(s, c.red, 'WHY', 0, 0.3, 0.055, 0.44, 0.015)
  })))),
  city_office_b: storey('city_office_b', { ...COATS.slate, wall: one('#8f9a88'), foot: one('#4d5a4d') }, two, all(pipes, rug(one('#4f7f78'), c.creamFlat, -3.2, 3.1, 3.4, 5), (s) => wallShelf(s, 0.0, 2.2, -6.58, 0, 1.8))),
  city_flat_x: storey('city_flat_x', COATS.clay, [[-4, 1.6]], (s) => {
    s.near(() => { for (let n = 0; n < 5; n++) s.stone(n % 2 ? c.clay : c.grey, 0.2 + n * 1.1, 0, 5.4 + hash(n) * 1.1, 0.3, 0.16, 0.28, n + 3) })
  }),
}
const bigLamps = (s: Smooth) => { for (const x of [-11, 0, 11]) for (const z of [-7, 4.4, 11.6]) cityLamp(s, x, 3.6, z, 3.2, 0.5) }
const BIG = {
  city_hall: storey('city_hall', COATS.hall, [], (s) => {
    bigLamps(s)
    s.near(() => {
      for (const z of [-15.98, 15.98]) for (const x of [-15.6, 15.6]) {
        s.tube(c.steel, [[x, 0.08, z], [x, 3.92, z]], 0.075, 8)
        for (const y of [1.0, 2.8]) s.box(c.dark, x, y, z, 0.22, 0.09, 0.12, 0.01)
      }
      wallArt(s, c.creamFlat, c.coralFlat, c.amberPaint, -6.82, 1.7, 9, -90, 1.8, 1.1)
    })
  }),
  city_hotel: storey('city_hotel', COATS.hotel, [], (s) => {
    bigLamps(s)
    rug(c.creamFlat, one('#4f7f78'), 0, 9.6, 6, 8)(s)
    s.near(() => {
      wallArt(s, c.creamFlat, one('#4f7f78'), c.coralFlat, 6.22, 1.7, 8, -90, 1.6, 1.0)
      wallArt(s, c.mintFlat, c.creamFlat, c.amberPaint, -6.22, 1.7, 8, 90, 1.6, 1.0)
    })
  }),
}

// ---------- closed buildings ----------

/** Rolled down shutter with curved slats, side tracks, hood box, handle and padlock. */
const roller = (s: Smooth, x: number, w: number, h: number, m: Mat, word?: string) => {
  s.box(m, x, 0.05, 0.02, w, h, 0.06, 0, { skip: 'zxXyY' })
  s.mid(() => {
    for (const e of [-1, 1]) s.box(c.steel, x + e * (w / 2 + 0.06), 0, 0.05, 0.14, h + 0.1, 0.12, 0, { skip: 'zyY' })
    s.box(c.steel, x, h, 0.07, w + 0.3, 0.32, 0.15, s.level ? 0 : 0.02, { skip: 'z' })
  })
  s.near(() => {
    const n = Math.round(h / 0.28), q = h / n
    for (let i = 0; i < n; i++) s.face(m, [[x - w / 2, 0.05 + i * q, 0.105], [x + w / 2, 0.05 + i * q, 0.105], [x + w / 2, 0.02 + (i + 1) * q, 0.06], [x - w / 2, 0.02 + (i + 1) * q, 0.06]], undefined, i % 2 ? 1.06 : 0.94)
    s.box(c.dark, x, 0.08, 0.095, w * 0.24, 0.05, 0.05, 0.01)
    s.box(c.amberPaint, x, 0.12, 0.105, 0.2, 0.22, 0.07, 0.02, { skip: 'z' })
  })
  if (word) s.mid(() => roundedText(s, c.paper, word, x, h * 0.42, 0.105, Math.min(0.62, (w - 0.5) / Math.max(1, word.length * 0.85)), 0.025))
}
/** A window with bevelled frame, sill and tilted planks nailed over it. */
const boarded = (s: Smooth, x: number, y: number, w: number, h: number, seed: number) => {
  s.box(c.dark, x, y, 0, w, h, 0.03)
  if (s.level === 2) return
  s.near(() => {
    for (const e of [-1, 1]) s.box(c.steel, x + e * (w / 2 + 0.06), y, 0.035, 0.12, h, 0.08, 0)
    s.box(c.steel, x, y - 0.08, 0.06, w + 0.28, 0.1, 0.14, 0)
    s.box(c.steel, x, y + h, 0.045, w + 0.24, 0.12, 0.1, 0)
  })
  const n = s.level ? 1 : 4
  for (let i = 0; i < n; i++) s.at(x, y + (i + 0.5) * (h / n), 0.075, 0, () => s.box(i % 2 ? c.wood : c.woodPale, 0, (-h / n) * 0.4, 0, w + 0.35, (h / n) * 0.78, 0.07, 0, { skip: 'z' }), 0, s.level ? 0 : (hash(seed, i) - 0.5) * 9)
}
const faces = (s: Smooth, draw: (n: number) => void, half = 7) => { for (let n = 0; n < 4; n++) s.at(n === 1 ? half : n === 3 ? -half : 0, 0, n === 0 ? half : n === 2 ? -half : 0, n * 90, () => draw(n)) }
const block = (s: Smooth, h: number, coat: Coat) => {
  s.box(coat.wall, 0, 0, 0, 14, h, 14, 0, { skip: 'Y' })
  s.face(c.roof, [[-7, h, 7], [7, h, 7], [7, h, -7], [-7, h, -7]])
  s.mid(() => {
    for (let y = 3.6; y < h; y += 4) faces(s, () => {
      s.box(coat.trim, 0, y, 0.02, 14.08, 0.36, 0.11, s.level ? 0 : 0.02, { skip: 'zxX' })
      s.near(() => s.box(coat.trim, 0, y + 0.28, 0.055, 14.12, 0.08, 0.08, 0.015, { skip: 'zxX', tone: 1.08 }))
    })
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      s.box(coat.trim, i * 6.82, 0, j * 6.82, 0.46, h - 0.01, 0.46, s.level ? 0 : 0.03)
      s.near(() => s.box(coat.foot, i * 6.82, 0, j * 6.82, 0.54, 0.68, 0.54, 0.025))
    }
  })
}
const SHUT = {
  city_base: smooth('city_base', 4, (s) => {
    const coat = COATS.slate
    block(s, 4, coat)
    faces(s, (n) => {
      s.box(coat.foot, 0, 0, 0.02, 14, 0.6, 0.05, 0, { skip: 'zxXy' })
      roller(s, -3.6, 4.4, 2.7, [c.coralFlat, c.greyPale, c.mintFlat, c.greyPale][n]!, ['NOPE', 'SHUT', 'GONE', 'LATER'][n])
      roller(s, 3.4, 5, 2.7, [c.greyPale, c.amberPaint, c.greyPale, c.coralFlat][n]!, ['CLOSED', 'NO', 'SHUT', 'NEVER'][n])
    })
  }),
  city_mass_a: smooth('city_mass_a', 8, (s) => {
    block(s, 8, COATS.clay)
    faces(s, (n) => {
      s.box(COATS.clay.foot, 0, 0, 0.02, 14, 0.7, 0.05, 0, { skip: 'zxXy' })
      s.near(() => {
        s.tube(c.steel, [[-6.1, 0.08, 0.09], [-6.1, 7.8, 0.09]], 0.06, 8)
        for (const y of [1.8, 4.2, 6.6]) s.box(c.dark, -6.1, y, 0.05, 0.2, 0.08, 0.1)
      })
      for (const y of [0, 4]) for (const x of [-4.6, 0, 4.6]) boarded(s, x, y + 1.1, 1.9, 1.9, n * 9 + x + y)
    })
  }),
}

// ---------- the tower and the car park ----------

const slabTop = (s: Smooth, [x, y, z, w, h, d]: Solid, a: Mat, b: Mat, size: number) => {
  if (s.level) { s.face(a, [[x - w / 2, y + h, z + d / 2], [x + w / 2, y + h, z + d / 2], [x + w / 2, y + h, z - d / 2], [x - w / 2, y + h, z - d / 2]]); return }
  const nx = Math.max(1, Math.round(w / size)), nz = Math.max(1, Math.round(d / size))
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x0 = x - w / 2 + (i * w) / nx, x1 = x0 + w / nx, z0 = z - d / 2 + (j * d) / nz, z1 = z0 + d / nz; s.face((i + j) % 2 ? a : b, [[x0, y + h, z1], [x1, y + h, z1], [x1, y + h, z0], [x0, y + h, z0]]) }
}
const isTread = (p: Solid) => p[4] === 0.5 && p[1] < 3.1
const open = (s: Smooth, id: 'city_frame' | 'city_park', o: { slab: [Mat, Mat]; edge: Mat; column: Mat; band: Mat; step: Mat; size: number }) => {
  const b = s.level ? 0 : 0.05
  for (const p of CITY_PROPS[id].solid as Solid[]) {
    const [x, y, z, w, h, d] = p
    if (isTread(p)) s.box(o.step, x, y, z, w, h, d, s.level ? 0 : 0.03)
    else if (y === 3.6) { s.box({ all: o.edge, y: c.greyPale }, x, y, z, w, h, d, 0, { skip: 'Y' }); slabTop(s, p, ...o.slab, o.size) }
    else if (y === 4) s.box(o.edge, x, y, z, w, h, d, b).mid(() => s.box(c.creamFlat, x, y + 0.5, z, w + (w < 1 ? 0.04 : 0), 0.25, d + (d < 1 ? 0.04 : 0), s.level ? 0 : 0.02))
    else {
      s.box(o.column, x, y, z, w, h, d, b)
      s.mid(() => s.box(o.band, x, y, z, w + 0.08, 0.9, d + 0.08, b))
      s.near(() => s.box(o.edge, x, y + h - 0.24, z, w + 0.14, 0.24, d + 0.14, 0.03))
    }
  }
}
const OPEN = {
  city_frame: smooth('city_frame', 5, (s) => {
    open(s, 'city_frame', { slab: [c.grey, c.greyPale], edge: c.amberPaint, column: c.concrete, band: c.trim, step: c.greyPale, size: 2.5 })
    for (const [x, z] of [[-5, 4], [5, 4], [5, -3]] as const) {
      s.box(glow.amber, x, 3.5, z, 1, 0.1, 1, s.level ? 0 : 0.02)
      s.near(() => s.box(c.dark, x, 3.54, z, 1.12, 0.07, 1.12, 0.02))
    }
  }),
  city_park: smooth('city_park', 5.2, (s) => {
    open(s, 'city_park', { slab: [c.grey, c.grey], edge: c.coralFlat, column: c.creamFlat, band: c.coralFlat, step: c.concrete, size: 99 })
    s.mid(() => { for (let n = 0; n < 9; n++) s.box(c.paper, -13.6 + n * 3.4, 4, -12, 0.16, 0.015, 5.4, 0, { ghost: true, skip: 'y' }); s.box(c.paper, 0, 4, 4, 9, 0.015, 0.3, 0, { ghost: true, skip: 'y' }) })
    s.near(() => s.face(c.paper, [[4.4, 4.015, 5], [6.2, 4.015, 4], [4.4, 4.015, 3]]))
    for (const x of [-11, 0, 11]) for (const z of [-12, 0]) cityLamp(s, x, 3.6, z, 4, 0.5)
    s.mid(() => s.at(0, 0, -16, 180, () => {
      s.box(c.trim, 9, 4.1, 0.02, 6.4, 1.08, 0.06, s.level ? 0 : 0.02)
      roundedText(s, c.red, 'WHERE', 9, 4.26, 0.055, 0.72, 0.025)
    }))
  }),
}
export const STOREYS = city({ ...STREET, ...ROOMS, ...BIG, ...SHUT, ...OPEN })
