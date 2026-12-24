import type { GameEvent, Snapshot, Vec3 } from '../shared/types'

type Listener = { pos: Vec3; yaw: number }
type Name = 'click' | 'back' | 'start'

export function createAudio() {
  let context: AudioContext | null = null
  let master: GainNode | null = null
  let muted = false
  let volume = 0.65
  let voices = 0
  let footClock = 0
  let lastPhase: string | null = null
  let engineOsc: OscillatorNode | null = null
  let engineGain: GainNode | null = null
  const unlock = () => {
    try {
      if (!context) {
        const Ctx = globalThis.AudioContext
        if (!Ctx) return
        context = new Ctx()
        master = context.createGain()
        master.connect(context.destination)
        master.gain.value = muted ? 0 : volume
      }
      if (context.state === 'suspended') void context.resume().catch(() => {})
    } catch { /* Audio is optional on unsupported devices. */ }
  }
  const tone = (freq: number, duration: number, wave: OscillatorType = 'sine', gain = 0.12, pan = 0, endFreq?: number) => {
    unlock()
    if (!context || !master || voices >= 12) return
    voices++
    const osc = context.createOscillator(), amp = context.createGain(), p = context.createStereoPanner()
    const now = context.currentTime
    osc.type = wave; osc.frequency.setValueAtTime(freq * (0.97 + Math.random() * 0.06), now)
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration)
    amp.gain.setValueAtTime(gain, now); amp.gain.exponentialRampToValueAtTime(0.001, now + duration)
    p.pan.value = Math.max(-1, Math.min(1, pan)); osc.connect(amp).connect(p).connect(master)
    osc.onended = () => { voices--; osc.disconnect(); amp.disconnect(); p.disconnect() }
    osc.start(); osc.stop(now + duration)
  }
  const spatial = (pos: Vec3, listener: Listener) => {
    const dx = pos.x - listener.pos.x, dz = pos.z - listener.pos.z
    const dist = Math.hypot(dx, pos.y - listener.pos.y, dz)
    const rightX = Math.cos(listener.yaw), rightZ = -Math.sin(listener.yaw)
    return { gain: 1 / (1 + dist * 0.12), pan: Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / Math.max(1, dist))) }
  }
  const at = (pos: Vec3, listener: Listener, f: number, d: number, w: OscillatorType, g: number) => {
    const s = spatial(pos, listener); tone(f, d, w, g * s.gain, s.pan)
  }
  const events = (ev: GameEvent[], selfId: number, listener: Listener) => {
    for (const e of ev) {
      if (e.t === 'shot') {
        if (e.by !== selfId) { at(e.from, listener, e.weapon === 'sniper' ? 160 : e.weapon === 'shotgun' ? 90 : e.weapon === 'rocket' ? 75 : 230, .14, 'sawtooth', .09); continue }
        const config = e.weapon === 'sniper' ? [110, .28, 'sawtooth'] : e.weapon === 'shotgun' ? [80, .22, 'square'] : e.weapon === 'rocket' ? [65, .3, 'sawtooth'] : [190, .12, 'square']
        tone(config[0] as number, config[1] as number, config[2] as OscillatorType, .2)
      } else if (e.t === 'hit' && e.by === selfId) tone(e.head ? 1250 : 850, e.head ? .15 : .08, 'square', .12)
      else if (e.t === 'kill' && e.by === selfId) tone(680, .25, 'sine', .12)
      else if (e.t === 'hit' && e.to === selfId) tone(95, .18, 'sawtooth', .18)
      else if (e.t === 'boom') at(e.pos, listener, 48, .55, 'sawtooth', .28)
      else if (e.t === 'reload' && e.by === selfId) { tone(480, .07, 'square', .08); setTimeout(() => tone(720, .07, 'square', .07), 110) }
      else if (e.t === 'jump' && e.by === selfId) tone(260, .11, 'sine', .08, 0, 420)
      else if (e.t === 'pickup' && e.by === selfId) tone(540, .22, 'sine', .1, 0, 900)
      else if (e.t === 'objective') tone(360, .4, 'triangle', .1, 0, 620)
      else if (e.t === 'phase' && e.phase !== lastPhase) { lastPhase = e.phase; tone(e.phase === 'playing' ? 520 : 310, .5, 'triangle', .12, 0, e.phase === 'playing' ? 780 : 180) }
    }
  }
  const update = (view: Snapshot, selfId: number, dt: number) => {
    const player = view.players.find(p => p.id === selfId)
    if (!player) return
    if (player.sliding && player.grounded) { footClock += dt; if (footClock > .35) { footClock = 0; tone(100, .12, 'sawtooth', .04) } }
    else if (player.grounded && Math.hypot(player.vel.x, player.vel.z) > 2) { footClock += dt; if (footClock > .34) { footClock = 0; tone(115, .055, 'triangle', .045) } }
    const vehicle = player.vehicle == null ? null : view.vehicles.find(v => v.id === player.vehicle)
    if (vehicle?.alive && player.seat === 0) {
      if (context && engineOsc && engineGain) { engineOsc.frequency.setTargetAtTime(48 + Math.hypot(vehicle.vel.x, vehicle.vel.z) * 18, context.currentTime, .08); engineGain.gain.setTargetAtTime(.045, context.currentTime, .1) }
      else { unlock(); if (context && master) { engineOsc = context.createOscillator(); engineGain = context.createGain(); engineOsc.type = 'sawtooth'; engineGain.gain.value = 0; engineOsc.connect(engineGain).connect(master); engineOsc.start() } }
    } else if (context && engineGain) engineGain.gain.setTargetAtTime(0, context.currentTime, .1)
  }
  const ui = (name: Name) => tone(name === 'back' ? 300 : name === 'start' ? 620 : 440, .07, 'triangle', .07)
  const setVolume = (v: number) => { volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = muted ? 0 : volume }
  const setMuted = (b: boolean) => { muted = b; if (master) master.gain.value = muted ? 0 : volume }
  return { unlock, events, update, ui, setVolume, setMuted }
}
