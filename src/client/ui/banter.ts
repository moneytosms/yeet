// Silly death classification, kill feed tags and dry shout lines. Never two the same in a row.
import type { GameEvent, Snapshot, Vec3, WeaponId } from '../../shared/types.ts'

export type SillyKind = 'roof' | 'duck' | 'lava' | 'turret' | 'decoy' | 'bomb' | 'long' | 'revenge' | 'buggy' | 'zone' | 'fall'
export type KillWeapon = Extract<GameEvent, { t: 'kill' }>['weapon']

export interface KillLine {
  by: number | null
  to: number
  weapon: KillWeapon
  kind: SillyKind | null
  /** Short dry cause shown inside the kill feed. */
  cause: string
  /** Bigger callout line when the death deserves one. */
  shout: string | null
  distance: number | null
}

const FEED_TAGS: Record<SillyKind, string[]> = {
  roof: ['Shoved off', 'Assisted exit', 'Express descent', 'Lost footing', 'Pushed off a ledge'],
  duck: ['Duck', 'Angry duck', 'Quacked', 'Duck to the face', 'Rubber menace'],
  lava: ['Lava', 'Hot soup', 'Floor is lava', 'Wrong shortcut', 'Volcano snack'],
  turret: ['Turret', 'Bad furniture', 'Auto-evicted', 'Desk lamp', 'Tripod'],
  decoy: ['Decoy', 'Cardboard trap', 'Shot a fake', 'Fell for it', 'Twin trick'],
  bomb: ['Party bomb', 'Uninvited guest', 'Bad confetti', 'Thrown out', 'Hosted'],
  long: ['Long shot', 'Postcard', 'Far away', 'Cross-map', 'Different postcode'],
  revenge: ['Revenge', 'Returned favour', 'Settled up', 'Receipt', 'Payback'],
  buggy: ['Buggy', 'Road tax', 'Bumper', 'No indicator', 'Double parked'],
  zone: ['Zone', 'Left outside', 'Too slow', 'Bad weather', 'Curfew'],
  fall: ['Gravity', 'Short stop', 'Missed the ground', 'Sea level', 'Long step'],
}

const SHOUTS: Record<SillyKind, string[]> = {
  roof: [
    '{to} left the roof via {by}.',
    '{by} filed {to} under gravity.',
    '{to} went downstairs without using the stairs.',
    '{by} gave {to} the scenic route down.',
    '{to} was politely removed from the skyline.',
    '{by} discovered {to} has no parachute.',
  ],
  duck: [
    '{to} lost a debate with a duck.',
    'A rubber duck did {to} in.',
    '{to} got quacked into next week.',
    '{by} delivered waterfowl to {to}.',
    'Never ignore a bouncing duck, {to}.',
    '{to}: 0. Duck: 1.',
  ],
  lava: [
    '{to} tested the lava. Still hot.',
    '{to} chose the spicy swimming pool.',
    'The volcano kept {to}.',
    '{to} mistook magma for a shortcut.',
    '{to} got folded into the terrain.',
    'Note to {to}: that glow is not decorative.',
  ],
  turret: [
    '{by} let the furniture handle {to}.',
    '{to} got outplayed by a tripod.',
    'The turret sends its regards to {to}.',
    '{to} lost a staring contest with hardware.',
    '{by} outsourced {to} to a toaster.',
    'Automated disappointment for {to}.',
  ],
  decoy: [
    '{to} shot a decoy and regretted it.',
    '{by} fooled {to} with a cardboard twin.',
    '{to} picked a fight with nobody.',
    'Two {by}s entered. {to} picked wrong.',
    '{to} lost to a stunt double.',
    '{to} got bamboozled by a mannequin.',
  ],
  bomb: [
    '{by} threw {to} out of the party.',
    '{to} caught the wrong end of the confetti.',
    'Party over for {to}.',
    '{by} bounced {to} into orbit.',
    '{to} was not on the guest list.',
    'Bad vibes, worse landing for {to}.',
  ],
  long: [
    '{by} sent {to} a postcard from {dist} m.',
    '{to} got tapped from {dist} m away.',
    '{by} hit {to} across the postcode ({dist} m).',
    'Distance record contender: {dist} m on {to}.',
    '{to} did not even hear the {dist} m bang.',
    '{by} billed {to} for {dist} m of postage.',
  ],
  revenge: [
    '{by} returned the favour to {to}.',
    'Account settled: {by} over {to}.',
    '{by} brought a receipt for {to}.',
    '{to} should not have started that with {by}.',
    '{by} got the last word on {to}.',
    'Revenge served lukewarm to {to}.',
  ],
  buggy: [
    '{to} stood in the bike lane.',
    '{by} forgot where the brake was.',
    '{to} met the front bumper.',
    '{by} parked on {to}.',
    'Yield to traffic, {to}.',
    '{to} is now part of the grille.',
  ],
  zone: [
    '{to} forgot to come inside.',
    'The zone claimed {to}.',
    '{to} lingered too long in the bad air.',
    'Curfew caught {to}.',
    '{to} lost a race against a circle.',
  ],
  fall: [
    '{to} took the long way down.',
    '{to} checked if the ground was still hard.',
    'Gravity stays undefeated against {to}.',
    '{to} stepped off the map with confidence.',
    '{to} went swimming in full kit.',
    'Nobody even touched {to}.',
  ],
}

const DEFAULT_CAUSES: Record<KillWeapon, string> = {
  rifle: 'Rifle', shotgun: 'Shotgun', sniper: 'Sniper', rocket: 'Rocket',
  smg: 'SMG', lmg: 'Machine gun', burst: 'Burst rifle', pistol: 'Pistol',
  duck: 'Duck', blower: 'Air cannon', buggy: 'Buggy', zone: 'Zone',
  fall: 'Sea', lava: 'Lava', bomb: 'Party bomb', turret: 'Turret',
  claws: 'Claws', bonk: 'Kitchenware', foe: 'Ducks', ball: 'Giant duck',
}

/** Deterministic non-repeating picker per key: never returns the same index twice in a row. */
export class LinePicker {
  private last = new Map<string, number>()
  private count = 0

  pick(key: string, options: readonly string[], seed?: number): string {
    if (options.length === 0) return ''
    if (options.length === 1) return options[0]
    const prev = this.last.get(key) ?? -1
    let idx = Math.abs((seed ?? this.count) + key.length) % options.length
    if (idx === prev) idx = (idx + 1) % options.length
    this.last.set(key, idx)
    this.count++
    return options[idx]
  }
}

const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

const LONG_RANGE_M = 50
const SHOVE_WINDOW_MS = 5000
const DECOY_WINDOW_MS = 1800
const DECOY_RADIUS = 8

interface ShoveMark { by: number; at: number; weapon: WeaponId | 'bomb' }
interface DecoyPop { owner: number; pos: Vec3; at: number }

export function createKillTracker(now: () => number = () => 0) {
  const picker = new LinePicker()
  const lastShove = new Map<number, ShoveMark>()
  const lastKillerOf = new Map<number, number>()
  const decoyPops: DecoyPop[] = []
  const decoyOwners = new Map<number, number>()
  let lastGlobalShout = ''

  function format(template: string, byName: string, toName: string, distance: number | null): string {
    return template
      .replaceAll('{by}', byName)
      .replaceAll('{to}', toName)
      .replaceAll('{dist}', distance !== null ? String(Math.round(distance)) : 'far')
  }

  function nextShout(kind: SillyKind, byName: string, toName: string, distance: number | null): string {
    const pool = SHOUTS[kind]
    let line = format(picker.pick(`shout:${kind}`, pool), byName, toName, distance)
    if (line === lastGlobalShout && pool.length > 1) {
      line = format(picker.pick(`shout:${kind}`, pool), byName, toName, distance)
    }
    lastGlobalShout = line
    return line
  }

  function reset() {
    lastShove.clear()
    lastKillerOf.clear()
    decoyPops.length = 0
    decoyOwners.clear()
  }

  function feed(ev: GameEvent[], view: Snapshot | null, nameOf: (id: number) => string): KillLine[] {
    const t = now()
    // Keep track of decoy owners seen in the snapshot.
    if (view) {
      for (const g of view.gadgets) {
        if (g.kind === 'decoy') decoyOwners.set(g.id, g.owner)
      }
    }
    while (decoyPops.length && t - decoyPops[0].at > DECOY_WINDOW_MS) decoyPops.shift()

    const out: KillLine[] = []
    for (const e of ev) {
      if (e.t === 'shove' && view) {
        // Remember nearby victims so a fall/lava right after counts as blown off a roof.
        for (const p of view.players) {
          if (!p.alive) continue
          if (dist3(p.pos, e.pos) < 8) {
            const prev = lastShove.get(p.id)
            if (!prev || t - prev.at > 400) lastShove.set(p.id, { by: prev?.by ?? -1, at: t, weapon: 'blower' })
          }
        }
      } else if (e.t === 'hit' && e.by !== e.to) {
        const attacker = view?.players.find((p) => p.id === e.by)
        if (attacker && (attacker.weapon === 'blower' || attacker.weapon === 'rocket' || attacker.weapon === 'duck')) {
          lastShove.set(e.to, { by: e.by, at: t, weapon: attacker.weapon })
        }
      } else if (e.t === 'ability' && e.cls === 'trooper' && view) {
        for (const p of view.players) {
          if (p.id !== e.by && p.alive && dist3(p.pos, e.pos) < 12) {
            lastShove.set(p.id, { by: e.by, at: t, weapon: 'bomb' })
          }
        }
      } else if (e.t === 'gone' && e.kind === 'decoy') {
        const owner = view?.gadgets.find((g) => g.kind === 'decoy' && dist3(g.pos, e.pos) < 3)?.owner ?? -1
        decoyPops.push({ owner, pos: e.pos, at: t })
      } else if (e.t === 'kill') {
        const victim = view?.players.find((p) => p.id === e.to)
        let by = e.by
        const attacker = by !== null ? view?.players.find((p) => p.id === by) : undefined
        const distance = attacker && victim ? dist3(attacker.pos, victim.pos) : null
        const shove = lastShove.get(e.to)
        const shoved = !!shove && t - shove.at <= SHOVE_WINDOW_MS && shove.by !== e.to
        const decoyIdx = victim ? decoyPops.findIndex((d) => dist3(d.pos, victim.pos) <= DECOY_RADIUS && (d.owner === -1 || by === null || d.owner === by)) : -1
        const decoyHit = decoyIdx >= 0 ? decoyPops[decoyIdx] : undefined

        let kind: SillyKind | null = null
        if (decoyHit && (e.weapon === 'bomb' || e.by === null)) {
          kind = 'decoy'
          if (by === null && decoyHit.owner > 0) by = decoyHit.owner
          decoyPops.splice(decoyIdx, 1)
        } else if ((e.weapon === 'fall' || e.weapon === 'lava') && shoved && (by !== null || shove!.by > 0)) {
          kind = 'roof'
          if (by === null && shove!.by > 0) by = shove!.by
        } else if (e.weapon === 'duck') {
          kind = 'duck'
        } else if (e.weapon === 'bomb') {
          kind = 'bomb'
        } else if (e.weapon === 'turret') {
          kind = 'turret'
        } else if (e.weapon === 'lava') {
          kind = 'lava'
        } else if (e.weapon === 'buggy') {
          kind = 'buggy'
        } else if (e.weapon === 'zone') {
          kind = 'zone'
        } else if (e.weapon === 'fall') {
          kind = 'fall'
        } else if (distance !== null && distance >= LONG_RANGE_M && by !== null && by !== e.to) {
          kind = 'long'
        } else if (by !== null && by !== e.to && lastKillerOf.get(by) === e.to) {
          kind = 'revenge'
        }

        if (by !== null && by !== e.to) lastKillerOf.set(e.to, by)
        lastShove.delete(e.to)

        const cause = kind
          ? (kind === 'long' && distance !== null ? `${picker.pick(`tag:${kind}`, FEED_TAGS[kind])} ${Math.round(distance)} m` : picker.pick(`tag:${kind}`, FEED_TAGS[kind]))
          : DEFAULT_CAUSES[e.weapon]
        const byName = by !== null ? nameOf(by) : 'Someone'
        const toName = nameOf(e.to)
        const shout = kind ? nextShout(kind, byName, toName, distance) : null
        out.push({ by, to: e.to, weapon: e.weapon, kind, cause, shout, distance })
      }
    }
    return out
  }

  return { feed, reset }
}
