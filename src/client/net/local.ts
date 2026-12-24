// Solo: the same simulation in the page, with bots. It advances one tick per sendInput.
import { BOT_NAMES, botInput, makeBot, SIM, type Sim } from '../../server/sim.ts'
import { MAX_PLAYERS, TICK_RATE } from '../../shared/constants.ts'
import { getMap, type MapPick } from '../../shared/maps.ts'
import { setClass, setMap, snapshot, type Bot, type World } from '../../shared/sim.ts'
import type { ClassId, GameEvent, Input, ModeId, Snapshot } from '../../shared/types.ts'
import type { Session } from '../session.ts'
import { lerpSnapshot } from './interp.ts'

export class LocalSession implements Session {
  readonly selfId: number
  readonly code = null
  readonly host = true
  private world: World
  private bots = new Map<number, Bot | null>()
  private seq = 0
  private before: Snapshot
  private after: Snapshot
  private at = performance.now()
  private listeners: ((events: GameEvent[]) => void)[] = []
  private closed = false
  private sim: Sim

  constructor(o: { name: string; mode: ModeId; seed?: number; sim?: Sim }) {
    const sim = this.sim = o.sim ?? SIM
    const seed = o.seed ?? Math.floor(Math.random() * 2 ** 32)
    this.world = sim.createWorld({ mode: o.mode, seed, map: sim.map })
    this.selfId = sim.addPlayer(this.world, { name: o.name, bot: false })
    for (let n = 0; n < MAX_PLAYERS - 1; n++) {
      const id = sim.addPlayer(this.world, { name: BOT_NAMES[n], bot: true })
      this.bots.set(id, makeBot(sim, seed + n + 1))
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
    const events = this.sim.step(this.world, inputs)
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
  setMap(pick: MapPick) { setMap(this.world, getMap(pick === 'shuffle' ? this.world.mapId : pick)) }
  setClass(cls: ClassId) { setClass(this.world, this.selfId, cls) }
  ping() { return 0 }
  close() { this.closed = true }
}
