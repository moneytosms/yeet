// Your own gun, a moment ahead of the server: runs the server's rules on your input, so that a shot is seen, heard and
// felt in the frame you click. The server still decides what was hit, and its copy of a shot already shown is dropped.
import { eyeOf } from '../../shared/combat.ts'
import { BUGGY, DT, FOES, PLAYER, TICK_RATE, WEAPONS } from '../../shared/constants.ts'
import { rayBox, rayWorld } from '../../shared/space.ts'
import { cold, pull, reloadSeconds, reloadShare, rounds, spreadOf, type Trigger } from '../../shared/trigger.ts'
import { Button, type GameEvent, type MapDef, type Player, type Snapshot, type Vec3, type WeaponId } from '../../shared/types.ts'

type Aim = { yaw: number; pitch: number }
/** Something shown before the server said so. */
interface Told { weapon: WeaponId; at: number }
interface Load extends Told { rounds: number }

/** Milliseconds after which an unanswered shot is taken back, and a disagreement about reloading is settled the server's way. */
const FORGET = 1200, SETTLE = 700

export class Shots {
  private t: Trigger = cold()
  private weapon: WeaponId | null = null
  private seen: WeaponId | null = null
  private reloading = false
  private held = 0
  private tickAt = 0
  private alive = false
  private shots: Told[] = []
  private reloads: Told[] = []
  private swings: Told[] = []
  /** Rounds put into a magazine here, but not yet on the server. */
  private loads: Load[] = []
  /** What the server said last about rounds. */
  private ammo: Player['ammo'] = {}
  private spare: Player['spare'] = {}
  /** Our shots in the events that came with it. */
  private fired: Player['ammo'] = {}
  /** Since when we and the server see reloading differently, and when we last held the same gun. */
  private apart = 0
  private agreed = 0
  /** A shot already shown that the next tick still has to send, and the aim it left with. */
  private early: Aim | null = null
  private view: Snapshot | null = null
  private out: GameEvent[] = []

  constructor(private map: () => MapDef, private onShot: (weapon: WeaponId) => void) {}

  /** Lines up with the server where only it can know: spawning, guns found, rounds gone. */
  private sync(view: Snapshot, self: Player, now: number) {
    this.view = view
    const old = (list: Told[]) => { while (list.length && now - list[0].at > FORGET) list.shift() }
    old(this.shots); old(this.reloads); old(this.swings); old(this.loads)
    // Nothing was sent for a while: a menu was up.
    if (now - this.tickAt > 250) {
      this.held = 0; this.early = null
      this.t.burst = this.t.click = this.t.heat = this.t.bonk = 0
      for (const k of ['wait', 'draw', 'swing'] as const) this.t[k] = Math.max(0, this.t[k] - (now - this.tickAt) / 1000)
    }
    if (self.alive && !this.alive) { this.t = cold(); this.reloading = false; this.shots = []; this.reloads = []; this.swings = []; this.loads = []; this.early = null; this.weapon = null }
    this.alive = self.alive
    if (self.weapon === this.weapon) this.agreed = now
    if (this.weapon === null || (self.weapon !== this.weapon && (self.weapon !== this.seen || now - this.agreed > SETTLE))) { this.weapon = self.weapon; this.reloading = self.reloading; this.t.burst = this.t.click = 0; this.early = null }
    this.seen = self.weapon
    for (const gun of self.guns) {
      // Rounds left the pocket, or came from nowhere for a gun that never runs out: the server has reloaded too.
      const came = self.spare[gun] === undefined ? (self.ammo[gun] ?? 0) + (this.fired[gun] ?? 0) - (this.ammo[gun] ?? Infinity) : (this.spare[gun] ?? 0) - self.spare[gun]
      for (let n = WEAPONS[gun].shells ? came : Math.min(1, came); n > 0; n--) {
        const at = this.loads.findIndex((l) => l.weapon === gun)
        if (at >= 0) this.loads.splice(at, 1)
      }
    }
    this.ammo = { ...self.ammo }
    this.fired = {}
    this.spare = { ...self.spare }
    if (this.reloading === self.reloading || this.loads.length) this.apart = now
    else if (now - this.apart > SETTLE) {
      this.reloading = self.reloading
      this.t.empty = !self.ammo[this.weapon]
      this.t.filled = false
      this.t.reload = (1 - self.reload) * reloadSeconds(this.weapon, this.t.empty)
      this.apart = now
    }
  }

  /** What is in the magazine once the server has caught up. */
  private left(self: Player, gun = this.weapon!): number {
    return Math.max(0, (self.ammo[gun] ?? 0) + this.loaded(gun) - (this.endless(gun) ? 0 : this.shots.filter((s) => s.weapon === gun).length))
  }
  private loaded(gun: WeaponId) { return this.loads.reduce((n, l) => n + (l.weapon === gun ? l.rounds : 0), 0) }
  private endless(gun: WeaponId) { return this.view?.chaos?.kind === 'rockets' || !!WEAPONS[gun].melee }
  private hands(self: Player) {
    const gun = this.weapon!, ammo = { ...self.ammo }, spare = { ...self.spare }
    if (ammo[gun] !== undefined) ammo[gun] = this.left(self) + (this.early && !this.endless(gun) ? 1 : 0)
    if (spare[gun] !== undefined) spare[gun] = Math.max(0, spare[gun] - this.loaded(gun))
    return { weapon: gun, ammo, spare, reloading: this.reloading, vehicle: self.vehicle }
  }
  private may(view: Snapshot, self: Player) { return self.alive && !(self.vehicle !== null && self.seat === 0) && view.phase === 'playing' }

  /** Every tick, with the input about to be sent. */
  tick(view: Snapshot, self: Player, i: Aim & { buttons: number }, now: number) {
    this.sync(view, self, now)
    const pressed = i.buttons & ~this.held
    this.held = i.buttons
    this.tickAt = now
    if (!this.may(view, self)) { this.early = null; return }
    const hands = this.hands(self), did = pull(hands, this.t, i.buttons, pressed, true, view.chaos?.kind === 'rockets')
    this.weapon = hands.weapon
    this.reloading = hands.reloading
    if (did.loaded) this.loads.push({ weapon: hands.weapon, rounds: did.loaded, at: now })
    if (did.reload) { this.reloads.push({ weapon: hands.weapon, at: now }); this.out.push({ t: 'reload', by: self.id }) }
    if (did.swing) { this.swings.push({ weapon: 'bonk', at: now }); this.out.push({ t: 'swing', by: self.id }) }
    if (did.dry) this.out.push({ t: 'dry', by: self.id })
    if (did.fired !== null && !this.early) this.show(view, self, i, did.fired, (i.buttons & Button.Aim) !== 0, now)
    this.early = null
  }

  /** Every frame: if the coming tick is sure to fire, shows the shot right away. True when it did. */
  ahead(view: Snapshot, self: Player, buttons: number, aim: () => Aim, now: number): boolean {
    // News may have come since the last tick: a shot answered along with the reload before it.
    this.sync(view, self, now)
    if (this.early || this.weapon === null || !this.may(view, self) || now - this.tickAt > 100 || this.t.wait > (now - this.tickAt) / 1000) return false
    const did = pull(this.hands(self), { ...this.t }, buttons, buttons & ~this.held, true, view.chaos?.kind === 'rockets')
    if (did.fired === null || did.loaded || buttons & (Button.Next | Button.Prev | Button.Slot1 | Button.Slot2 | Button.Slot3 | Button.Slot4 | Button.Melee)) return false
    const at = aim()
    this.show(view, self, at, did.fired, (buttons & Button.Aim) !== 0, now)
    this.early = at
    return true
  }
  /** The aim of a shot already shown, which the next input has to carry, trigger down. */
  get owed(): Aim | null { return this.early }

  private show(view: Snapshot, self: Player, aim: Aim, heat: number, aiming: boolean, now: number) {
    const gun = this.weapon!, def = WEAPONS[gun], from = eyeOf(self), p = { ...self, weapon: gun, ammo: { [gun]: this.left(self) - (this.endless(gun) ? 0 : 1) } }
    const to = rounds(p, aim.yaw, aim.pitch, spreadOf(p, aiming, heat)).map((d) => {
      const t = gun === 'rocket' || gun === 'duck' ? 1 : gun === 'blower' ? def.range : this.reach(view, self, from, d, def.range)
      return { x: from.x + d.x * t, y: from.y + d.y * t, z: from.z + d.z * t }
    })
    this.shots.push({ weapon: gun, at: now })
    this.out.push({ t: 'shot', by: self.id, weapon: gun, from, to })
    this.onShot(gun)
  }

  /** How far a round goes, as far as we can see. */
  private reach(view: Snapshot, self: Player, o: Vec3, d: Vec3, max: number): number {
    let t = rayWorld(this.map(), o, d, max)
    const body = (at: Vec3, r: number, h: number) => { t = Math.min(t, rayBox(o, d, at.x - r, at.y, at.z - r, at.x + r, at.y + h, at.z + r)) }
    for (const p of view.players) if (p.id !== self.id && p.alive && (self.team === 0 || p.team !== self.team)) body(p.pos, PLAYER.radius, PLAYER.height)
    for (const v of view.vehicles) if (v.alive && v.id !== self.vehicle) body(v.pos, BUGGY.width / 2, 1)
    for (const f of view.foes) body(f.pos, FOES[f.kind].radius, FOES[f.kind].height)
    return t
  }

  /** The server's events without those already shown here. */
  heard(ev: GameEvent[], selfId: number): GameEvent[] {
    return ev.filter((e) => {
      if (e.t === 'reload' && e.by === selfId) return !this.reloads.shift()
      if (e.t === 'swing' && e.by === selfId) return !this.swings.shift()
      if (e.t !== 'shot' || e.by !== selfId) return true
      // A turret's shots go by its owner's name.
      if (this.view?.gadgets.some((g) => g.kind === 'turret' && g.owner === selfId && Math.hypot(g.pos.x - e.from.x, g.pos.z - e.from.z) < 0.6)) return true
      this.fired[e.weapon] = (this.fired[e.weapon] ?? 0) + 1
      const n = this.shots.findIndex((s) => s.weapon === e.weapon)
      if (n >= 0) this.shots.splice(n, 1)
      return n < 0
    })
  }

  /** Shots, reloads and swings to show now. */
  take(): GameEvent[] { return this.out.splice(0) }

  /** Puts the gun as it is here into the picture. */
  dress(self: Player) {
    if (!self.alive || this.weapon === null || this.weapon !== self.weapon) return
    const { ammo, spare } = this.early ? { ammo: { ...self.ammo, ...(self.ammo[this.weapon] !== undefined && { [this.weapon]: this.left(self) }) }, spare: this.hands(self).spare } : this.hands(self)
    self.ammo = ammo
    self.spare = spare
    self.reloading = this.reloading
    self.reload = reloadShare({ ...self, weapon: this.weapon }, this.t)
  }

  /** Radians a round could stray right now. */
  spread(self: Player, aiming: boolean, now: number): number {
    const since = Math.min(4, (now - this.tickAt) / 1000 * TICK_RATE) * DT
    return spreadOf(self, aiming, this.t.heat * Math.exp(-since / WEAPONS[self.weapon].calm))
  }
}
