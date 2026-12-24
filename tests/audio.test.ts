import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAudio } from '../src/client/audio'
import type { Player, Snapshot, Vehicle } from '../src/shared/types'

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
      return { id, duration: id === 'ambience' ? 11.1 : id === 'engine' ? 2.7 : id === 'rocket_loop' ? 2.1 : 0.6 }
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
    cls: 'trooper', hook: null, zip: null, hookWait: 0, abilityWait: 0,
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    grounded: true,
    sliding: false,
    hp: 100,
    alive: true,
    weapon: 'rifle',
    ammo: { rifle: 30 },
    reloading: false,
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
    pos: { x: 0, y: 0, z: 0 },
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
    mapId: 'island', gadgets: [], chaos: null,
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

  it('loads and decodes only after unlock, never before', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    expect(env.fetchCalls.length).toBe(0)
    audio.events([{ t: 'shot', by: 1, weapon: 'rifle', from: { x: 0, y: 0, z: 0 }, to: [] }], 1, { pos: { x: 0, y: 0, z: 0 }, yaw: 0 })
    expect(env.fetchCalls.length).toBe(0)

    audio.unlock()
    await env.flush()
    expect(env.fetchCalls.length).toBe(28)
    expect(env.compressors.length).toBe(1)
  })

  it('stays silent without throwing when a file fails to load', async () => {
    const env = installFakeAudio({ failUrls: new Set(['/audio/rifle.m4a', '/audio/boom.m4a']) })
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

  it('starts the right buffer for each game and UI event', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const listener = { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }
    audio.events(
      [
        { t: 'shot', by: 1, weapon: 'rifle', from: listener.pos, to: [] },
        { t: 'shot', by: 1, weapon: 'shotgun', from: listener.pos, to: [] },
        { t: 'shot', by: 1, weapon: 'sniper', from: listener.pos, to: [] },
        { t: 'shot', by: 1, weapon: 'rocket', from: listener.pos, to: [] },
        { t: 'boom', pos: { x: 10, y: 0, z: 0 } },
        { t: 'reload', by: 1 },
        { t: 'jump', by: 1 },
        { t: 'pickup', by: 1, kind: 'health', pos: listener.pos },
        { t: 'hit', by: 1, to: 2, dmg: 20, head: false, pos: listener.pos },
        { t: 'hit', by: 1, to: 2, dmg: 60, head: true, pos: listener.pos },
        { t: 'hit', by: 2, to: 1, dmg: 15, head: false, pos: listener.pos },
        { t: 'kill', by: 1, to: 2, weapon: 'rifle' },
        { t: 'phase', phase: 'playing' },
        { t: 'phase', phase: 'results' },
      ],
      1,
      listener,
    )
    audio.ui('click')
    audio.ui('back')
    audio.ui('start')

    const ids = env.sources.map((s) => s.buffer?.id)
    expect(ids).toEqual([
      'rifle',
      'shotgun',
      'sniper',
      'rocket',
      'boom',
      'reload',
      'jump',
      'pickup',
      'hit',
      'headshot',
      'hurt',
      'kill',
      'match_start',
      'match_end',
      'ui_click',
      'ui_back',
      'ui_start',
    ])
  })

  it('applies distance attenuation, low-pass filtering, panning, and ducks ambience on nearby explosions', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const listener = { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }
    audio.update(makeSnap(), 1, 0.016)
    const ambBus = env.gains[2]
    expect(ambBus.gain.value).toBeCloseTo(0.22, 2)

    audio.events(
      [
        { t: 'shot', by: 2, weapon: 'rifle', from: { x: 30, y: 0, z: 0 }, to: [] },
        { t: 'boom', pos: { x: 10, y: 0, z: 0 } },
      ],
      1,
      listener,
    )
    const remoteShot = env.sources.find((s) => s.buffer?.id === 'rifle')!
    const panner = remoteShot.filterNode?.connectedTo[0] as FakePanner | undefined
    const gainNode = panner?.connectedTo[0] as FakeGain | undefined
    expect(panner?.pan.value).toBeGreaterThan(0.8)
    expect(remoteShot.filterNode?.frequency.value).toBeLessThan(9000)
    expect(gainNode?.gain.value).toBeLessThan(0.5)
    expect(remoteShot.playbackRate.value).toBeGreaterThanOrEqual(0.95)
    expect(remoteShot.playbackRate.value).toBeLessThanOrEqual(1.05)
    expect(ambBus.gain.setTargetAtTime).toHaveBeenCalled()
    expect(ambBus.gain.value).toBeLessThan(0.22)
  })

  it('enforces a maximum of 24 active voices and drops the quietest first', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    const listener = { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }
    // Fire 1 quiet distant shot and 28 loud close shots
    audio.events([{ t: 'shot', by: 2, weapon: 'rifle', from: { x: 80, y: 0, z: 0 }, to: [] }], 1, listener)
    const quiet = env.sources[0]
    for (let i = 0; i < 28; i++) {
      audio.events([{ t: 'shot', by: 1, weapon: 'sniper', from: listener.pos, to: [] }], 1, listener)
    }

    expect(env.getMaxActive()).toBeLessThanOrEqual(24)
    expect(env.getActive()).toBe(24)
    expect(quiet.stopped).toBe(true)
  })

  it('follows rocket projectiles, nearby engine pitch, enemy footsteps, and stops loops when gone', async () => {
    const env = installFakeAudio()
    const audio = createAudio()
    audio.unlock()
    await env.flush()

    // Initial snapshot with rocket, moving buggy nearby (non-driver), running enemy, and airborne self
    const snap1 = makeSnap({
      players: [
        makePlayer({ id: 1, grounded: false, vel: { x: 0, y: -8, z: 0 } }),
        makePlayer({ id: 2, pos: { x: 4, y: 0, z: 0 }, vel: { x: 6, y: 0, z: 0 }, grounded: true }),
      ],
      vehicles: [makeVehicle({ id: 7, pos: { x: 8, y: 0, z: 0 }, vel: { x: 2, y: 0, z: 0 }, seats: [2, null] })],
      projectiles: [{ id: 99, kind: 'rocket', owner: 2, pos: { x: 10, y: 1, z: 0 }, vel: { x: 25, y: 0, z: 0 } }],
    })
    audio.update(snap1, 1, 0.2)

    const rocketLoop = env.sources.find((s) => s.buffer?.id === 'rocket_loop')!
    const engineLoop = env.sources.find((s) => s.buffer?.id === 'engine')!
    expect(rocketLoop.loop).toBe(true)
    expect(engineLoop.loop).toBe(true)
    const slowRate = engineLoop.playbackRate.value

    // Speed up engine, trigger enemy footsteps, land self after fall
    const snap2 = makeSnap({
      players: [
        makePlayer({ id: 1, grounded: true, vel: { x: 0, y: 0, z: 0 } }),
        makePlayer({ id: 2, pos: { x: 4, y: 0, z: 0 }, vel: { x: 6, y: 0, z: 0 }, grounded: true }),
      ],
      vehicles: [makeVehicle({ id: 7, pos: { x: 8, y: 0, z: 0 }, vel: { x: 20, y: 0, z: 0 }, seats: [2, null] })],
      projectiles: [{ id: 99, kind: 'rocket', owner: 2, pos: { x: 15, y: 1, z: 0 }, vel: { x: 25, y: 0, z: 0 } }],
    })
    audio.update(snap2, 1, 0.2)

    expect(env.sources.some((s) => s.buffer?.id === 'land')).toBe(true)
    expect(env.sources.some((s) => s.buffer?.id?.startsWith('step_'))).toBe(true)
    expect(engineLoop.playbackRate.setTargetAtTime).toHaveBeenCalled()
    expect(engineLoop.playbackRate.value).toBeGreaterThan(slowRate)

    // Remove projectile and vehicle — both loops must stop
    audio.update(makeSnap(), 1, 0.05)
    expect(rocketLoop.stopped).toBe(true)
    expect(engineLoop.stopped).toBe(true)
  })
})
