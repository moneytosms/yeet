// Your own gun, a moment ahead of the server: runs the server's rules on your input, so that a shot is seen, heard and
// felt in the frame you click. The server still decides what was hit, and its copy of a shot already shown is dropped.
import { eyeOf } from '../../shared/combat.ts'
import { BUGGY, DT, FOES, PLAYER, TICK_RATE, WEAPONS } from '../../shared/constants.ts'
import { rayBox, rayWorld } from '../../shared/space.ts'
import { cold, pull, rounds, spreadOf, type Trigger } from '../../shared/trigger.ts'
import { Button, type GameEvent, type MapDef, type Player, type Snapshot, type Vec3, type WeaponId } from '../../shared/types.ts'

type Aim = { yaw: number; pitch: number }
/** Something shown before the server said so. */
interface Told { weapon: WeaponId; at: number }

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
  /** Reloaded here, but not yet on the server. */
  private filled: Told | null = null
  private rounds: Player['ammo'] = {}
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
    old(this.shots); old(this.reloads)
    // Nothing was sent for a while: a menu was up.
    if (now - this.tickAt > 250) { this.held = 0; this.early = null; this.t.burst = this.t.click = this.t.heat = 0; this.t.wait = Math.max(0, this.t.wait - (now - this.tickAt) / 1000) }
    if (self.alive && !this.alive) { this.t = cold(); this.reloading = false; this.shots = []; this.reloads = []; this.filled = this.early = null; this.weapon = null }
    this.alive = self.alive
    if (self.weapon === this.weapon) this.agreed = now
    if (this.weapon === null || (self.weapon !== this.weapon && (self.weapon !== this.seen || now - this.agreed > SETTLE))) { this.weapon = self.weapon; this.reloading = self.reloading; this.t.burst = this.t.click = 0; this.early = null }
    this.seen = self.weapon
    const gun = this.weapon, had = this.rounds[gun], has = self.ammo[gun]
    if (had !== undefined && has !== undefined && has > had) {
      this.filled = null
      if (has === WEAPONS[gun].mag) this.reloading = false
    }
    if (this.filled && (now - this.filled.at > FORGET || this.filled.weapon !== gun)) this.filled = null
    this.rounds = { ...self.ammo }
    if (this.reloading === self.reloading || this.filled) this.apart = now
    else if (now - this.apart > SETTLE) { this.reloading = self.reloading; this.t.reload = (1 - self.reload) * WEAPONS[gun].reload; this.apart = now }
  }

  /** What is in the magazine once the server has caught up. */
  private left(self: Player, gun = this.weapon!): number {
    const base = this.filled?.weapon === gun ? WEAPONS[gun].mag : self.ammo[gun] ?? 0
    return Math.max(0, base - (this.endless(gun) ? 0 : this.shots.filter((s) => s.weapon === gun).length))
  }
  private endless(gun: WeaponId) { return this.view?.chaos?.kind === 'rockets' || !!WEAPONS[gun].melee }
  private hands(self: Player) {
    const gun = this.weapon!, ammo = { ...self.ammo }
    ammo[gun] = this.left(self) + (this.early && !this.endless(gun) ? 1 : 0)
    return { weapon: gun, ammo, reloading: this.reloading }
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
    if (did.loaded) this.filled = { weapon: hands.weapon, at: now }
    if (did.reload) { this.reloads.push({ weapon: hands.weapon, at: now }); this.out.push({ t: 'reload', by: self.id }) }
    if (did.fired !== null && !this.early) this.show(view, self, i, did.fired, (i.buttons & Button.Aim) !== 0, now)
    this.early = null
  }

  /** Every frame: if the coming tick is sure to fire, shows the shot right away. True when it did. */
  ahead(view: Snapshot, self: Player, buttons: number, aim: () => Aim, now: number): boolean {
    // News may have come since the last tick: a shot answered along with the reload before it.
    this.sync(view, self, now)
    if (this.early || this.weapon === null || !this.may(view, self) || now - this.tickAt > 100 || this.t.wait > (now - this.tickAt) / 1000) return false
    const did = pull(this.hands(self), { ...this.t }, buttons, buttons & ~this.held, true, view.chaos?.kind === 'rockets')
    if (did.fired === null || did.loaded || buttons & (Button.Next | Button.Prev | Button.Slot1 | Button.Slot2 | Button.Slot3)) return false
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
      if (e.t !== 'shot' || e.by !== selfId) return true
      // A turret's shots go by its owner's name.
      if (this.view?.gadgets.some((g) => g.kind === 'turret' && g.owner === selfId && Math.hypot(g.pos.x - e.from.x, g.pos.z - e.from.z) < 0.6)) return true
      const n = this.shots.findIndex((s) => s.weapon === e.weapon)
      if (n >= 0) this.shots.splice(n, 1)
      return n < 0
    })
  }

  /** Shots and reloads to show now. */
  take(): GameEvent[] { return this.out.splice(0) }

  /** Puts the gun as it is here into the picture. */
  dress(self: Player) {
    if (!self.alive || this.weapon === null || this.weapon !== self.weapon) return
    self.ammo = { ...self.ammo, [this.weapon]: this.left(self) }
    self.reloading = this.reloading
    self.reload = this.reloading ? Math.max(0, Math.min(1, 1 - this.t.reload / WEAPONS[this.weapon].reload)) : 0
  }

  /** Radians a round could stray right now. */
  spread(self: Player, aiming: boolean, now: number): number {
    const since = Math.min(4, (now - this.tickAt) / 1000 * TICK_RATE) * DT
    return spreadOf(self, aiming, this.t.heat * Math.exp(-since / WEAPONS[self.weapon].calm))
  }
}
