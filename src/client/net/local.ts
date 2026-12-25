// Solo: the same simulation in the page, with bots. It advances one tick per sendInput.
import { advance, applyRules, BOT_NAMES, botInput, chooseClass, crewOf, DEFAULT_RULES, firstMap, makeBot, pickMap, randomClass, SIM, type Sim } from '../../server/sim.ts'
import { TICK_RATE } from '../../shared/constants.ts'
import { botLevels } from '../../shared/bots.ts'
import type { MapPick } from '../../shared/maps.ts'
import { snapshot, type Bot, type World } from '../../shared/sim.ts'
import type { ClassId, GameEvent, Input, ModeId, Rules, Snapshot } from '../../shared/types.ts'
import type { Session } from '../session.ts'
import { footing, lerp, lerpSnapshot } from './interp.ts'

export class LocalSession implements Session {
  beat?: Session['beat']
  readonly selfId: number
  readonly code = null
  readonly host = true
  mapPick: MapPick
  private world: World
  private bots = new Map<number, Bot | null>()
  private seq = 0
  private before: Snapshot
  private after: Snapshot
  private at = performance.now()
  private listeners: ((events: GameEvent[]) => void)[] = []
  private closed = false
  private sim: Sim

  private seed: number
  private players: number
  private dice: { rng: number }

  constructor(o: { name: string; mode: ModeId; seed?: number; sim?: Sim; map?: MapPick; cls?: ClassId; rules?: Rules }) {
    const sim = this.sim = o.sim ?? SIM
    const seed = o.seed ?? Math.floor(Math.random() * 2 ** 32)
    this.seed = seed
    this.players = o.rules?.players ?? DEFAULT_RULES.players
    this.mapPick = o.map ?? 'shuffle'
    this.world = sim.createWorld({ mode: o.mode, seed, map: sim.getMap(firstMap(this.mapPick, seed)), ...(o.rules ?? DEFAULT_RULES) })
    this.selfId = sim.addPlayer(this.world, { name: o.name, bot: false })
    if (o.cls) chooseClass(this.world, this.selfId, o.cls, true)
    this.dice = { rng: seed | 0 }
    this.fill(o.mode)
    this.before = this.after = this.copy()
  }

  /** Bots up to what the mode wants, and none beyond that. */
  private fill(mode: ModeId) {
    const { sim, world, bots } = this, skills = botLevels(world.skill), crew = crewOf(mode, this.players) - 1
    for (const id of [...bots.keys()].slice(crew)) { bots.delete(id); sim.removePlayer(world, id) }
    for (let n = bots.size; n < crew; n++) {
      const id = sim.addPlayer(world, { name: BOT_NAMES[n], bot: true })
      chooseClass(world, id, randomClass(this.dice), true)
      bots.set(id, makeBot(sim, this.seed + n + 1, skills[n]))
    }
  }

  /** The simulation changes its world in place, so keep our own copy of what is drawn. */
  private copy(): Snapshot {
    return structuredClone(snapshot(this.world))
  }

  sendInput(input: Omit<Input, 'seq' | 'viewTick'>) {
    if (this.closed) return
    const inputs = new Map<number, Input>([[this.selfId, { ...input, seq: ++this.seq, viewTick: this.world.tick }]])
    for (const [id, bot] of this.bots) {
      const thought = botInput(bot, this.world, id)
      if (thought) inputs.set(id, thought)
    }
    const events = advance(this.sim, this.world, inputs, this.mapPick)
    this.before = this.after
    this.after = this.copy()
    this.at = performance.now()
    if (events.length) for (const cb of this.listeners) cb(events)
  }

  private pilotBot: Bot | null = null
  /** What a good bot would do in your place: plays the game by itself for tools/film.mjs. */
  pilot(): Input | null {
    this.pilotBot ??= makeBot(this.sim, this.seed + 99, 'hard')
    return botInput(this.pilotBot, this.world, this.selfId)
  }

  view(): Snapshot {
    const part = this.beat?.part ?? Math.min(1, (performance.now() - this.at) * TICK_RATE / 1000), out = lerpSnapshot(this.before, this.after, part)
    for (const p of out.players) {
      const a = this.before.players.find((q) => q.id === p.id), b = this.after.players.find((q) => q.id === p.id)
      if (a && b) p.pos = { ...p.pos, y: p.pos.y - lerp(footing(a), footing(b), part) }
    }
    // Aim follows the latest input, without a tick of lag.
    const me = out.players.find((p) => p.id === this.selfId), now = this.after.players.find((p) => p.id === this.selfId)
    if (me && now) { me.yaw = now.yaw; me.pitch = now.pitch }
    return out
  }

  onEvents(cb: (events: GameEvent[]) => void) { this.listeners.push(cb) }
  onClose() {}
  setMode(mode: ModeId) { this.fill(mode); this.sim.setMode(this.world, mode) }
  setMap(pick: MapPick) {
    this.mapPick = pick
    pickMap(this.sim, this.world, pick)
  }
  get rules(): Rules { return { build: this.world.build, skill: this.world.skill, players: this.players, length: this.world.length } }
  setRules(rules: Partial<Rules>) {
    applyRules(this.sim, this.world, rules, this.bots, this.seed)
    if (rules.players !== undefined) { this.players = rules.players; this.fill(this.world.mode) }
  }
  setClass(cls: ClassId) { chooseClass(this.world, this.selfId, cls) }
  ping() { return 0 }
  close() { this.closed = true }
}
