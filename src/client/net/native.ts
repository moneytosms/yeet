// The Android plugin (LanPlugin.java) as the same calls the desktop app offers. Its bridge carries only text, one
// message at a time, so binary frames travel as base64 and everything sent in one go shares a message.
import { registerPlugin } from '@capacitor/core'
import type { Native, NativeEvent } from './host.ts'

interface Plugin {
  start(): Promise<Awaited<ReturnType<Native['start']>>>
  stop(): Promise<void>
  announce(o: { call: object }): Promise<void>
  answer(o: { id: number; answer: object }): Promise<void>
  /** [socket, text, base64], one of the last two null; or [socket, code, reason] to close it. */
  frames(o: { list: [number, string | number | null, string | null][] }): Promise<void>
  search(o: { on: boolean }): Promise<void>
  addListener(name: 'lan', cb: (e: { list: NativeEvent[] }) => void): unknown
}

function base64(data: ArrayBuffer) {
  const bytes = new Uint8Array(data)
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(s)
}

export async function androidLan(): Promise<Native> {
  const plugin = registerPlugin<Plugin>('Lan')
  let list: Parameters<Plugin['frames']>[0]['list'] = []
  const push = (frame: (typeof list)[0]) => {
    // The room sends all its snapshots in one burst: wait for the rest of it.
    if (list.push(frame) === 1) setTimeout(() => { void plugin.frames({ list }); list = [] }, 0)
  }
  return {
    start: () => plugin.start(),
    stop: () => void plugin.stop(),
    announce: (call) => void plugin.announce({ call }),
    answer: (id, answer) => void plugin.answer({ id, answer }),
    send: (id, data) => push(typeof data === 'string' ? [id, data, null] : [id, null, base64(data)]),
    close: (id, code, reason) => push([id, code, reason]),
    search: (on) => void plugin.search({ on }),
    listen: (cb) => void plugin.addListener('lan', (e) => e.list.forEach(cb)),
  }
}
