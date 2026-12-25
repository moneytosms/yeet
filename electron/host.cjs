// The network side of "Host on this Wi-Fi", in plain Node: game files over HTTP, sockets, and calls for discovery.
// It knows nothing about the game: requests and frames go to `emit`, and the page's room answers.
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const dgram = require('node:dgram')
const { WebSocketServer } = require('ws')

const PORTS = Array.from({ length: 10 }, (_, n) => 7777 + n)
const BEACON_PORT = 47777
/** Tells the others that the host ended it; src/client/net/net.ts knows it. */
const CLOSE_HOST = 4001
const SOCKETS_MAX = 32
const BODY_MAX = 4096
/** A client this far behind is gone or hopeless: cut it, it can come back. */
const BEHIND_MAX = 512 * 1024
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
}

/** The file a URL path stands for, or null when it is not one of the game's. */
function gameFile(root, pathname) {
  let name
  try { name = decodeURIComponent(pathname) } catch { return null }
  if (name === '/') name = '/index.html'
  const type = TYPES[path.extname(name).toLowerCase()]
  const file = path.normalize(path.join(root, name))
  // Backslashes and drive letters are paths on Windows only, but never in the game.
  return type && !/[\\:\0]/.test(name) && file.startsWith(root + path.sep) ? { file, type } : null
}

function networks() {
  return Object.entries(os.networkInterfaces()).flatMap(([name, all]) => (all ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, address: a.address, netmask: a.netmask })))
}
const number = (ip) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0)
/** Where a call reaches everyone on that network; a single-address one has nobody else. */
function broadcast({ address, netmask }) {
  if (netmask === '255.255.255.255') return null
  const all = (number(address) | ~number(netmask)) >>> 0
  return [24, 16, 8, 0].map((s) => (all >>> s) & 255).join('.')
}

function createHost(root, emit) {
  root = path.resolve(root)
  let server = null, sockets = new Map(), waiting = new Map(), next = 1, port = 0
  let call = null, caller = null, ear = null

  const askOf = (req, body) => ({ method: req.method, url: req.url, host: req.headers.host ?? '', origin: req.headers.origin ?? null, body })

  function handle(req, res) {
    let url
    try { url = new URL(req.url, 'http://lan') } catch { return res.writeHead(400).end() }
    if (url.pathname.startsWith('/api/')) return forward(req, res)
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
    // Typing the bare address is enough: there is one room here.
    if (url.pathname === '/' && call && !url.searchParams.has('room')) {
      url.searchParams.set('room', call.code)
      return res.writeHead(302, { Location: `/${url.search}`, 'Cache-Control': 'no-store' }).end()
    }
    const found = gameFile(root, url.pathname)
    if (!found) return res.writeHead(404).end('not found')
    fs.readFile(found.file, (error, data) => {
      if (error) return res.writeHead(404).end('not found')
      // Names in assets/ change with their content.
      const cache = url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : found.type.startsWith('text/html') ? 'no-store' : 'public, max-age=600'
      res.writeHead(200, { 'Content-Type': found.type, 'Content-Length': data.length, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' })
      res.end(req.method === 'HEAD' ? undefined : data)
    })
  }

  function forward(req, res) {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > BODY_MAX) { res.writeHead(413, { Connection: 'close' }).end(); req.destroy() } else chunks.push(chunk)
    })
    req.on('end', () => {
      if (size > BODY_MAX) return
      const id = next++
      const timer = setTimeout(() => { waiting.delete(id); res.writeHead(504).end() }, 5000)
      waiting.set(id, (a) => { clearTimeout(timer); res.writeHead(a.status, a.headers).end(a.body || undefined) })
      emit({ t: 'ask', id, ask: askOf(req, Buffer.concat(chunks).toString()) })
    })
  }

  function connect(ws, req) {
    if (sockets.size >= SOCKETS_MAX) return ws.close(1013, 'busy')
    const id = next++
    sockets.set(id, ws)
    ws.on('message', (data, binary) => emit({ t: 'data', id, data: binary ? '' : data.toString() }))
    ws.on('error', () => ws.terminate())
    ws.on('close', (code) => { if (sockets.delete(id)) emit({ t: 'gone', id, code }) })
    emit({ t: 'open', id, ask: askOf(req, '') })
  }

  /** The first free port of the list. */
  const listen = (on, ports) => new Promise((resolve, reject) => {
    const failed = (e) => { ports.length > 1 && (e.code === 'EADDRINUSE' || e.code === 'EACCES') ? resolve(listen(on, ports.slice(1))) : reject(e) }
    on.once('error', failed)
    on.listen(ports[0], '0.0.0.0', () => { on.off('error', failed); resolve(on.address().port) })
  })

  return {
    async start(ports = PORTS) {
      this.stop()
      const s = server = http.createServer(handle)
      const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false })
      s.on('upgrade', (req, socket, head) => {
        if (!/^\/api\/rooms\/[^/]+\/ws(\?|$)/.test(req.url)) return socket.destroy()
        socket.setNoDelay(true)
        wss.handleUpgrade(req, socket, head, (ws) => connect(ws, req))
      })
      s.on('clientError', (_, socket) => socket.destroy())
      port = await listen(s, ports)
      s.on('error', () => {})
      return { port, nets: networks().map(({ name, address }) => ({ name, address })) }
    },
    stop() {
      clearInterval(caller)
      call = null
      const left = [...sockets.values()]
      sockets = new Map()
      for (const ws of left) ws.close(CLOSE_HOST, 'host left')
      setTimeout(() => left.forEach((ws) => ws.terminate()), 1000).unref()
      for (const done of waiting.values()) done({ status: 503, headers: {}, body: '' })
      waiting = new Map()
      server?.close()
      server?.closeIdleConnections()
      server = null
    },
    answer(id, answer) { waiting.get(id)?.(answer); waiting.delete(id) },
    send(id, data) {
      const ws = sockets.get(id)
      if (ws?.readyState !== 1) return
      ws.bufferedAmount > BEHIND_MAX ? ws.terminate() : ws.send(data)
    },
    close(id, code, reason) { sockets.get(id)?.close(code, reason) },
    /** Calls the room out on every network, once a second, and sends newcomers at '/' to it. */
    announce(info) {
      call = info
      clearInterval(caller)
      const shout = () => {
        const text = JSON.stringify({ ...info, port })
        const out = dgram.createSocket('udp4')
        out.on('error', () => { try { out.close() } catch { /* closed */ } })
        out.bind(0, () => {
          out.setBroadcast(true)
          const to = networks().map(broadcast).filter(Boolean)
          let left = to.length
          if (!left) out.close()
          // One network refusing must not keep the others from hearing it.
          for (const address of to) out.send(text, BEACON_PORT, address, () => { if (--left === 0) out.close() })
        })
      }
      shout()
      caller = setInterval(shout, 1000)
    },
    /** Listens for others calling. */
    search(on) {
      ear?.close()
      ear = null
      if (!on) return
      const mine = ear = dgram.createSocket({ type: 'udp4', reuseAddr: true })
      mine.on('error', () => { try { mine.close() } catch { /* closed */ } if (ear === mine) ear = null })
      mine.on('message', (data, from) => { if (data.length <= 512) emit({ t: 'beacon', address: from.address, text: data.toString() }) })
      mine.bind(BEACON_PORT)
    },
  }
}

module.exports = { createHost, gameFile, broadcast }
