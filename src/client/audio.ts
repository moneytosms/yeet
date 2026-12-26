import { getMap } from '../shared/maps.ts'
import { RELOAD, WEAPONS } from '../shared/constants.ts'
import type { ChaosKind, GameEvent, MapDef, MapId, Snapshot, Vec3, WeaponId } from '../shared/types.ts'

type Listener = { pos: Vec3; yaw: number }
type Name = 'click' | 'back' | 'start'

const MAX_VOICES = 24
const LOOP_PAD = 0.05
const AMBIENCE_GAIN = 0.22
const MOON_CUTOFF = 2200
const OPEN_CUTOFF = 20000
const MOON_RATE = 0.84
const SPEED_RATE = 1.14

const STEP_IDS = ['step_1', 'step_2', 'step_3', 'step_4', 'step_5', 'step_6'] as const
const DUCK_IDS = ['duck_1', 'duck_2'] as const

const SOUND_IDS = [
  // Weapons & layers
  'rifle',
  'smg',
  'lmg',
  'burst',
  'pistol',
  'shotgun',
  'sniper',
  'rocket',
  'rocket_loop',
  'duck_1',
  'duck_2',
  'blower',
  'gun_thump',
  'gun_tail',
  'boom',
  'reload',
  // Movement & traversal
  ...STEP_IDS,
  'land',
  'jump',
  'slide',
  'hook_shoot',
  'hook_bite',
  'hook_strain',
  'hook_release',
  'zip_loop',
  'pad_boing',
  'vent_loop',
  'dash',
  // Abilities & gadgets
  'party_bomb',
  'decoy_pop',
  'shield_thud',
  'turret_build',
  'turret_fire',
  'turret_down',
  'heal_loop',
  // Chaos stings
  'chaos_moon',
  'chaos_bigheads',
  'chaos_bumper',
  'chaos_rockets',
  'chaos_speed',
  // Feedback & silly
  'pickup',
  'hit',
  'headshot',
  'bonk',
  'hurt',
  'kill',
  'fall_whistle',
  'splash',
  'lava_sizzle',
  // Vehicles & ambience
  'engine',
  'amb_island',
  'amb_volcano',
  'amb_canyon',
  'amb_city',
  // UI & match
  'ui_click',
  'ui_back',
  'ui_start',
  'match_start',
  'match_end',
] as const

type SoundId = (typeof SOUND_IDS)[number]

/** Priority tiers keep own actions and threats clear in 8-player fights. */
const PRIO_DETAIL = 1
const PRIO_WORLD = 2
const PRIO_SELF = 3
const PRIO_AMBIENCE = 4

interface Voice {
  id: SoundId
  src: AudioBufferSourceNode
  gainNode: GainNode
  filter: BiquadFilterNode | null
  panner: StereoPannerNode | null
  gain: number
  priority: number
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
  smg: 0.58,
  lmg: 0.76,
  burst: 0.68,
  pistol: 0.62,
  shotgun: 0.82,
  sniper: 0.88,
  rocket: 0.8,
  duck: 0.72,
  blower: 0.68,
  claws: 0.5,
  bonk: 0.5,
}

const WEAPON_THUMP: Partial<Record<WeaponId, number>> = {
  rifle: 0.34,
  smg: 0.2,
  lmg: 0.44,
  burst: 0.3,
  pistol: 0.24,
  shotgun: 0.52,
  sniper: 0.56,
  rocket: 0.5,
}

const WEAPON_REMOTE_RANGE: Record<WeaponId, [number, number, number]> = {
  rifle: [7, 0.06, 130],
  smg: [6, 0.075, 105],
  lmg: [8, 0.055, 145],
  burst: [7, 0.06, 130],
  pistol: [6, 0.07, 100],
  shotgun: [6, 0.065, 115],
  sniper: [10, 0.042, 185],
  rocket: [8, 0.05, 150],
  duck: [7, 0.055, 120],
  blower: [6, 0.075, 80],
  claws: [4, 0.1, 40],
  bonk: [4, 0.1, 40],
}

/** Small guns click, big ones clunk. */
const RELOAD_RATE: Partial<Record<WeaponId, number>> = { pistol: 1.3, smg: 1.15, burst: 1.05, shotgun: 0.9, sniper: 0.82, lmg: 0.68, rocket: 0.62, duck: 0.72, blower: 0.8 }

/** Every weapon now has its own dedicated CC0 recording. */
const SHOT: Record<WeaponId, SoundId> = {
  rifle: 'rifle',
  smg: 'smg',
  lmg: 'lmg',
  burst: 'burst',
  pistol: 'pistol',
  shotgun: 'shotgun',
  sniper: 'sniper',
  rocket: 'rocket',
  duck: 'duck_1',
  blower: 'blower',
  // Until it has a sound of its own.
  claws: 'bonk',
  bonk: 'bonk',
}

const CHAOS_STING: Record<ChaosKind, SoundId> = {
  moon: 'chaos_moon',
  bigheads: 'chaos_bigheads',
  bumper: 'chaos_bumper',
  rockets: 'chaos_rockets',
  speed: 'chaos_speed',
}

const MAP_AMBIENCE: Record<MapId, SoundId> = {
  island: 'amb_island',
  volcano: 'amb_volcano',
  canyon: 'amb_canyon',
  city: 'amb_city',
}

function duckPitchForId(id: number): number {
  const hash = (Math.imul(id, 2654435761) >>> 0) % 100
  return 0.78 + (hash / 100) * 0.52
}

export function createAudio() {
  let context: AudioContext | null = null
  let master: GainNode | null = null
  let compressor: DynamicsCompressorNode | null = null
  let chaosFilter: BiquadFilterNode | null = null
  let sfxBus: GainNode | null = null
  let ambienceBus: GainNode | null = null
  let uiBus: GainNode | null = null
  let muted = false
  let volume = 0.65
  let loadStarted = false
  let lastPhase: string | null = null
  let lastStepIdx = -1
  let duckIdx = 0
  let duckLevel = 1
  let chaosKind: ChaosKind | null = null
  let chaosRate = 1
  let simTime = 0
  let lastListener: Listener = { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }

  let cachedMapId: MapId | null = null
  let cachedMap: MapDef | null = null
  let currentAmbId: SoundId | null = null
  let ambienceVoice: Voice | null = null
  const fadingAmbience: { voice: Voice; left: number }[] = []

  const buffers = new Map<SoundId, AudioBuffer>()
  const activeVoices: Voice[] = []
  const rocketLoops = new Map<number, Voice>()
  const engineLoops = new Map<number, Voice>()
  const hookLoops = new Map<number, Voice>()
  const zipLoops = new Map<number, Voice>()
  let ventVoice: Voice | null = null
  let healVoice: Voice | null = null

  const wasGrounded = new Map<number, boolean>()
  const airMinVy = new Map<number, number>()
  const stepClock = new Map<number, number>()
  const slideClock = new Map<number, number>()
  const wasHooked = new Map<number, boolean>()
  const prevPlayerY = new Map<number, number>()
  const prevVehicleY = new Map<number, number>()
  const whistleCooldown = new Map<number, number>()
  const lavaCooldown = new Map<number, number>()
  const duckState = new Map<number, { vel: Vec3; pos: Vec3; pitch: number; bounces: number; lastQuack: number }>()
  const recentBombs: { pos: Vec3; left: number }[] = []
  let bombGoneAt = -10
  let lastSnapshot: Snapshot | null = null
  /** Your gun a moment ago, to hear it change. */
  let inHand: WeaponId | null = null
  let loadShare = 0, loadEmpty = false

  const getCachedMap = (id: MapId): MapDef => {
    if (cachedMapId !== id || !cachedMap) {
      cachedMapId = id
      cachedMap = getMap(id)
    }
    return cachedMap
  }

  const loadBuffer = async (id: SoundId) => {
    if (!context) return
    const fetchFn = globalThis.fetch
    if (typeof fetchFn !== 'function') return
    try {
      const res = await fetchFn(`${import.meta.env.BASE_URL}audio/${id}.m4a`)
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

        chaosFilter = context.createBiquadFilter()
        chaosFilter.type = 'lowpass'
        chaosFilter.frequency.value = OPEN_CUTOFF

        master = context.createGain()
        master.gain.value = muted ? 0 : volume

        sfxBus = context.createGain()
        sfxBus.gain.value = 1

        ambienceBus = context.createGain()
        ambienceBus.gain.value = AMBIENCE_GAIN * duckLevel

        uiBus = context.createGain()
        uiBus.gain.value = 1

        sfxBus.connect(chaosFilter)
        ambienceBus.connect(chaosFilter)
        chaosFilter.connect(compressor)
        uiBus.connect(compressor)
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

  const evictIfFull = (incomingPrio: number, incomingGain: number, incomingLoop: boolean): boolean => {
    while (activeVoices.length >= MAX_VOICES) {
      let victimIdx = -1
      let victimPrio = Infinity
      let victimGain = Infinity
      for (let i = 0; i < activeVoices.length; i++) {
        const v = activeVoices[i]
        if (v.protected) continue
        if (v.priority < victimPrio || (v.priority === victimPrio && v.gain < victimGain)) {
          victimPrio = v.priority
          victimGain = v.gain
          victimIdx = i
        }
      }
      if (victimIdx < 0) return false
      if (!incomingLoop && (incomingPrio < victimPrio || (incomingPrio === victimPrio && incomingGain < victimGain))) {
        return false
      }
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
      initialGain?: number
      rate?: number
      pitchVar?: number
      spatial?: SpatialParams
      loop?: boolean
      bus?: 'sfx' | 'ambience' | 'ui'
      priority?: number
      isProtected?: boolean
      ignoreChaos?: boolean
    },
  ): Voice | null => {
    if (!context || !sfxBus || !ambienceBus || !uiBus) return null
    const buffer = buffers.get(id)
    if (!buffer) return null
    const loop = Boolean(opts.loop)
    const effGain = opts.gain * (opts.spatial ? opts.spatial.gain : 1)
    const prio = opts.priority ?? (opts.bus === 'ambience' ? PRIO_AMBIENCE : PRIO_WORLD)
    if (!loop && effGain < 0.004) return null
    if (!evictIfFull(prio, effGain, loop)) return null

    const src = context.createBufferSource()
    src.buffer = buffer
    const jitter = opts.pitchVar ? 1 + (Math.random() - 0.5) * 2 * opts.pitchVar : 1
    const cMul = opts.ignoreChaos || opts.bus === 'ui' ? 1 : chaosRate
    src.playbackRate.value = Math.max(0.25, (opts.rate ?? 1) * jitter * cMul)

    if (loop) {
      src.loop = true
      if (buffer.duration > LOOP_PAD * 2 + 0.1) {
        src.loopStart = LOOP_PAD
        src.loopEnd = buffer.duration - LOOP_PAD
      }
    }

    const gainNode = context.createGain()
    gainNode.gain.value = opts.initialGain !== undefined ? opts.initialGain : effGain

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
    gainNode.connect(opts.bus === 'ambience' ? ambienceBus : opts.bus === 'ui' ? uiBus : sfxBus)

    const voice: Voice = {
      id,
      src,
      gainNode,
      filter,
      panner,
      gain: effGain,
      priority: prio,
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
    spatial?: SpatialParams,
  ) => {
    if (!context || voice.stopped) return
    const now = context.currentTime
    const effGain = gain * (spatial ? spatial.gain : 1)
    voice.gain = effGain
    voice.gainNode.gain.setTargetAtTime(effGain, now, 0.05)
    voice.src.playbackRate.setTargetAtTime(Math.max(0.25, rate * chaosRate), now, 0.06)
    if (spatial) {
      if (voice.filter) voice.filter.frequency.setTargetAtTime(spatial.cutoff, now, 0.05)
      if (voice.panner) voice.panner.pan.setTargetAtTime(spatial.pan, now, 0.04)
    }
  }

  const pickStep = (): SoundId => {
    let idx = Math.floor(Math.random() * STEP_IDS.length)
    if (idx === lastStepIdx) idx = (idx + 1) % STEP_IDS.length
    lastStepIdx = idx
    return STEP_IDS[idx]
  }

  const pickDuck = (salt?: number): SoundId => {
    if (salt !== undefined) return DUCK_IDS[Math.abs(salt) % DUCK_IDS.length]
    const id = DUCK_IDS[duckIdx % DUCK_IDS.length]
    duckIdx++
    return id
  }

  const duckAmbience = (dist: number) => {
    if (dist >= 70) return
    const factor = 0.28 + 0.72 * (dist / 70)
    duckLevel = Math.min(duckLevel, factor)
    if (context && ambienceBus) {
      ambienceBus.gain.setTargetAtTime(AMBIENCE_GAIN * duckLevel, context.currentTime, 0.04)
    }
  }

  const playWorldOrSelf = (
    id: SoundId,
    pos: Vec3,
    isSelf: boolean,
    gain: number,
    listener: Listener,
    refDist = 5,
    rolloff = 0.08,
    maxDist = 60,
    rate = 1,
    pitchVar = 0.05,
    prio = isSelf ? PRIO_SELF : PRIO_WORLD,
  ) => {
    if (isSelf) {
      startVoice(id, { gain, rate, pitchVar, priority: prio })
    } else {
      const s = computeSpatial(pos, listener, refDist, rolloff, maxDist)
      startVoice(id, { gain: gain * 0.85, rate, pitchVar, spatial: s, priority: prio })
    }
  }

  const playDuckQuack = (pos: Vec3, isSelf: boolean, listener: Listener, pitch: number, gain: number, salt?: number) => {
    playWorldOrSelf(pickDuck(salt), pos, isSelf, gain, listener, 7, 0.055, 110, pitch, 0.03, isSelf ? PRIO_SELF : PRIO_WORLD)
  }

  const isTurretShot = (by: number, from: Vec3): boolean => {
    if (!lastSnapshot) return false
    const byPlayer = lastSnapshot.players.find(p => p.id === by)
    for (const g of lastSnapshot.gadgets) {
      if (g.kind !== 'turret') continue
      const d = Math.hypot(from.x - g.pos.x, from.y - (g.pos.y + 0.8), from.z - g.pos.z)
      if (d < 1.8) {
        if (!byPlayer) return true
        const pd = Math.hypot(byPlayer.pos.x - g.pos.x, byPlayer.pos.z - g.pos.z)
        if (pd > 2.5) return true
      }
    }
    return !byPlayer && lastSnapshot.players.length > 0 && lastSnapshot.gadgets.some(g => g.kind === 'turret')
  }

  const events = (ev: GameEvent[], selfId: number, listener: Listener) => {
    lastListener = listener
    for (const e of ev) {
      if (e.t === 'shot') {
        if (isTurretShot(e.by, e.from)) {
          const s = computeSpatial(e.from, listener, 6, 0.07, 90)
          startVoice('turret_fire', { gain: 0.56, pitchVar: 0.06, spatial: s, priority: s.dist < 25 ? PRIO_WORLD : PRIO_DETAIL })
          continue
        }
        const g = WEAPON_GAIN[e.weapon]
        const isSelf = e.by === selfId
        if (e.weapon === 'duck') {
          const pitch = 0.84 + Math.random() * 0.44
          playDuckQuack(e.from, isSelf, listener, pitch, g)
          continue
        }
        const thumpBase = WEAPON_THUMP[e.weapon] ?? 0
        if (isSelf) {
          startVoice(SHOT[e.weapon], { gain: g, pitchVar: 0.04, priority: PRIO_SELF })
          if (thumpBase > 0) {
            startVoice('gun_thump', { gain: thumpBase, pitchVar: 0.04, priority: PRIO_DETAIL })
          }
        } else {
          const [ref, rolloff, maxD] = WEAPON_REMOTE_RANGE[e.weapon]
          const s = computeSpatial(e.from, listener, ref, rolloff, maxD)
          const prio = s.dist < 25 ? PRIO_WORLD : PRIO_DETAIL
          startVoice(SHOT[e.weapon], { gain: g * 0.72, pitchVar: 0.04, spatial: s, priority: prio })
          if (thumpBase > 0 && s.dist < 22) {
            const closeFactor = 1 - s.dist / 22
            startVoice('gun_thump', {
              gain: thumpBase * closeFactor * 0.75,
              pitchVar: 0.04,
              spatial: s,
              priority: PRIO_DETAIL,
            })
          }
          if (thumpBase > 0 && s.dist > 14) {
            const farFactor = Math.min(1, (s.dist - 14) / 24)
            startVoice('gun_tail', {
              gain: g * 0.46 * farFactor,
              pitchVar: 0.05,
              spatial: s,
              priority: PRIO_DETAIL,
            })
          }
        }
      } else if (e.t === 'hit') {
        if (e.by === selfId) {
          if (e.head) {
            startVoice('bonk', { gain: 0.42, rate: 1.3, pitchVar: 0.05, priority: PRIO_SELF })
            startVoice('headshot', { gain: 0.3, rate: 1.15, priority: PRIO_SELF })
          } else {
            startVoice('hit', { gain: 0.5, pitchVar: 0.05, priority: PRIO_SELF })
          }
        } else if (e.to === selfId) {
          if (e.head) startVoice('bonk', { gain: 0.46, pitchVar: 0.06, priority: PRIO_SELF })
          startVoice('hurt', { gain: 0.62, pitchVar: 0.04, priority: PRIO_SELF })
        } else if (e.head) {
          const s = computeSpatial(e.pos, listener, 4, 0.1, 35)
          startVoice('bonk', { gain: 0.44, pitchVar: 0.08, spatial: s, priority: PRIO_WORLD })
        }
      } else if (e.t === 'foehit') {
        if (e.by === selfId) startVoice(e.head ? 'bonk' : 'hit', { gain: e.head ? 0.4 : 0.4, pitchVar: 0.05, priority: PRIO_SELF })
      } else if (e.t === 'foedown') {
        const big = e.kind === 'boss'
        playDuckQuack(e.pos, false, listener, big ? 0.4 : e.kind === 'roller' ? 0.62 : 1.25 + Math.random() * 0.3, big ? 1.4 : 0.8)
        playWorldOrSelf('decoy_pop', e.pos, false, 0.5, listener, 6, 0.07, 70, big ? 0.5 : 1.1, 0.08)
        if (e.by === selfId) startVoice('kill', { gain: 0.4, priority: PRIO_SELF })
      } else if (e.t === 'foeact') {
        const big = e.kind === 'boss'
        playDuckQuack(e.pos, false, listener, big ? 0.38 + Math.random() * 0.06 : e.kind === 'roller' ? 0.6 : 1.1 + Math.random() * 0.3, big ? 1.5 : 0.5)
        if (big) playWorldOrSelf('shield_thud', e.pos, false, 0.9, listener, 14, 0.03, 150, 0.6, 0.05)
      } else if (e.t === 'kill') {
        if (e.by === selfId) {
          startVoice('kill', { gain: 0.4, priority: PRIO_SELF })
          // A low pop under it.
          if (e.to !== selfId) startVoice('decoy_pop', { gain: 0.5, rate: 0.6, priority: PRIO_SELF })
        }
        if (e.weapon === 'lava') {
          const victim = lastSnapshot?.players.find(p => p.id === e.to)
          const pos = victim?.pos ?? listener.pos
          playWorldOrSelf('lava_sizzle', pos, e.to === selfId, 0.62, listener, 5, 0.08, 45)
        }
      } else if (e.t === 'boom') {
        const s = computeSpatial(e.pos, listener, 12, 0.032, 190)
        startVoice('boom', { gain: 0.92, pitchVar: 0.04, spatial: s, priority: s.dist < 22 ? PRIO_SELF : PRIO_WORLD })
        duckAmbience(s.dist)
      } else if (e.t === 'reload' && e.by === selfId) {
        const gun = lastSnapshot?.players.find(p => p.id === selfId)?.weapon
        startVoice('reload', { gain: 0.46, rate: (gun && RELOAD_RATE[gun]) ?? 1, pitchVar: 0.03, priority: PRIO_SELF })
      } else if (e.t === 'swing') {
        const who = lastSnapshot?.players.find(p => p.id === e.by)
        playWorldOrSelf('dash', who?.pos ?? listener.pos, e.by === selfId, 0.3, listener, 3, 0.14, 25, 1.7, 0.08)
      } else if (e.t === 'bonk') {
        // A head goes bonk, a back goes BONK, a wall goes clang.
        playWorldOrSelf(e.on === 'thing' ? 'shield_thud' : 'bonk', e.pos, e.by === selfId, e.on === 'back' ? 0.9 : 0.68, listener, 5, 0.08, 55, e.on === 'thing' ? 1.7 : e.on === 'back' ? 0.66 : 0.9, 0.08)
      } else if (e.t === 'dry') {
        startVoice('ui_click', { gain: 0.42, rate: 0.7, priority: PRIO_SELF })
      } else if (e.t === 'jump' && e.by === selfId) {
        startVoice('jump', { gain: 0.34, pitchVar: 0.04, priority: PRIO_SELF })
      } else if (e.t === 'pickup' && e.by === selfId) {
        startVoice('pickup', { gain: 0.48, priority: PRIO_SELF })
      } else if (e.t === 'hook') {
        const isSelf = e.by === selfId
        const shooter = lastSnapshot?.players.find(p => p.id === e.by)
        playWorldOrSelf('hook_shoot', shooter?.pos ?? e.pos, isSelf, 0.42, listener, 4, 0.1, 40, 1, 0.05)
        playWorldOrSelf('hook_bite', e.pos, isSelf, 0.48, listener, 4, 0.1, 45, 1, 0.06)
      } else if (e.t === 'pad') {
        playWorldOrSelf('pad_boing', e.pos, e.by === selfId, 0.62, listener, 6, 0.07, 65, 1, 0.07)
      } else if (e.t === 'zip') {
        const rider = lastSnapshot?.players.find(p => p.id === e.by)
        playWorldOrSelf('hook_bite', rider?.pos ?? listener.pos, e.by === selfId, 0.34, listener, 4, 0.1, 35, 1.25, 0.05)
      } else if (e.t === 'ability') {
        const isSelf = e.by === selfId
        if (e.cls === 'scout') {
          playWorldOrSelf('dash', e.pos, isSelf, 0.56, listener, 4, 0.09, 40, 1, 0.06)
        } else if (e.cls === 'trooper') {
          playWorldOrSelf('dash', e.pos, isSelf, 0.38, listener, 4, 0.1, 35, 1.28, 0.05)
        } else if (e.cls === 'sniper') {
          playWorldOrSelf('dash', e.pos, isSelf, 0.32, listener, 4, 0.1, 30, 0.86, 0.05)
        } else if (e.cls === 'heavy') {
          playWorldOrSelf('shield_thud', e.pos, isSelf, 0.68, listener, 6, 0.07, 65, 1, 0.04)
        } else if (e.cls === 'engineer') {
          playWorldOrSelf('turret_build', e.pos, isSelf, 0.56, listener, 5, 0.08, 50, 1, 0.05)
        } else if (e.cls === 'medic') {
          playWorldOrSelf('pickup', e.pos, isSelf, 0.42, listener, 5, 0.08, 45, 0.82, 0.04)
        }
      } else if (e.t === 'gone') {
        if (e.kind === 'bomb') {
          bombGoneAt = simTime
          const s = computeSpatial(e.pos, listener, 9, 0.045, 120)
          startVoice('party_bomb', { gain: 0.82, pitchVar: 0.05, spatial: s, priority: s.dist < 25 ? PRIO_SELF : PRIO_WORLD })
          duckAmbience(s.dist)
        } else if (e.kind === 'decoy') {
          const s = computeSpatial(e.pos, listener, 6, 0.07, 70)
          startVoice('decoy_pop', { gain: 0.62, pitchVar: 0.08, spatial: s, priority: PRIO_WORLD })
        } else if (e.kind === 'turret') {
          const s = computeSpatial(e.pos, listener, 6, 0.065, 75)
          startVoice('turret_down', { gain: 0.64, pitchVar: 0.04, spatial: s, priority: PRIO_WORLD })
        } else if (e.kind === 'shield') {
          const s = computeSpatial(e.pos, listener, 6, 0.08, 55)
          startVoice('hook_release', { gain: 0.46, rate: 0.72, pitchVar: 0.05, spatial: s, priority: PRIO_WORLD })
        }
      } else if (e.t === 'shove') {
        if (simTime - bombGoneAt > 0.15) {
          const idx = recentBombs.findIndex(b => Math.hypot(b.pos.x - e.pos.x, b.pos.y - e.pos.y, b.pos.z - e.pos.z) < 4)
          if (idx >= 0) {
            recentBombs.splice(idx, 1)
            bombGoneAt = simTime
            const s = computeSpatial(e.pos, listener, 9, 0.045, 120)
            startVoice('party_bomb', { gain: 0.82, pitchVar: 0.05, spatial: s, priority: s.dist < 25 ? PRIO_SELF : PRIO_WORLD })
          }
        }
      } else if (e.t === 'chaos') {
        startVoice(CHAOS_STING[e.kind], { gain: 0.62, priority: PRIO_SELF, ignoreChaos: true })
      } else if (e.t === 'built') {
        playWorldOrSelf('turret_build', e.pos, e.by === selfId, 0.5, listener, 5, 0.08, 50, 1.25, 0.06)
        playWorldOrSelf('pad_boing', e.pos, e.by === selfId, 0.2, listener, 4, 0.1, 35, 1.5, 0.08)
      } else if (e.t === 'broke') {
        playWorldOrSelf('shield_thud', e.pos, false, 0.6, listener, 5, 0.08, 55, 0.85, 0.08)
      } else if (e.t === 'bounce') {
        const power = Math.max(0.1, Math.min(1, e.power))
        const pitch = 0.72 + power * 0.68
        playDuckQuack(e.pos, false, listener, pitch, 0.25 + power * 0.62)
      } else if (e.t === 'goal') {
        // Slow deep celebratory rubber-duck honk!
        startVoice('duck_2', { gain: 0.92, rate: 0.48, priority: PRIO_SELF, ignoreChaos: true })
        startVoice('duck_1', { gain: 0.68, rate: 0.62, priority: PRIO_SELF, ignoreChaos: true })
        startVoice('match_end', { gain: 0.45, rate: 1.05, priority: PRIO_SELF, ignoreChaos: true })
      } else if (e.t === 'objective') {
        startVoice('match_start', { gain: 0.38, rate: 1.15, priority: PRIO_SELF, ignoreChaos: true })
      } else if (e.t === 'phase' && e.phase !== lastPhase) {
        lastPhase = e.phase
        startVoice(e.phase === 'playing' ? 'match_start' : 'match_end', { gain: 0.58, priority: PRIO_SELF, ignoreChaos: true })
      }
    }
  }

  const update = (view: Snapshot, selfId: number, dt: number) => {
    const safeDt = Math.max(0, Math.min(dt, 0.25))
    simTime += safeDt
    lastSnapshot = view

    const map = getCachedMap(view.mapId)
    const self = view.players.find(p => p.id === selfId)
    if (self?.alive && self.weapon !== inHand) {
      if (inHand) startVoice('reload', { gain: 0.2, rate: 1.7, pitchVar: 0.05, priority: PRIO_SELF })
      inHand = self.weapon
    }
    // The slap of the magazine going in, each shell, and the bolt after an empty one: in step with the hands.
    const share = self?.alive && self.reloading ? self.reload : 0, def = self && WEAPONS[self.weapon]
    if (share && def) {
      if (!loadShare) loadEmpty = !self.ammo[self.weapon]
      const slap = def.shells ? 0.5 : loadEmpty ? RELOAD.in : RELOAD.in / RELOAD.topped, clack = (at: number, rate: number) => { if (loadShare < at && share >= at) startVoice('hook_bite', { gain: 0.26, rate, pitchVar: 0.04, priority: PRIO_SELF }) }
      clack(slap, 0.8)
      if (loadEmpty && !def.shells) clack(0.84, 1.25)
    }
    loadShare = share
    if (self) lastListener = { pos: self.pos, yaw: self.yaw }

    // Chaos audio processing: moon muffles & slows; speed nudges pitch/rate up
    const nextChaos = view.chaos ? view.chaos.kind : null
    if (nextChaos !== chaosKind) {
      chaosKind = nextChaos
      chaosRate = chaosKind === 'moon' ? MOON_RATE : chaosKind === 'speed' ? SPEED_RATE : 1
      if (context && chaosFilter) {
        const cutoff = chaosKind === 'moon' ? MOON_CUTOFF : OPEN_CUTOFF
        chaosFilter.frequency.setTargetAtTime(cutoff, context.currentTime, 0.18)
      }
    }

    // Smoothly recover ambience after explosion ducking
    if (duckLevel < 1) {
      duckLevel = Math.min(1, duckLevel + safeDt * 0.72)
      if (context && ambienceBus) {
        ambienceBus.gain.setTargetAtTime(AMBIENCE_GAIN * duckLevel, context.currentTime, 0.08)
      }
    }

    // Per-map ambience loop with cross-fade on map change
    const desiredAmb = MAP_AMBIENCE[view.mapId] ?? 'amb_island'
    if (context && desiredAmb !== currentAmbId && buffers.has(desiredAmb)) {
      if (ambienceVoice && !ambienceVoice.stopped) {
        ambienceVoice.gainNode.gain.setTargetAtTime(0, context.currentTime, 0.35)
        fadingAmbience.push({ voice: ambienceVoice, left: 1.5 })
      }
      const initialGain = currentAmbId ? 0 : 1
      const nextVoice = startVoice(desiredAmb, {
        gain: 1,
        initialGain,
        loop: true,
        bus: 'ambience',
        priority: PRIO_AMBIENCE,
        isProtected: true,
      })
      if (nextVoice) {
        if (initialGain === 0) nextVoice.gainNode.gain.setTargetAtTime(1, context.currentTime, 0.45)
        ambienceVoice = nextVoice
        currentAmbId = desiredAmb
      }
    }
    if (ambienceVoice && !ambienceVoice.stopped && context) {
      ambienceVoice.src.playbackRate.setTargetAtTime(chaosRate, context.currentTime, 0.12)
    }
    for (let i = fadingAmbience.length - 1; i >= 0; i--) {
      fadingAmbience[i].left -= safeDt
      if (fadingAmbience[i].left <= 0) {
        fadingAmbience[i].voice.stop()
        fadingAmbience.splice(i, 1)
      }
    }

    // Decay recent bombs fallback queue
    for (let i = recentBombs.length - 1; i >= 0; i--) {
      recentBombs[i].left -= safeDt
      if (recentBombs[i].left <= 0) recentBombs.splice(i, 1)
    }

    // Track footsteps, slides, landings, grapple loops/release, zipline, splash, lava, fall whistle
    const aliveIds = new Set<number>()
    const activeHooks = new Set<number>()
    const activeZips = new Set<number>()
    for (const p of view.players) {
      if (!p.alive) continue
      aliveIds.add(p.id)
      const isSelf = p.id === selfId
      const prevG = wasGrounded.get(p.id)
      const prevMinVy = airMinVy.get(p.id) ?? 0
      const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z)

      // Splash on entering water
      const prevY = prevPlayerY.get(p.id)
      if (prevY !== undefined && prevY > map.waterY + 0.15 && p.pos.y <= map.waterY + 0.15 && p.vel.y < -2.2) {
        playWorldOrSelf('splash', p.pos, isSelf, 0.58, lastListener, 5, 0.08, 55)
      }
      prevPlayerY.set(p.id, p.pos.y)

      // Lava sizzle when standing in a lava pool
      let lCd = Math.max(0, (lavaCooldown.get(p.id) ?? 0) - safeDt)
      if (lCd <= 0 && map.lava.length > 0) {
        for (const pool of map.lava) {
          if (Math.hypot(p.pos.x - pool.pos.x, p.pos.z - pool.pos.z) <= pool.radius && p.pos.y <= pool.pos.y + 0.4) {
            playWorldOrSelf('lava_sizzle', p.pos, isSelf, 0.54, lastListener, 4, 0.09, 40)
            lCd = 1.1
            break
          }
        }
      }
      lavaCooldown.set(p.id, lCd)

      // Falling whistle when thrown far and dropping fast
      let wCd = Math.max(0, (whistleCooldown.get(p.id) ?? 0) - safeDt)
      if (p.grounded) {
        wCd = 0
      } else if (wCd <= 0 && p.vehicle == null && p.zip == null && p.hook == null && p.vel.y < -15) {
        playWorldOrSelf('fall_whistle', p.pos, isSelf, 0.46, lastListener, 5, 0.06, 55, 1, 0.06)
        wCd = 2.6
      }
      whistleCooldown.set(p.id, wCd)

      // Grapple strain loop & release
      const hooked = p.hook != null
      const prevH = wasHooked.get(p.id) ?? false
      if (hooked) {
        activeHooks.add(p.id)
        const spatial = isSelf
          ? { gain: 1, pan: 0, cutoff: 18000, dist: 0 }
          : computeSpatial(p.pos, lastListener, 4, 0.12, 26)
        const rate = 0.85 + Math.min(speed / 30, 1) * 0.45
        const existing = hookLoops.get(p.id)
        if (existing && !existing.stopped) {
          updateLoop(existing, 0.28, rate, spatial)
        } else if (spatial.gain > 0.05) {
          const started = startVoice('hook_strain', {
            gain: 0.28,
            rate,
            spatial: isSelf ? undefined : spatial,
            loop: true,
            priority: isSelf ? PRIO_SELF : PRIO_WORLD,
          })
          if (started) hookLoops.set(p.id, started)
        }
      } else if (prevH) {
        playWorldOrSelf('hook_release', p.pos, isSelf, 0.42, lastListener, 4, 0.1, 35)
      }
      wasHooked.set(p.id, hooked)

      // Zipline whirr loop that rises with speed
      if (p.zip != null) {
        activeZips.add(p.id)
        const spatial = isSelf
          ? { gain: 1, pan: 0, cutoff: 18000, dist: 0 }
          : computeSpatial(p.pos, lastListener, 5, 0.1, 36)
        const rate = 0.72 + Math.min(speed / 24, 1) * 0.95
        const existing = zipLoops.get(p.id)
        if (existing && !existing.stopped) {
          updateLoop(existing, 0.34, rate, spatial)
        } else if (spatial.gain > 0.05) {
          const started = startVoice('zip_loop', {
            gain: 0.34,
            rate,
            spatial: isSelf ? undefined : spatial,
            loop: true,
            priority: isSelf ? PRIO_SELF : PRIO_WORLD,
          })
          if (started) zipLoops.set(p.id, started)
        }
      }

      if (!p.grounded) {
        airMinVy.set(p.id, Math.min(prevMinVy, p.vel.y))
      } else {
        if (prevG === false && prevMinVy < -3.0 && p.vehicle == null) {
          const intensity = Math.max(0.45, Math.min(1, (-prevMinVy - 2.5) / 10))
          if (isSelf) {
            startVoice('land', { gain: 0.5 * intensity, pitchVar: 0.04, priority: PRIO_SELF })
          } else {
            const s = computeSpatial(p.pos, lastListener, 3, 0.16, 28)
            startVoice('land', { gain: 0.42 * intensity, pitchVar: 0.04, spatial: s, priority: PRIO_DETAIL })
          }
        }
        airMinVy.set(p.id, 0)
      }
      wasGrounded.set(p.id, p.grounded)

      if (p.vehicle != null || p.zip != null) continue
      const horizSpeed = Math.hypot(p.vel.x, p.vel.z)
      if (p.sliding && p.grounded) {
        const sc = (slideClock.get(p.id) ?? 0.5) + safeDt
        if (sc >= 0.48) {
          slideClock.set(p.id, 0)
          if (isSelf) {
            startVoice('slide', { gain: 0.34, pitchVar: 0.04, priority: PRIO_SELF })
          } else {
            const s = computeSpatial(p.pos, lastListener, 3, 0.18, 26)
            startVoice('slide', { gain: 0.28, pitchVar: 0.04, spatial: s, priority: PRIO_DETAIL })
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
              startVoice(stepId, { gain: 0.26, pitchVar: 0.04, priority: PRIO_SELF })
            } else {
              const s = computeSpatial(p.pos, lastListener, 3, 0.2, 32)
              startVoice(stepId, { gain: 0.28, pitchVar: 0.04, spatial: s, priority: PRIO_DETAIL })
            }
          } else {
            stepClock.set(p.id, fc)
          }
        }
      }
    }

    for (const [id, voice] of hookLoops) {
      if (!activeHooks.has(id)) {
        voice.stop()
        hookLoops.delete(id)
      }
    }
    for (const [id, voice] of zipLoops) {
      if (!activeZips.has(id)) {
        voice.stop()
        zipLoops.delete(id)
      }
    }

    for (const id of wasGrounded.keys()) {
      if (!aliveIds.has(id)) {
        wasGrounded.delete(id)
        airMinVy.delete(id)
        stepClock.delete(id)
        slideClock.delete(id)
        wasHooked.delete(id)
        prevPlayerY.delete(id)
        whistleCooldown.delete(id)
        lavaCooldown.delete(id)
      }
    }

    // Vent wind loop near rising air columns
    let bestVent = 0
    for (const vent of map.vents) {
      const horiz = Math.hypot(lastListener.pos.x - vent.pos.x, lastListener.pos.z - vent.pos.z)
      if (horiz > vent.radius + 9) continue
      if (lastListener.pos.y < vent.pos.y - 3 || lastListener.pos.y > vent.top + 4) continue
      const inside = horiz <= vent.radius + 0.5
      const proximity = inside ? 1 : 1 - (horiz - vent.radius) / 9
      if (proximity > bestVent) bestVent = proximity
    }
    // The same wind in your ears when you fly fast, rising with speed.
    const flyer = view.players.find((p) => p.id === selfId)
    if (flyer?.alive && !flyer.grounded && flyer.vehicle == null) {
      const rush = Math.min(1, (Math.hypot(flyer.vel.x, flyer.vel.y, flyer.vel.z) - 13) / 17)
      if (rush > bestVent) bestVent = rush
    }
    if (bestVent > 0.02) {
      const gain = 0.34 * bestVent
      const rate = 0.88 + bestVent * 0.28
      if (ventVoice && !ventVoice.stopped) {
        updateLoop(ventVoice, gain, rate)
      } else {
        ventVoice = startVoice('vent_loop', {
          gain,
          rate,
          loop: true,
          priority: PRIO_WORLD,
        })
      }
    } else if (ventVoice) {
      ventVoice.stop()
      ventVoice = null
    }

    // Healing ring hum loop around nearest active heal field
    let healGain = 0
    let healSpatial: SpatialParams | undefined
    for (const g of view.gadgets) {
      if (g.kind !== 'heal') continue
      const s = computeSpatial(g.pos, lastListener, 5, 0.1, 26)
      if (s.gain > healGain) {
        healGain = s.gain
        healSpatial = s
      }
    }
    if (healGain > 0.04 && healSpatial) {
      if (healVoice && !healVoice.stopped) {
        updateLoop(healVoice, 0.28, 1, healSpatial)
      } else {
        healVoice = startVoice('heal_loop', {
          gain: 0.28,
          spatial: healSpatial,
          loop: true,
          priority: PRIO_WORLD,
        })
      }
    } else if (healVoice) {
      healVoice.stop()
      healVoice = null
    }

    // Buggy engine loops & splash
    const activeVehicles = new Set<number>()
    for (const v of view.vehicles) {
      const pvy = prevVehicleY.get(v.id)
      if (v.alive && pvy !== undefined && pvy > map.waterY + 0.2 && v.pos.y <= map.waterY + 0.2 && v.vel.y < -2.2) {
        playWorldOrSelf('splash', v.pos, false, 0.72, lastListener, 7, 0.06, 70, 0.84)
      }
      prevVehicleY.set(v.id, v.pos.y)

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
          priority: isDriver ? PRIO_SELF : PRIO_WORLD,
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

    // Projectiles: rocket flight loops, bouncing quacking ducks, party bombs
    const activeRockets = new Set<number>()
    const activeDucks = new Set<number>()
    for (const r of view.projectiles) {
      if (r.kind === 'rocket') {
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
            priority: spatial.dist < 22 ? PRIO_SELF : PRIO_WORLD,
          })
          if (started) rocketLoops.set(r.id, started)
        }
      } else if (r.kind === 'duck') {
        activeDucks.add(r.id)
        const st = duckState.get(r.id)
        if (!st) {
          duckState.set(r.id, { vel: { ...r.vel }, pos: { ...r.pos }, pitch: duckPitchForId(r.id), bounces: 0, lastQuack: simTime })
        } else {
          const prevSpd = Math.hypot(st.vel.x, st.vel.y, st.vel.z)
          const currSpd = Math.hypot(r.vel.x, r.vel.y, r.vel.z)
          const dot = st.vel.x * r.vel.x + st.vel.y * r.vel.y + st.vel.z * r.vel.z
          const bounced =
            (r.vel.y > st.vel.y + 3.0 && r.vel.y > 0.5) ||
            (prevSpd > 3 && currSpd > 1 && dot < prevSpd * currSpd * 0.35)
          if (bounced && simTime - st.lastQuack >= 0.11) {
            st.bounces++
            st.lastQuack = simTime
            const bouncePitch = st.pitch * (1 + Math.min(st.bounces, 4) * 0.05)
            playDuckQuack(r.pos, false, lastListener, bouncePitch, 0.68, r.id + st.bounces)
          }
          st.vel = { ...r.vel }
          st.pos = { ...r.pos }
        }
      } else if (r.kind === 'bomb') {
        recentBombs.push({ pos: { ...r.pos }, left: 0.6 })
        if (recentBombs.length > 16) recentBombs.shift()
      }
    }
    for (const [rid, voice] of rocketLoops) {
      if (!activeRockets.has(rid)) {
        voice.stop()
        rocketLoops.delete(rid)
      }
    }
    for (const did of duckState.keys()) {
      if (!activeDucks.has(did)) duckState.delete(did)
    }
  }

  const ui = (name: Name) => {
    unlock()
    const id: SoundId = name === 'back' ? 'ui_back' : name === 'start' ? 'ui_start' : 'ui_click'
    startVoice(id, { gain: 0.42, bus: 'ui', priority: PRIO_SELF, ignoreChaos: true })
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
