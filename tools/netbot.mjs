// node tools/netbot.mjs [url] [clients] [seconds] [code] : joins fake players to a room and reports what they get.
// Each takes a random class and keeps pressing jump, grapple and ability. Without a code it creates a room first. Needs Node 22 or later for WebSocket.
const [server = 'http://127.0.0.1:8787', count = '8', seconds = '10', given] = process.argv.slice(2)

let code = given
if (!code) {
  const r = await fetch(new URL('/api/rooms', server), { method: 'POST', body: JSON.stringify({ mode: 'ffa' }) })
  if (!r.ok) { console.error(`could not create a room: ${r.status} ${await r.text()}`); process.exit(1) }
  code = (await r.json()).code
}

const CLASSES = ['trooper', 'scout', 'sniper', 'heavy', 'engineer', 'medic']
// Button bits from src/shared/types.ts: jump, grapple, ability.
const PRESSES = [2, 256, 512]

const errors = []
const bots = Array.from({ length: +count }, (_, n) => {
  const cls = () => CLASSES[Math.floor(Math.random() * CLASSES.length)]
  const url = new URL(`/api/rooms/${code}/ws?name=bot${n}&cls=${cls()}`, server)
  url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:'
  const bot = { ws: new WebSocket(url), pings: [], sizes: [], first: 0, last: 0, seq: 0, tick: 0, done: false }
  const send = (m) => bot.ws.readyState === 1 && bot.ws.send(JSON.stringify(m))
  bot.ws.binaryType = 'arraybuffer'
  bot.ws.onmessage = (e) => {
    if (typeof e.data !== 'string') {
      bot.last = performance.now()
      bot.first ||= bot.last
      bot.sizes.push(e.data.byteLength)
      bot.tick = new DataView(e.data).getUint32(0)
      return
    }
    const m = JSON.parse(e.data)
    if (m.t === 'pong') bot.pings.push(performance.now() - m.at)
    if (m.t === 'no') errors.push(`bot${n}: ${m.reason}`)
  }
  bot.ws.onclose = (e) => { if (!bot.done) errors.push(`bot${n}: closed ${e.code} ${e.reason}`) }
  // Like the real client: two inputs, one, two, one... in 20 messages a second.
  let owed = 0
  bot.timers = [
    setInterval(() => {
      const inputs = []
      for (owed += 1.5; owed >= 1; owed--) inputs.push({ seq: ++bot.seq, moveX: 0, moveZ: 1, yaw: bot.seq / 40 + n, pitch: 0.4, buttons: PRESSES.reduce((b, bit) => (Math.random() < 0.05 ? b | bit : b), 0), viewTick: bot.tick })
      send({ t: 'in', inputs })
    }, 50),
    setInterval(() => send({ t: 'ping', at: performance.now() }), 1000),
    setInterval(() => send({ t: 'class', cls: cls() }), 5000),
  ]
  return bot
})

await new Promise((done) => setTimeout(done, +seconds * 1000))
for (const b of bots) {
  b.done = true
  b.timers.forEach(clearInterval)
  b.ws.close(4000)
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const pings = bots.flatMap((b) => b.pings), sizes = bots.flatMap((b) => b.sizes)
const rates = bots.map((b) => (b.sizes.length > 1 ? (b.sizes.length - 1) / ((b.last - b.first) / 1000) : 0))
bots.forEach((b, n) => { if (!b.sizes.length) errors.push(`bot${n}: no snapshots`) })
console.log(`room ${code}, ${count} clients, ${seconds} s`)
console.log(`ping ms        mean ${mean(pings).toFixed(1)}  max ${Math.max(0, ...pings).toFixed(1)}`)
console.log(`snapshot bytes mean ${mean(sizes).toFixed(0)}  max ${sizes.reduce((a, b) => Math.max(a, b), 0)}`)
console.log(`snapshots/s    mean ${mean(rates).toFixed(2)}  min ${Math.min(...rates).toFixed(2)}`)
console.log(`errors         ${errors.length ? `\n  ${errors.join('\n  ')}` : 'none'}`)
process.exit(errors.length ? 1 : 0)
