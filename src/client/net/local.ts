// Solo: the same simulation in the page, with bots. It advances one tick per sendInput.
import { advance, applyRules, BOT_NAMES, botInput, chooseClass, DEFAULT_RULES, firstMap, makeBot, pickMap, randomClass, SIM, type Sim } from '../../server/sim.ts'
import { MAX_PLAYERS, TICK_RATE } from '../../shared/constants.ts'
import { botLevels } from '../../shared/bots.ts'
import type { MapPick } from '../../shared/maps.ts'
import { snapshot, type Bot, type World } from '../../shared/sim.ts'
import type { ClassId, GameEvent, Input, ModeId, Rules, Snapshot } from '../../shared/types.ts'
import type { Session } from '../session.ts'
import { lerpSnapshot } from './interp.ts'

export class LocalSession implements Session {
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

  constructor(o: { name: string; mode: ModeId; seed?: number; sim?: Sim; map?: MapPick; cls?: ClassId; rules?: Rules }) {
    const sim = this.sim = o.sim ?? SIM
    const seed = o.seed ?? Math.floor(Math.random() * 2 ** 32)
    this.seed = seed
    this.mapPick = o.map ?? 'shuffle'
    this.world = sim.createWorld({ mode: o.mode, seed, map: sim.getMap(firstMap(this.mapPick, seed)), ...(o.rules ?? DEFAULT_RULES) })
    this.selfId = sim.addPlayer(this.world, { name: o.name, bot: false })
    if (o.cls) chooseClass(this.world, this.selfId, o.cls, true)
    const dice = { rng: seed | 0 }
    const skills = botLevels(this.world.skill)
    for (let n = 0; n < MAX_PLAYERS - 1; n++) {
      const id = sim.addPlayer(this.world, { name: BOT_NAMES[n], bot: true })
      chooseClass(this.world, id, randomClass(dice), true)
      this.bots.set(id, makeBot(sim, seed + n + 1, skills[n]))
    }
    this.before = this.after = this.copy()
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

  view(): Snapshot {
    const out = lerpSnapshot(this.before, this.after, Math.min(1, (performance.now() - this.at) * TICK_RATE / 1000))
    // Aim follows the latest input, without a tick of lag.
    const me = out.players.find((p) => p.id === this.selfId), now = this.after.players.find((p) => p.id === this.selfId)
    if (me && now) { me.yaw = now.yaw; me.pitch = now.pitch }
    return out
  }

  onEvents(cb: (events: GameEvent[]) => void) { this.listeners.push(cb) }
  onClose() {}
  setMode(mode: ModeId) { this.sim.setMode(this.world, mode) }
  setMap(pick: MapPick) {
    this.mapPick = pick
    pickMap(this.sim, this.world, pick)
  }
  get rules(): Rules { return { build: this.world.build, skill: this.world.skill } }
  setRules(rules: Partial<Rules>) { applyRules(this.sim, this.world, rules, this.bots, this.seed) }
  setClass(cls: ClassId) { chooseClass(this.world, this.selfId, cls) }
  ping() { return 0 }
  close() { this.closed = true }
}
