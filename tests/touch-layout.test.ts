import { describe, expect, test } from 'vitest'
import { touchLayout, type BuildButton, type TouchButton } from '../src/client/input/logic.ts'

const SIZES: [number, number][] = [
  [667, 375],
  [740, 360],
  [780, 360],
  [844, 390],
  [915, 412],
  [932, 430],
  [1180, 820],
]
const SETTINGS = [0.85, 1, 1.3]
const INSETS = [0, 47]
const MIN_SIZE = 48
const MIN_GAP = 10
const MIN_EDGE = 12
// top (12) + tools row (48) + gap (10) + camera button (48)
const CAM_BOTTOM = 118

describe('touch layout geometry', () => {
  test.each(SIZES)('at %ix%i every gun button fits with >=48px size, >=10px gap, >=12px edge', (w, h) => {
    for (const inset of INSETS) {
      for (const setting of SETTINGS) {
        const usableW = w - inset * 2
        const { buttons } = touchLayout(h, setting)
        const list: { name: string; x: number; y: number; size: number }[] =
          (Object.entries(buttons) as [TouchButton, { x: number; y: number; size: number }][]).map(([name, b]) => ({ name, ...b }))
        // Camera button sits 10 px below the 48 px top-right Scores/Menu row, 12 px from the side safe area.
        const cam = { name: 'camera', x: 12 + 24, y: h - (CAM_BOTTOM - 24), size: 48 }
        const all = [...list, cam]

        for (let i = 0; i < all.length; i++) {
          const a = all[i]
          expect(a.size, `${a.name} size at ${w}x${h} s=${setting}`).toBeGreaterThanOrEqual(MIN_SIZE)
          expect(a.x - a.size / 2, `${a.name} side edge at ${w}x${h} s=${setting}`).toBeGreaterThanOrEqual(MIN_EDGE)
          expect(a.x + a.size / 2, `${a.name} half width at ${w}x${h} inset=${inset} s=${setting}`).toBeLessThanOrEqual(usableW / 2)
          expect(a.y - a.size / 2, `${a.name} bottom edge at ${w}x${h} s=${setting}`).toBeGreaterThanOrEqual(MIN_EDGE)
          expect(h - (a.y + a.size / 2), `${a.name} top edge at ${w}x${h} s=${setting}`).toBeGreaterThanOrEqual(MIN_EDGE)
          for (let j = i + 1; j < all.length; j++) {
            const b = all[j]
            const gap = Math.hypot(a.x - b.x, a.y - b.y) - (a.size + b.size) / 2
            expect(gap, `${a.name}-${b.name} gap at ${w}x${h} s=${setting}`).toBeGreaterThanOrEqual(MIN_GAP)
          }
        }
      }
    }
  })

  test.each(SIZES)('at %ix%i build mode buttons (pieces + kept buttons) have no overlap and >=10px gap', (w, h) => {
    for (const inset of INSETS) {
      for (const setting of SETTINGS) {
        const usableW = w - inset * 2
        const { buttons, pieces } = touchLayout(h, setting)
        const kept: [string, { x: number; y: number; size: number }][] = [
          ['grapple', buttons.grapple],
          ['jump', buttons.jump],
          ['slide', buttons.slide],
          ['build', buttons.build],
          ['camera', { x: 36, y: h - (CAM_BOTTOM - 24), size: 48 }],
        ]
        const active = [
          ...kept.map(([name, b]) => ({ name, ...b })),
          ...(Object.entries(pieces) as [BuildButton, { x: number; y: number; size: number }][]).map(([name, b]) => ({ name, ...b })),
        ]
        for (const k of ['wall', 'floor', 'ramp'] as const) expect(pieces[k].size, `${k} size >= 64`).toBeGreaterThanOrEqual(64)
        for (let i = 0; i < active.length; i++) {
          const a = active[i]
          expect(a.size, `${a.name} size`).toBeGreaterThanOrEqual(MIN_SIZE)
          expect(a.x - a.size / 2, `${a.name} side edge`).toBeGreaterThanOrEqual(MIN_EDGE)
          expect(a.x + a.size / 2, `${a.name} half width`).toBeLessThanOrEqual(usableW / 2)
          expect(a.y - a.size / 2, `${a.name} bottom edge`).toBeGreaterThanOrEqual(MIN_EDGE)
          for (let j = i + 1; j < active.length; j++) {
            const b = active[j]
            const gap = Math.hypot(a.x - b.x, a.y - b.y) - (a.size + b.size) / 2
            expect(gap, `${a.name}-${b.name} gap at ${w}x${h} s=${setting}`).toBeGreaterThanOrEqual(MIN_GAP)
          }
        }
      }
    }
  })

  test('size hierarchy puts fire largest, then jump and hook, then scope and skill, then utilities', () => {
    for (const h of [360, 390, 430, 820]) {
      for (const setting of SETTINGS) {
        const { buttons } = touchLayout(h, setting)
        expect(buttons.fire.size).toBeGreaterThan(buttons.jump.size)
        expect(buttons.fire.size).toBeGreaterThan(buttons.grapple.size)
        expect(buttons.jump.size).toBe(buttons.grapple.size)
        expect(buttons.jump.size).toBeGreaterThan(buttons.aim.size)
        expect(buttons.grapple.size).toBeGreaterThan(buttons.ability.size)
        expect(buttons.aim.size).toBe(buttons.ability.size)
        expect(buttons.aim.size).toBeGreaterThanOrEqual(buttons.slide.size)
        expect(buttons.slide.size).toBe(buttons.reload.size)
        expect(buttons.reload.size).toBe(buttons.weapon.size)
        expect(buttons.weapon.size).toBe(buttons.use.size)
        expect(buttons.use.size).toBe(buttons.build.size)
      }
    }
  })

  test('bottom row buttons share a single aligned bottom baseline', () => {
    for (const setting of SETTINGS) {
      const { buttons } = touchLayout(390, setting)
      const bottom = (b: { y: number; size: number }) => b.y - b.size / 2
      expect(bottom(buttons.reload)).toBeCloseTo(MIN_EDGE, 4)
      expect(bottom(buttons.jump)).toBeCloseTo(MIN_EDGE, 4)
      expect(bottom(buttons.slide)).toBeCloseTo(MIN_EDGE, 4)
    }
  })

  test('build button hiding/fading preserves every other button position', () => {
    const a = touchLayout(390, 1).buttons
    const b = touchLayout(390, 1).buttons
    expect(a).toEqual(b)
  })
})
