import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAudio } from '../src/client/audio'
import type { ChaosKind, MapId, Player, Snapshot, Vehicle, WeaponId } from '../src/shared/types'

interface FakeParam {
  value: number
  setTargetAtTime: ReturnType<typeof vi.fn>
}

function createFakeParam(initial = 0): FakeParam {
  const param: FakeParam = {
    value: initial,
    setTargetAtTime: vi.fn((v: number) => {
      param.value = v
    }),
  }
  return param
}

interface FakeSource {
  buffer: { id: string; duration: number } | null
  playbackRate: FakeParam
  loop: boolean
  loopStart: number
  loopEnd: number
  onended: (() => void) | null
  started: boolean
  stopped: boolean
  start: ReturnType<typeof vi.fn>
  stop: ReturnType<typeof vi.fn>
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
  gainNode?: FakeGain
  filterNode?: FakeFilter
  pannerNode?: FakePanner
}

interface FakeGain {
  kind: 'gain'
  gain: FakeParam
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
  connectedTo: unknown[]
}

interface FakeFilter {
  kind: 'filter'
  type: string
  frequency: FakeParam
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
  connectedTo: unknown[]
}

interface FakePanner {
  kind: 'panner'
  pan: FakeParam
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
  connectedTo: unknown[]
}

interface FakeCompressor {
  kind: 'compressor'
  threshold: FakeParam
  knee: FakeParam
  ratio: FakeParam
  attack: FakeParam
  release: FakeParam
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
}

function installFakeAudio(options?: { failUrls?: Set<string> }) {
  const sources: FakeSource[] = []
  const gains: FakeGain[] = []
  const filters: FakeFilter[] = []
  const panners: FakePanner[] = []
  const compressors: FakeCompressor[] = []
  const fetchCalls: string[] = []
  let activeCount = 0
  let maxActive = 0

  class FakeAudioContext {
    state: AudioContextState = 'running'
    currentTime = 0
    destination = { kind: 'destination' }
    resume = vi.fn(async () => { this.state = 'running' })

    createGain(): FakeGain {
      const node: FakeGain = {
        kind: 'gain',
        gain: createFakeParam(1),
        connectedTo: [],
        connect: vi.fn((dest: unknown) => {
          node.connectedTo.push(dest)
          return dest
        }),
        disconnect: vi.fn(),
      }
      gains.push(node)
      return node
    }

    createDynamicsCompressor(): FakeCompressor {
      const node: FakeCompressor = {
        kind: 'compressor',
        threshold: createFakeParam(0),
        knee: createFakeParam(0),
        ratio: createFakeParam(1),
        attack: createFakeParam(0),
        release: createFakeParam(0),
        connect: vi.fn((dest: unknown) => dest),
        disconnect: vi.fn(),
      }
      compressors.push(node)
      return node
    }

    createBiquadFilter(): FakeFilter {
      const node: FakeFilter = {
        kind: 'filter',
        type: 'lowpass',
        frequency: createFakeParam(20000),
        connectedTo: [],
        connect: vi.fn((dest: unknown) => {
          node.connectedTo.push(dest)
          return dest
        }),
        disconnect: vi.fn(),
      }
      filters.push(node)
      return node
    }

    createStereoPanner(): FakePanner {
      const node: FakePanner = {
        kind: 'panner',
        pan: createFakeParam(0),
        connectedTo: [],
        connect: vi.fn((dest: unknown) => {
          node.connectedTo.push(dest)
          return dest
        }),
        disconnect: vi.fn(),
      }
      panners.push(node)
      return node
    }

    createBufferSource(): FakeSource {
      const src: FakeSource = {
        buffer: null,
        playbackRate: createFakeParam(1),
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        onended: null,
        started: false,
        stopped: false,
        start: vi.fn(() => {
          src.started = true
          activeCount++
          if (activeCount > maxActive) maxActive = activeCount
        }),
        stop: vi.fn(() => {
          if (!src.stopped) {
            src.stopped = true
            activeCount--
          }
        }),
        connect: vi.fn((dest: unknown) => {
          if ((dest as FakeGain)?.kind === 'gain') src.gainNode = dest as FakeGain
          if ((dest as FakeFilter)?.kind === 'filter') src.filterNode = dest as FakeFilter
          if ((dest as FakePanner)?.kind === 'panner') src.pannerNode = dest as FakePanner
          return dest
        }),
        disconnect: vi.fn(),
      }
      sources.push(src)
      return src
    }

    decodeAudioData = vi.fn(async (buf: ArrayBuffer) => {
      const id = new TextDecoder().decode(buf)
      const isAmb = id.startsWith('amb_')
      return { id, duration: isAmb ? 9.5 : id.endsWith('_loop') || id === 'hook_strain' ? 2.2 : id === 'engine' ? 2.7 : 0.6 }
    })
  }

  const fakeFetch = vi.fn(async (url: string) => {
    fetchCalls.push(url)
    if (options?.failUrls?.has(url)) {
      return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) }
    }
    const id = url.replace('/audio/', '').replace('.m4a', '')
    return {
      ok: true,
      arrayBuffer: async () => new TextEncoder().encode(id).buffer,
    }
  })

  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('fetch', fakeFetch)

  return {
    sources,
    gains,
    filters,
    panners,
    compressors,
    fetchCalls,
    getActive: () => activeCount,
    getMaxActive: () => maxActive,
    flush: async () => {
      await new Promise((r) => setTimeout(r, 0))
      await new Promise((r) => setTimeout(r, 0))
    },
  }
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 1,
    name: 'p1',
    bot: false,
    team: 0,
    cls: 'trooper',
    hook: null,
    zip: null,
    hookWait: 0,
    spare: {}, abilityWait: 0,
    pos: { x: 0, y: 5, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    grounded: true,
    sliding: false,
    hp: 100,
    alive: true,
    weapon: 'rifle',
    guns: ['rifle'],
    ammo: { rifle: 30 },
    reloading: false,
    reload: 0,
    vehicle: null,
    seat: 0,
    kills: 0,
    deaths: 0,
    score: 0,
    lastSeq: 0,
    ...overrides,
  }
}

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 10,
    pos: { x: 0, y: 5, z: 0 },
    yaw: 0,
    vel: { x: 0, y: 0, z: 0 },
    hp: 100,
    alive: true,
    seats: [null, null],
    ...overrides,
  }
}

function makeSnap(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    tick: 1,
    mapId: 'island',
    gadgets: [],
    chaos: null,
    foes: [], build: false, length: 'normal', pieces: [],
    mode: 'ffa',
    phase: 'playing',
    timeLeft: 300,
    teamScores: [0, 0, 0],
    winner: null,
    players: [makePlayer()],
    vehicles: [],
    projectiles: [],
    pickups: [],
    objective: {},
    ...overrides,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('audio', () => {
  it('exposes safe controls when audio is unavailable', () => {
    const audio = createAudio()
    expect(() => {
      audio.unlock()
      audio.ui('click')
      audio.setVolume(0.5)
      audio.setMuted(true)
      audio.events([], 1, { pos: { x: 0, y: 0, z: 0 }, yaw: 0 })
      audio.update(makeSnap(), 1, 0.05)
    }).not.toThrow()
  })

  it('loads and decodes all 64 sounds only after unlock', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    expect(env.fetchCalls.length).toBe(0)
    audio.events([{ t: 'shot', by: 1, weapon: 'rifle', from: { x: 0, y: 0, z: 0 }, to: [] }], 1, { pos: { x: 0, y: 0, z: 0 }, yaw: 0 })
    expect(env.fetchCalls.length).toBe(0)

    audio.unlock()
    await env.flush()
    expect(env.fetchCalls.length).toBe(64)
    expect(env.compressors.length).toBe(1)
    expect(env.filters.length).toBe(1) // chaosFilter
  })

  it('stays silent without throwing when a file fails to load', async () => {
    const env = installFakeAudio({ failUrls: new Set(['/audio/rifle.m4a', '/audio/boom.m4a', '/audio/gun_thump.m4a']) })
    const audio = createAudio()
    audio.unlock()
    await env.flush()
    expect(() => {
      audio.events(
        [
          { t: 'shot', by: 1, weapon: 'rifle', from: { x: 0, y: 0, z: 0 }, to: [] },
          { t: 'boom', pos: { x: 5, y: 0, z: 0 } },
        ],
        1,
        { pos: { x: 0, y: 0, z: 0 }, yaw: 0 },
      )
    }).not.toThrow()
    expect(env.sources.length).toBe(0)
  })

  it('plays a distinct sound for every weapon and layers thump up close / tail far away', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const listener = { pos: { x: 0, y: 5, z: 0 }, yaw: 0 }
    const weapons: WeaponId[] = ['rifle', 'smg', 'lmg', 'burst', 'pistol', 'shotgun', 'sniper', 'rocket', 'duck', 'blower']
    audio.events(
      weapons.map((weapon) => ({ t: 'shot', by: 1, weapon, from: listener.pos, to: [] })),
      1,
      listener,
    )

    const played = env.sources.map((s) => s.buffer?.id)
    for (const w of ['rifle', 'smg', 'lmg', 'burst', 'pistol', 'shotgun', 'sniper', 'rocket', 'blower']) {
      expect(played).toContain(w)
    }
    expect(played.some((id) => id === 'duck_1' || id === 'duck_2')).toBe(true)
    expect(played.filter((id) => id === 'gun_thump').length).toBe(8)

    env.sources.length = 0
    // Distant enemy shot gets spatialized + distant tail (no close thump)
    audio.events([{ t: 'shot', by: 2, weapon: 'sniper', from: { x: 50, y: 5, z: 0 }, to: [] }], 1, listener)
    const distIds = env.sources.map((s) => s.buffer?.id)
    expect(distIds).toContain('sniper')
    expect(distIds).toContain('gun_tail')
    expect(distIds).not.toContain('gun_thump')
    const remoteShot = env.sources.find((s) => s.buffer?.id === 'sniper')!
    const panner = remoteShot.filterNode?.connectedTo[0] as FakePanner | undefined
    const gainNode = panner?.connectedTo[0] as FakeGain | undefined
    expect(panner?.pan.value).toBeGreaterThan(0.8)
    expect(remoteShot.filterNode?.frequency.value).toBeLessThan(9000)
    expect(gainNode?.gain.value).toBeLessThan(0.5)
  })

  it('quacks ducks at distinct pitches on launch and on every bounce', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    audio.update(
      makeSnap({
        projectiles: [
          { id: 1, kind: 'duck', owner: 1, pos: { x: 2, y: 3, z: 0 }, vel: { x: 8, y: -6, z: 0 } },
          { id: 2, kind: 'duck', owner: 1, pos: { x: -2, y: 3, z: 0 }, vel: { x: -8, y: -6, z: 0 } },
        ],
      }),
      1,
      0.05,
    )
    // Bounce both ducks off the ground
    audio.update(
      makeSnap({
        projectiles: [
          { id: 1, kind: 'duck', owner: 1, pos: { x: 3, y: 1, z: 0 }, vel: { x: 8, y: 6, z: 0 } },
          { id: 2, kind: 'duck', owner: 1, pos: { x: -3, y: 1, z: 0 }, vel: { x: -8, y: 6, z: 0 } },
        ],
      }),
      1,
      0.2,
    )
    const quacks = env.sources.filter((s) => s.buffer?.id === 'duck_1' || s.buffer?.id === 'duck_2')
    expect(quacks.length).toBe(2)
    expect(quacks[0].playbackRate.value).not.toBeCloseTo(quacks[1].playbackRate.value, 2)
  })

  it('plays grapple, zipline (rising with speed), jump pad, dash, abilities and gadget events', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const listener = { pos: { x: 0, y: 5, z: 0 }, yaw: 0 }
    audio.update(
      makeSnap({
        players: [makePlayer({ id: 1, pos: listener.pos })],
        gadgets: [{ id: 50, kind: 'turret', owner: 2, team: 2, pos: { x: 6, y: 5, z: 0 }, yaw: 0, hp: 100, left: 10 }],
      }),
      1,
      0.05,
    )

    audio.events(
      [
        { t: 'hook', by: 1, pos: { x: 10, y: 9, z: 0 } },
        { t: 'pad', by: 1, pos: listener.pos },
        { t: 'zip', by: 1 },
        { t: 'ability', by: 1, cls: 'scout', pos: listener.pos },
        { t: 'ability', by: 1, cls: 'heavy', pos: listener.pos },
        { t: 'ability', by: 1, cls: 'engineer', pos: listener.pos },
        { t: 'shot', by: 50, weapon: 'rifle', from: { x: 6, y: 5.8, z: 0 }, to: [] },
        { t: 'gone', kind: 'bomb', pos: { x: 4, y: 5, z: 0 } },
        { t: 'gone', kind: 'decoy', pos: { x: 5, y: 5, z: 0 } },
        { t: 'gone', kind: 'turret', pos: { x: 6, y: 5, z: 0 } },
      ],
      1,
      listener,
    )

    const ids = env.sources.map((s) => s.buffer?.id)
    for (const need of [
      'hook_shoot',
      'hook_bite',
      'pad_boing',
      'dash',
      'shield_thud',
      'turret_build',
      'turret_fire',
      'party_bomb',
      'decoy_pop',
      'turret_down',
    ]) {
      expect(ids).toContain(need)
    }

    // Grapple strain loop + release + zipline whirr rising with speed
    audio.update(makeSnap({ players: [makePlayer({ id: 1, hook: { x: 10, y: 10, z: 0 }, zip: 0, vel: { x: 4, y: 0, z: 0 } })] }), 1, 0.05)
    const hookLoop = env.sources.find((s) => s.buffer?.id === 'hook_strain')!
    const zipLoop = env.sources.find((s) => s.buffer?.id === 'zip_loop')!
    expect(hookLoop.loop).toBe(true)
    expect(zipLoop.loop).toBe(true)
    const slowZip = zipLoop.playbackRate.value

    audio.update(makeSnap({ players: [makePlayer({ id: 1, hook: null, zip: 0, vel: { x: 20, y: 0, z: 0 } })] }), 1, 0.05)
    expect(hookLoop.stopped).toBe(true)
    expect(env.sources.some((s) => s.buffer?.id === 'hook_release')).toBe(true)
    expect(zipLoop.playbackRate.value).toBeGreaterThan(slowZip)

    // Healing ring loop starts near medic heal gadget and stops when gone
    audio.update(
      makeSnap({
        gadgets: [{ id: 88, kind: 'heal', owner: 1, team: 1, pos: { x: 2, y: 5, z: 0 }, yaw: 0, hp: 100, left: 8 }],
      }),
      1,
      0.05,
    )
    const healLoop = env.sources.find((s) => s.buffer?.id === 'heal_loop')!
    expect(healLoop.loop).toBe(true)
    audio.update(makeSnap(), 1, 0.05)
    expect(healLoop.stopped).toBe(true)
  })

  it('plays funny stings for every chaos kind and applies moon muffle/slow & speed pitch-up', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const chaosFilter = env.filters[0]
    const kinds: ChaosKind[] = ['moon', 'bigheads', 'bumper', 'rockets', 'speed']
    audio.events(
      kinds.map((kind) => ({ t: 'chaos', kind })),
      1,
      { pos: { x: 0, y: 5, z: 0 }, yaw: 0 },
    )
    const ids = env.sources.map((s) => s.buffer?.id)
    expect(ids).toEqual(['chaos_moon', 'chaos_bigheads', 'chaos_bumper', 'chaos_rockets', 'chaos_speed'])

    // Moon gravity muffles and slows
    audio.update(makeSnap({ chaos: { kind: 'moon', left: 15 } }), 1, 0.05)
    expect(chaosFilter.frequency.value).toBeLessThan(3500)
    const amb = env.sources.find((s) => s.buffer?.id === 'amb_island')!
    expect(amb.playbackRate.value).toBeLessThan(0.9)

    // Speed raises pitch/rate and opens filter back up
    audio.update(makeSnap({ chaos: { kind: 'speed', left: 15 } }), 1, 0.05)
    expect(chaosFilter.frequency.value).toBeGreaterThan(15000)
    expect(amb.playbackRate.value).toBeGreaterThan(1.08)

    // Ending chaos restores normal rate
    audio.update(makeSnap({ chaos: null }), 1, 0.05)
    expect(amb.playbackRate.value).toBeCloseTo(1, 2)
  })

  it('plays bonk on head hits, falling whistle, water splash, lava sizzle and ducks ambience on booms', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const listener = { pos: { x: 0, y: 5, z: 0 }, yaw: 0 }
    audio.update(makeSnap({ players: [makePlayer({ id: 1, pos: { x: 0, y: 2, z: 0 }, vel: { x: 0, y: -5, z: 0 }, grounded: false })] }), 1, 0.05)
    const ambBus = env.gains[2]
    expect(ambBus.gain.value).toBeCloseTo(0.22, 2)

    // Cross below ISLAND.waterY=-1 for splash and fall fast for whistle
    audio.update(makeSnap({ players: [makePlayer({ id: 1, pos: { x: 0, y: -1.5, z: 0 }, vel: { x: 0, y: -18, z: 0 }, grounded: false })] }), 1, 0.05)
    audio.events(
      [
        { t: 'hit', by: 1, to: 2, dmg: 90, head: true, pos: listener.pos },
        { t: 'kill', by: null, to: 2, weapon: 'lava' },
        { t: 'boom', pos: { x: 10, y: 5, z: 0 } },
      ],
      1,
      listener,
    )
    const ids = env.sources.map((s) => s.buffer?.id)
    expect(ids).toContain('splash')
    expect(ids).toContain('fall_whistle')
    expect(ids).toContain('bonk')
    expect(ids).toContain('headshot')
    expect(ids).toContain('lava_sizzle')
    expect(ambBus.gain.setTargetAtTime).toHaveBeenCalled()
    expect(ambBus.gain.value).toBeLessThan(0.22)
  })

  it('switches ambience per mapId and cross-fades cleanly', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const maps: MapId[] = ['island', 'volcano', 'canyon', 'city']
    let prev: FakeSource | null = null
    for (const mapId of maps) {
      audio.update(makeSnap({ mapId }), 1, 0.05)
      const current = env.sources.findLast((s) => s.buffer?.id === `amb_${mapId}`)!
      expect(current).toBeTruthy()
      expect(current.loop).toBe(true)
      if (prev) {
        expect(prev.gainNode?.gain.setTargetAtTime).toHaveBeenCalledWith(0, expect.any(Number), expect.any(Number))
        // Advance past cross-fade tail so old ambience stops
        audio.update(makeSnap({ mapId }), 1, 0.25)
        for (let i = 0; i < 8; i++) audio.update(makeSnap({ mapId }), 1, 0.25)
        expect(prev.stopped).toBe(true)
      }
      prev = current
    }
  })

  it('enforces max 24 voices and prioritizes own actions over distant fights', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const listener = { pos: { x: 0, y: 5, z: 0 }, yaw: 0 }
    // Fill with 24 distant enemy shots
    for (let i = 0; i < 24; i++) {
      audio.events([{ t: 'shot', by: 2, weapon: 'rifle', from: { x: 80, y: 5, z: 0 }, to: [] }], 1, listener)
    }
    const distant = env.sources[0]
    expect(env.getActive()).toBe(24)

    // Own shot and hurt must evict distant shots and survive
    audio.events(
      [
        { t: 'shot', by: 1, weapon: 'sniper', from: listener.pos, to: [] },
        { t: 'hit', by: 2, to: 1, dmg: 20, head: false, pos: listener.pos },
      ],
      1,
      listener,
    )
    expect(env.getMaxActive()).toBeLessThanOrEqual(24)
    expect(env.getActive()).toBe(24)
    expect(distant.stopped).toBe(true)
    const selfSniper = env.sources.find((s) => s.buffer?.id === 'sniper')!
    const selfHurt = env.sources.find((s) => s.buffer?.id === 'hurt')!
    expect(selfSniper.stopped).toBe(false)
    expect(selfHurt.stopped).toBe(false)
  })

  it('follows rocket projectiles, nearby engine pitch, enemy footsteps, and stops loops when gone', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const snap1 = makeSnap({
      players: [
        makePlayer({ id: 1, grounded: false, vel: { x: 0, y: -8, z: 0 } }),
        makePlayer({ id: 2, pos: { x: 4, y: 5, z: 0 }, vel: { x: 6, y: 0, z: 0 }, grounded: true }),
      ],
      vehicles: [makeVehicle({ id: 7, pos: { x: 8, y: 5, z: 0 }, vel: { x: 2, y: 0, z: 0 }, seats: [2, null] })],
      projectiles: [{ id: 99, kind: 'rocket', owner: 2, pos: { x: 10, y: 6, z: 0 }, vel: { x: 25, y: 0, z: 0 } }],
    })
    audio.update(snap1, 1, 0.2)

    const rocketLoop = env.sources.find((s) => s.buffer?.id === 'rocket_loop')!
    const engineLoop = env.sources.find((s) => s.buffer?.id === 'engine')!
    expect(rocketLoop.loop).toBe(true)
    expect(engineLoop.loop).toBe(true)
    const slowRate = engineLoop.playbackRate.value

    const snap2 = makeSnap({
      players: [
        makePlayer({ id: 1, grounded: true, vel: { x: 0, y: 0, z: 0 } }),
        makePlayer({ id: 2, pos: { x: 4, y: 5, z: 0 }, vel: { x: 6, y: 0, z: 0 }, grounded: true }),
      ],
      vehicles: [makeVehicle({ id: 7, pos: { x: 8, y: 5, z: 0 }, vel: { x: 20, y: 0, z: 0 }, seats: [2, null] })],
      projectiles: [{ id: 99, kind: 'rocket', owner: 2, pos: { x: 15, y: 6, z: 0 }, vel: { x: 25, y: 0, z: 0 } }],
    })
    audio.update(snap2, 1, 0.2)

    expect(env.sources.some((s) => s.buffer?.id === 'land')).toBe(true)
    expect(env.sources.some((s) => s.buffer?.id?.startsWith('step_'))).toBe(true)
    expect(engineLoop.playbackRate.setTargetAtTime).toHaveBeenCalled()
    expect(engineLoop.playbackRate.value).toBeGreaterThan(slowRate)

    audio.update(makeSnap(), 1, 0.05)
    expect(rocketLoop.stopped).toBe(true)
    expect(engineLoop.stopped).toBe(true)
  })
})
