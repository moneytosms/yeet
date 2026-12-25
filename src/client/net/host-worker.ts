// The hosted room, off the drawing thread: the host's own frames stay smooth and a slow frame does not hold up the others.
import { LanRoom, type LanAsk } from '../../server/lan.ts'
import type { Answer } from '../../server/routes.ts'
import { SIM } from '../../server/sim.ts'
import type { MapPick } from '../../shared/maps.ts'
import type { ModeId, Rules } from '../../shared/types.ts'

export type ToRoom =
  | { t: 'create'; mode: ModeId; map: MapPick; rules: Rules }
  | { t: 'ask'; id: number; ask: LanAsk }
  | { t: 'open'; id: number; ask: LanAsk }
  | { t: 'data'; id: number; data: string }
  | { t: 'gone'; id: number; code: number }
export type FromRoom =
  | { t: 'created'; code: string }
  | { t: 'answer'; id: number; answer: Answer }
  | { t: 'send'; id: number; data: string | ArrayBuffer }
  | { t: 'close'; id: number; code: number; reason: string }
  | { t: 'people'; n: number }

const post = (m: FromRoom) => (globalThis as unknown as { postMessage(m: FromRoom): void }).postMessage(m)
const room = new LanRoom(SIM, {
  send: (id, data) => post({ t: 'send', id, data }),
  close: (id, code, reason) => post({ t: 'close', id, code, reason }),
  people: (n) => post({ t: 'people', n }),
})

addEventListener('message', (e: MessageEvent) => {
  const m = e.data as ToRoom
  if (m.t === 'create') post({ t: 'created', code: room.create(m.mode, m.map, m.rules) })
  else if (m.t === 'ask') void room.ask(m.ask).then((answer) => post({ t: 'answer', id: m.id, answer }))
  else if (m.t === 'open') void room.open(m.id, m.ask)
  else if (m.t === 'data') room.message(m.id, m.data)
  else room.gone(m.id, m.code)
})
