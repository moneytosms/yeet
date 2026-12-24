import type { GameEvent, Snapshot, Vec3, WeaponId } from '../shared/types'

type Listener = { pos: Vec3; yaw: number }
type Name = 'click' | 'back' | 'start'

const MAX_VOICES = 24
const LOOP_PAD = 0.05
const AMBIENCE_GAIN = 0.22

const STEP_IDS = ['step_1', 'step_2', 'step_3', 'step_4', 'step_5', 'step_6'] as const

const SOUND_IDS = [
  'rifle',
  'shotgun',
  'sniper',
  'rocket',
  'rocket_loop',
  'boom',
  'reload',
  ...STEP_IDS,
  'land',
  'jump',
  'slide',
  'pickup',
  'hit',
  'headshot',
  'hurt',
  'kill',
  'engine',
  'ambience',
  'ui_click',
  'ui_back',
  'ui_start',
  'match_start',
  'match_end',
] as const

type SoundId = (typeof SOUND_IDS)[number]

interface Voice {
  id: SoundId
  src: AudioBufferSourceNode
  gainNode: GainNode
  filter: BiquadFilterNode | null
  panner: StereoPannerNode | null
  gain: number
  loop: boolean
  protected: boolean
  stopped: boolean
  stop: () => void
}

interface SpatialParams {
  gain: number
  pan: number
  cutoff: number
  dist: number
}

const WEAPON_GAIN: Record<WeaponId, number> = {
  rifle: 0.72,
  shotgun: 0.82,
  sniper: 0.88,
  rocket: 0.8,
  smg: 0.6,
  lmg: 0.74,
  burst: 0.7,
  pistol: 0.6,
  duck: 0.7,
  blower: 0.7,
}

const WEAPON_REMOTE_RANGE: Record<WeaponId, [number, number, number]> = {
  rifle: [7, 0.06, 130],
  shotgun: [6, 0.065, 115],
  sniper: [10, 0.042, 170],
  rocket: [8, 0.05, 145],
  smg: [7, 0.06, 110],
  lmg: [7, 0.06, 130],
  burst: [7, 0.06, 130],
  pistol: [6, 0.06, 100],
  duck: [7, 0.05, 120],
  blower: [6, 0.06, 90],
}

/** Weapons without a recording of their own borrow one. */
const SHOT: Record<WeaponId, SoundId> = {
  rifle: 'rifle', smg: 'rifle', lmg: 'rifle', burst: 'rifle', pistol: 'rifle', shotgun: 'shotgun', sniper: 'sniper', rocket: 'rocket', duck: 'rocket', blower: 'shotgun',
}

export function createAudio() {
  let context: AudioContext | null = null
  let master: GainNode | null = null
  let compressor: DynamicsCompressorNode | null = null
  let sfxBus: GainNode | null = null
  let ambienceBus: GainNode | null = null
  let muted = false
  let volume = 0.65
  let loadStarted = false
  let lastPhase: string | null = null
  let lastStepIdx = -1
  let duckLevel = 1
  let lastListener: Listener = { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }

  const buffers = new Map<SoundId, AudioBuffer>()
  const activeVoices: Voice[] = []
  const rocketLoops = new Map<number, Voice>()
  const engineLoops = new Map<number, Voice>()
  let ambienceVoice: Voice | null = null

  const wasGrounded = new Map<number, boolean>()
  const airMinVy = new Map<number, number>()
  const stepClock = new Map<number, number>()
  const slideClock = new Map<number, number>()

  const loadBuffer = async (id: SoundId) => {
    if (!context) return
    const fetchFn = globalThis.fetch
    if (typeof fetchFn !== 'function') return
    try {
      const res = await fetchFn(`/audio/${id}.m4a`)
      if (!res || !res.ok) return
      const data = await res.arrayBuffer()
      if (!context || !data || data.byteLength === 0) return
      const decoded = await context.decodeAudioData(data)
      if (decoded) buffers.set(id, decoded)
    } catch {
      /* Missing or undecodable audio stays silent. */
    }
  }

  const startLoading = () => {
    if (loadStarted || !context) return
    loadStarted = true
    for (const id of SOUND_IDS) void loadBuffer(id)
  }

  const unlock = () => {
    try {
      if (!context) {
        const Ctx = globalThis.AudioContext
        if (!Ctx) return
        context = new Ctx()
        compressor = context.createDynamicsCompressor()
        compressor.threshold.value = -16
        compressor.knee.value = 18
        compressor.ratio.value = 3
        compressor.attack.value = 0.005
        compressor.release.value = 0.16

        master = context.createGain()
        master.gain.value = muted ? 0 : volume

        sfxBus = context.createGain()
        sfxBus.gain.value = 1

        ambienceBus = context.createGain()
        ambienceBus.gain.value = AMBIENCE_GAIN * duckLevel

        sfxBus.connect(compressor)
        ambienceBus.connect(compressor)
        compressor.connect(master)
        master.connect(context.destination)
      }
      if (context.state === 'suspended') void context.resume().catch(() => {})
      startLoading()
    } catch {
      /* Audio is optional on unsupported devices. */
    }
  }

  const removeVoice = (voice: Voice) => {
    const idx = activeVoices.indexOf(voice)
    if (idx >= 0) activeVoices.splice(idx, 1)
  }

  const evictIfFull = (incomingGain: number, incomingLoop: boolean): boolean => {
    while (activeVoices.length >= MAX_VOICES) {
      let victimIdx = -1
      let victimGain = Infinity
      for (let i = 0; i < activeVoices.length; i++) {
        const v = activeVoices[i]
        if (v.protected) continue
        if (v.gain < victimGain) {
          victimGain = v.gain
          victimIdx = i
        }
      }
      if (victimIdx < 0) {
        for (let i = 0; i < activeVoices.length; i++) {
          if (activeVoices[i].gain < victimGain) {
            victimGain = activeVoices[i].gain
            victimIdx = i
          }
        }
      }
      if (victimIdx < 0) return false
      if (!incomingLoop && incomingGain < victimGain) return false
      activeVoices[victimIdx].stop()
    }
    return true
  }

  const computeSpatial = (
    pos: Vec3,
    listener: Listener,
    refDist: number,
    rolloff: number,
    maxDist: number,
  ): SpatialParams => {
    const dx = pos.x - listener.pos.x
    const dy = pos.y - listener.pos.y
    const dz = pos.z - listener.pos.z
    const dist = Math.hypot(dx, dy, dz)
    const rightX = Math.cos(listener.yaw)
    const rightZ = -Math.sin(listener.yaw)
    const pan = dist < 0.01 ? 0 : Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / Math.max(1, dist)))
    const gain = dist >= maxDist ? 0 : 1 / (1 + Math.max(0, dist - refDist) * rolloff)
    const cutoff = Math.max(900, Math.min(20000, 18000 * Math.exp(-dist * 0.032)))
    return { gain, pan, cutoff, dist }
  }

  const startVoice = (
    id: SoundId,
    opts: {
      gain: number
      rate?: number
      pitchVar?: number
      spatial?: SpatialParams
      loop?: boolean
      bus?: 'sfx' | 'ambience'
      isProtected?: boolean
    },
  ): Voice | null => {
    if (!context || !sfxBus || !ambienceBus) return null
    const buffer = buffers.get(id)
    if (!buffer) return null
    const loop = Boolean(opts.loop)
    const effGain = opts.gain * (opts.spatial ? opts.spatial.gain : 1)
    if (!loop && effGain < 0.004) return null
    if (!evictIfFull(effGain, loop)) return null

    const src = context.createBufferSource()
    src.buffer = buffer
    const jitter = opts.pitchVar ? 1 + (Math.random() - 0.5) * 2 * opts.pitchVar : 1
    src.playbackRate.value = Math.max(0.25, (opts.rate ?? 1) * jitter)

    if (loop) {
      src.loop = true
      if (buffer.duration > LOOP_PAD * 2 + 0.1) {
        src.loopStart = LOOP_PAD
        src.loopEnd = buffer.duration - LOOP_PAD
      }
    }

    const gainNode = context.createGain()
    gainNode.gain.value = effGain

    let node: AudioNode = src
    let filter: BiquadFilterNode | null = null
    let panner: StereoPannerNode | null = null

    if (opts.spatial) {
      filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = opts.spatial.cutoff
      panner = context.createStereoPanner()
      panner.pan.value = opts.spatial.pan
      node.connect(filter)
      filter.connect(panner)
      node = panner
    }

    node.connect(gainNode)
    gainNode.connect(opts.bus === 'ambience' ? ambienceBus : sfxBus)

    const voice: Voice = {
      id,
      src,
      gainNode,
      filter,
      panner,
      gain: effGain,
      loop,
      protected: Boolean(opts.isProtected),
      stopped: false,
      stop: () => {
        if (voice.stopped) return
        voice.stopped = true
        removeVoice(voice)
        try { src.stop() } catch { /* Already stopped. */ }
        try { src.disconnect() } catch { /* Ignore. */ }
        try { filter?.disconnect() } catch { /* Ignore. */ }
        try { panner?.disconnect() } catch { /* Ignore. */ }
        try { gainNode.disconnect() } catch { /* Ignore. */ }
      },
    }

    src.onended = () => {
      if (voice.stopped) return
      voice.stopped = true
      removeVoice(voice)
      try { src.disconnect() } catch { /* Ignore. */ }
      try { filter?.disconnect() } catch { /* Ignore. */ }
      try { panner?.disconnect() } catch { /* Ignore. */ }
      try { gainNode.disconnect() } catch { /* Ignore. */ }
    }

    activeVoices.push(voice)
    try {
      src.start(0, loop && buffer.duration > LOOP_PAD * 2 + 0.1 ? LOOP_PAD : 0)
    } catch {
      voice.stop()
      return null
    }
    return voice
  }

  const updateLoop = (
    voice: Voice,
    gain: number,
    rate: number,
    spatial: SpatialParams,
  ) => {
    if (!context || voice.stopped) return
    const now = context.currentTime
    const effGain = gain * spatial.gain
    voice.gain = effGain
    voice.gainNode.gain.setTargetAtTime(effGain, now, 0.05)
    voice.src.playbackRate.setTargetAtTime(Math.max(0.25, rate), now, 0.06)
    if (voice.filter) voice.filter.frequency.setTargetAtTime(spatial.cutoff, now, 0.05)
    if (voice.panner) voice.panner.pan.setTargetAtTime(spatial.pan, now, 0.04)
  }

  const pickStep = (): SoundId => {
    let idx = Math.floor(Math.random() * STEP_IDS.length)
    if (idx === lastStepIdx) idx = (idx + 1) % STEP_IDS.length
    lastStepIdx = idx
    return STEP_IDS[idx]
  }

  const duckAmbience = (dist: number) => {
    if (dist >= 70) return
    const factor = 0.28 + 0.72 * (dist / 70)
    duckLevel = Math.min(duckLevel, factor)
    if (context && ambienceBus) {
      ambienceBus.gain.setTargetAtTime(AMBIENCE_GAIN * duckLevel, context.currentTime, 0.04)
    }
  }

  const events = (ev: GameEvent[], selfId: number, listener: Listener) => {
    lastListener = listener
    for (const e of ev) {
      if (e.t === 'shot') {
        const g = WEAPON_GAIN[e.weapon]
        if (e.by === selfId) {
          startVoice(SHOT[e.weapon], { gain: g, pitchVar: 0.04 })
        } else {
          const [ref, rolloff, maxD] = WEAPON_REMOTE_RANGE[e.weapon]
          const s = computeSpatial(e.from, listener, ref, rolloff, maxD)
          startVoice(SHOT[e.weapon], { gain: g * 0.72, pitchVar: 0.04, spatial: s })
        }
      } else if (e.t === 'hit' && e.by === selfId) {
        startVoice(e.head ? 'headshot' : 'hit', { gain: e.head ? 0.58 : 0.45 })
      } else if (e.t === 'hit' && e.to === selfId) {
        startVoice('hurt', { gain: 0.62, pitchVar: 0.04 })
      } else if (e.t === 'kill' && e.by === selfId) {
        startVoice('kill', { gain: 0.52 })
      } else if (e.t === 'boom') {
        const s = computeSpatial(e.pos, listener, 12, 0.032, 190)
        startVoice('boom', { gain: 0.92, pitchVar: 0.04, spatial: s })
        duckAmbience(s.dist)
      } else if (e.t === 'reload' && e.by === selfId) {
        startVoice('reload', { gain: 0.46, pitchVar: 0.03 })
      } else if (e.t === 'jump' && e.by === selfId) {
        startVoice('jump', { gain: 0.34, pitchVar: 0.04 })
      } else if (e.t === 'pickup' && e.by === selfId) {
        startVoice('pickup', { gain: 0.48 })
      } else if (e.t === 'objective') {
        startVoice('match_start', { gain: 0.38, rate: 1.15 })
      } else if (e.t === 'phase' && e.phase !== lastPhase) {
        lastPhase = e.phase
        startVoice(e.phase === 'playing' ? 'match_start' : 'match_end', { gain: 0.58 })
      }
    }
  }

  const update = (view: Snapshot, selfId: number, dt: number) => {
    const safeDt = Math.max(0, Math.min(dt, 0.25))
    const self = view.players.find(p => p.id === selfId)
    if (self) lastListener = { pos: self.pos, yaw: self.yaw }

    // Smoothly recover ambience after explosion ducking
    if (duckLevel < 1) {
      duckLevel = Math.min(1, duckLevel + safeDt * 0.72)
      if (context && ambienceBus) {
        ambienceBus.gain.setTargetAtTime(AMBIENCE_GAIN * duckLevel, context.currentTime, 0.08)
      }
    }

    // Start ambient sea & wind loop once unlocked and decoded
    if (!ambienceVoice && context && buffers.has('ambience')) {
      ambienceVoice = startVoice('ambience', {
        gain: 1,
        loop: true,
        bus: 'ambience',
        isProtected: true,
      })
    }

    // Track footsteps, slides, and landings for self and nearby players
    const aliveIds = new Set<number>()
    for (const p of view.players) {
      if (!p.alive) continue
      aliveIds.add(p.id)
      const isSelf = p.id === selfId
      const prevG = wasGrounded.get(p.id)
      const prevMinVy = airMinVy.get(p.id) ?? 0

      if (!p.grounded) {
        airMinVy.set(p.id, Math.min(prevMinVy, p.vel.y))
      } else {
        if (prevG === false && prevMinVy < -3.0 && p.vehicle == null) {
          const intensity = Math.max(0.45, Math.min(1, (-prevMinVy - 2.5) / 10))
          if (isSelf) {
            startVoice('land', { gain: 0.5 * intensity, pitchVar: 0.04 })
          } else {
            const s = computeSpatial(p.pos, lastListener, 3, 0.16, 28)
            startVoice('land', { gain: 0.42 * intensity, pitchVar: 0.04, spatial: s })
          }
        }
        airMinVy.set(p.id, 0)
      }
      wasGrounded.set(p.id, p.grounded)

      if (p.vehicle != null) continue
      const horizSpeed = Math.hypot(p.vel.x, p.vel.z)
      if (p.sliding && p.grounded) {
        const sc = (slideClock.get(p.id) ?? 0.5) + safeDt
        if (sc >= 0.48) {
          slideClock.set(p.id, 0)
          if (isSelf) {
            startVoice('slide', { gain: 0.34, pitchVar: 0.04 })
          } else {
            const s = computeSpatial(p.pos, lastListener, 3, 0.18, 26)
            startVoice('slide', { gain: 0.28, pitchVar: 0.04, spatial: s })
          }
        } else {
          slideClock.set(p.id, sc)
        }
      } else {
        slideClock.set(p.id, 0.5)
        if (p.grounded && horizSpeed > 1.8) {
          const interval = horizSpeed > 7 ? 0.26 : 0.35
          const fc = (stepClock.get(p.id) ?? 0) + safeDt
          if (fc >= interval) {
            stepClock.set(p.id, 0)
            const stepId = pickStep()
            if (isSelf) {
              startVoice(stepId, { gain: 0.26, pitchVar: 0.04 })
            } else {
              const s = computeSpatial(p.pos, lastListener, 3, 0.2, 32)
              startVoice(stepId, { gain: 0.28, pitchVar: 0.04, spatial: s })
            }
          } else {
            stepClock.set(p.id, fc)
          }
        }
      }
    }

    for (const id of wasGrounded.keys()) {
      if (!aliveIds.has(id)) {
        wasGrounded.delete(id)
        airMinVy.delete(id)
        stepClock.delete(id)
        slideClock.delete(id)
      }
    }

    // Buggy engine loops: audible to driver and nearby players, pitch follows speed
    const activeVehicles = new Set<number>()
    for (const v of view.vehicles) {
      const speed = Math.hypot(v.vel.x, v.vel.y, v.vel.z)
      if (!v.alive || (v.seats[0] == null && speed < 0.5)) continue
      activeVehicles.add(v.id)
      const isDriver = self != null && self.vehicle === v.id && self.seat === 0
      const spatial = isDriver
        ? { gain: 1, pan: 0, cutoff: 18000, dist: 0 }
        : computeSpatial(v.pos, lastListener, 5, 0.08, 65)
      const baseGain = isDriver ? 0.26 : 0.3
      const rate = 0.78 + Math.min(speed / 24, 1) * 1.1

      const existing = engineLoops.get(v.id)
      if (existing && !existing.stopped) {
        updateLoop(existing, baseGain, rate, spatial)
      } else if (spatial.gain > 0.01) {
        const started = startVoice('engine', {
          gain: baseGain,
          rate,
          spatial,
          loop: true,
        })
        if (started) engineLoops.set(v.id, started)
      }
    }
    for (const [vid, voice] of engineLoops) {
      if (!activeVehicles.has(vid)) {
        voice.stop()
        engineLoops.delete(vid)
      }
    }

    // Rocket flight loops follow projectiles in snapshot
    const activeRockets = new Set<number>()
    for (const r of view.projectiles) {
      activeRockets.add(r.id)
      const speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z)
      const spatial = computeSpatial(r.pos, lastListener, 5, 0.09, 75)
      const rate = 0.9 + Math.min(speed / 45, 1) * 0.35
      const existing = rocketLoops.get(r.id)
      if (existing && !existing.stopped) {
        updateLoop(existing, 0.36, rate, spatial)
      } else if (spatial.gain > 0.01) {
        const started = startVoice('rocket_loop', {
          gain: 0.36,
          rate,
          spatial,
          loop: true,
        })
        if (started) rocketLoops.set(r.id, started)
      }
    }
    for (const [rid, voice] of rocketLoops) {
      if (!activeRockets.has(rid)) {
        voice.stop()
        rocketLoops.delete(rid)
      }
    }
  }

  const ui = (name: Name) => {
    unlock()
    const id: SoundId = name === 'back' ? 'ui_back' : name === 'start' ? 'ui_start' : 'ui_click'
    startVoice(id, { gain: 0.42 })
  }

  const setVolume = (v: number) => {
    volume = Math.max(0, Math.min(1, v))
    if (master) master.gain.value = muted ? 0 : volume
  }

  const setMuted = (b: boolean) => {
    muted = b
    if (master) master.gain.value = muted ? 0 : volume
  }

  return { unlock, events, update, ui, setVolume, setMuted }
}
