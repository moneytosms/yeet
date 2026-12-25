import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request } from 'node:http'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import WebSocket from 'ws'
import { parseAddress, reachable } from '../src/client/net/addresses.ts'
import { readCall, type NativeEvent } from '../src/client/net/host.ts'
import { LanRoom, lanOriginAllowed } from '../src/server/lan.ts'
import { route, type Ask } from '../src/server/routes.ts'
import { DEFAULT_RULES, SIM } from '../src/server/sim.ts'
import { decodeSnap } from '../src/shared/codec.ts'
import { CODE_RE, MESSAGE_MAX, PROTOCOL } from '../src/shared/protocol.ts'

const { createHost, gameFile, broadcast } = createRequire(import.meta.url)('../electron/host.cjs')

test('the shared routes check everything before a room is made', async () => {
  const create = vi.fn(async () => 'ABCDE' as string | null)
  const ask = (o: Partial<Ask>, body?: unknown) => route({ method: 'POST', path: '/api/rooms', size: 0, upgrade: false, body: async () => body, ...o }, 'app://game', create)
  expect(await ask({}, { mode: 'ffa', players: 3 })).toEqual({
    status: 200, body: '{"code":"ABCDE"}',
    headers: { 'Access-Control-Allow-Origin': 'app://game', Vary: 'Origin', 'Content-Type': 'application/json' },
  })
  expect(create).toHaveBeenCalledWith('ffa', 'shuffle', { ...DEFAULT_RULES, players: 3 })
  for (const [o, body, status] of [
    [{}, { mode: 'nope' }, 400], [{}, { mode: 'ffa', map: 'mars' }, 400], [{}, null, 400], [{ size: MESSAGE_MAX + 1 }, { mode: 'ffa' }, 413],
    [{ method: 'GET' }, undefined, 405], [{ method: 'OPTIONS' }, undefined, 204], [{ path: '/api/other' }, undefined, 404],
    [{ path: '/api/rooms/AB/ws', upgrade: true }, undefined, 400], [{ path: '/api/rooms/ABCDE/ws' }, undefined, 426],
  ] as [Partial<Ask>, unknown, number][]) expect(await ask(o, body)).toMatchObject({ status })
  expect(create).toHaveBeenCalledTimes(1)
  expect(await ask({ path: '/api/rooms/abcde/ws', upgrade: true })).toEqual({ join: 'ABCDE' })
  create.mockResolvedValueOnce(null)
  expect(await ask({}, { mode: 'ffa' })).toMatchObject({ status: 503 })
})

test('a hosting device lets in its own page and our apps only', () => {
  const host = '192.168.43.1:7777'
  for (const ok of [null, 'app://game', 'http://localhost', `http://${host}`]) expect(lanOriginAllowed(ok, host), String(ok)).toBe(true)
  // 'null' is what a sandboxed frame on any page sends.
  for (const bad of ['null', 'https://evil.example', 'http://192.168.43.1', 'http://192.168.43.1:80', 'http://localhost:3000', 'file://', 'https://192.168.43.1:7777'])
    expect(lanOriginAllowed(bad, host), bad).toBe(false)
  // Somebody's domain pointed at this device: page and host agree, but it is not an address.
  expect(lanOriginAllowed('http://evil.example:7777', 'evil.example:7777')).toBe(false)
})

test('addresses: the hotspot first, no VPN, container or mobile network', () => {
  expect(reachable([
    { name: 'docker0', address: '172.17.0.1' }, { name: 'tailscale0', address: '100.94.1.2' }, { name: 'enp55s0', address: '23.23.0.146' },
    { name: 'wlo1', address: '10.42.0.1' }, { name: 'rmnet_data1', address: '10.9.8.7' }, { name: 'v4-rmnet1', address: '192.0.0.4' },
  ])).toEqual(['10.42.0.1', '23.23.0.146'])
  expect(reachable([{ name: 'wlan0', address: '192.168.1.20' }, { name: 'ap0', address: '192.168.187.33' }])).toEqual(['192.168.187.33', '192.168.1.20'])
  expect(reachable([{ name: 'vEthernet (WSL)', address: '172.20.0.1' }, { name: 'Ethernet', address: '192.168.0.4' }, { name: 'Wi-Fi', address: '192.168.0.5' }])).toEqual(['192.168.0.5', '192.168.0.4'])
  expect(reachable([{ name: 'en0', address: '169.254.3.4' }])).toEqual([])

  expect(parseAddress(' 192.168.43.1 ')).toBe('http://192.168.43.1:7777')
  expect(parseAddress('http://192.168.43.1:7778/?room=ABCDE')).toBe('http://192.168.43.1:7778')
  for (const bad of ['', 'ABCDE', '192.168.43', '192.168.43.999', '1.2.3.4:99999', 'evil.example:7777', 'https://1.2.3.4']) expect(parseAddress(bad), bad).toBeNull()
  expect(broadcast({ address: '10.42.0.1', netmask: '255.255.255.0' })).toBe('10.42.0.255')
  expect(broadcast({ address: '23.23.0.146', netmask: '255.255.224.0' })).toBe('23.23.31.255')
  expect(broadcast({ address: '100.64.1.3', netmask: '255.255.255.255' })).toBeNull()
})

test('calls from the network are read with suspicion', () => {
  const call = { yeet: PROTOCOL, name: 'Asha', code: 'ABCDE', players: 3, port: 7777 }
  expect(readCall('10.0.0.2', JSON.stringify(call))).toEqual({ name: 'Asha', code: 'ABCDE', players: 3, server: 'http://10.0.0.2:7777', old: false })
  expect(readCall('10.0.0.2', JSON.stringify({ ...call, yeet: 1, name: '<b>' + 'x'.repeat(40), players: 900 }))).toMatchObject({ name: 'b' + 'x'.repeat(15), players: 8, old: true })
  for (const bad of ['', 'null', '[]', '{}', JSON.stringify({ ...call, code: 'AB' }), JSON.stringify({ ...call, port: 0 }), JSON.stringify({ ...call, port: '80/x' }), JSON.stringify({ ...call, name: 5 })])
    expect(readCall('10.0.0.2', bad), bad).toBeNull()
})

test('only the game\'s files are served', () => {
  const root = '/srv/game'
  expect(gameFile(root, '/')).toEqual({ file: '/srv/game/index.html', type: 'text/html; charset=utf-8' })
  expect(gameFile(root, '/models/a%20b.glb')?.file).toBe('/srv/game/models/a b.glb')
  for (const bad of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/a/../../secret.txt', '/..%5csecret.txt', '/C:/x.txt', '/a%00.txt', '/%zz.txt', '/.env', '/assets/', '/package'])
    expect(gameFile(root, bad), bad).toBeNull()
})

let root: string, server: any, port: number, room: LanRoom
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'yeet-'))
  mkdirSync(join(root, 'dist'))
  writeFileSync(join(root, 'dist', 'index.html'), '<title>Yeet</title>')
  writeFileSync(join(root, 'secret.txt'), 'secret')
  // The page's part, as in src/client/net/host.ts, without the worker between.
  server = createHost(join(root, 'dist'), (e: NativeEvent) => {
    if (e.t === 'ask') void room.ask(e.ask).then((a) => server.answer(e.id, a))
    else if (e.t === 'open') void room.open(e.id, e.ask)
    else if (e.t === 'data') room.message(e.id, e.data)
    else if (e.t === 'gone') room.gone(e.id, e.code)
  })
  room = new LanRoom(SIM, { send: (id, data) => server.send(id, data), close: (id, code, reason) => server.close(id, code, reason), people() {} })
  port = (await server.start([0])).port
})
afterAll(() => { server.stop(); rmSync(root, { recursive: true }) })

/** Node's own client, because fetch tidies paths and refuses to set Host and Origin. */
const get = (path: string, headers: Record<string, string> = {}, method = 'GET', body = '') => new Promise<{ status: number; headers: any; body: string }>((done, fail) => {
  const r = request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
    let text = ''
    res.on('data', (d) => (text += d)).on('end', () => done({ status: res.statusCode!, headers: res.headers, body: text }))
  })
  r.on('error', fail).end(body)
})

test('a browser gets the page, joins the one room and hears when the host stops', async () => {
  const here = `127.0.0.1:${port}`
  expect((await get('/')).body).toContain('Yeet')
  for (const path of ['/../secret.txt', '/..%2fsecret.txt', '/%2e%2e%2fsecret.txt']) expect(await get(path), path).toMatchObject({ status: 404, body: 'not found' })
  expect((await get('/', {}, 'POST')).status).toBe(405)

  const made = await get('/api/rooms', { Origin: `http://${here}` }, 'POST', '{"mode":"tdm"}')
  const { code } = JSON.parse(made.body)
  expect(code).toMatch(CODE_RE)
  // Everyone who asks gets that room; a foreign page gets nothing.
  expect(JSON.parse((await get('/api/rooms', {}, 'POST', '{"mode":"ffa"}')).body).code).toBe(code)
  expect((await get('/api/rooms', { Origin: 'https://evil.example' }, 'POST', '{"mode":"ffa"}')).status).toBe(403)
  expect((await get('/api/rooms', { Origin: `http://evil.example:${port}`, Host: `evil.example:${port}` }, 'POST', '{"mode":"ffa"}')).status).toBe(403)
  expect((await get('/api/rooms', {}, 'POST', 'x'.repeat(5000))).status).toBe(413)

  server.announce({ code, name: 'Asha', players: 1 })
  expect(await get('/?touch=1')).toMatchObject({ status: 302, headers: { location: `/?touch=1&room=${code}` } })
  expect((await get(`/?room=${code}`)).status).toBe(200)

  const closed = (origin: string, to = code) => new Promise<[number, unknown[]]>((done) => {
    const heard: unknown[] = [], ws = new WebSocket(`ws://${here}/api/rooms/${to}/ws?name=Eve`, { origin })
    ws.on('message', (d) => heard.push(JSON.parse(d.toString()))).on('close', (c) => done([c, heard]))
  })
  expect(await closed('https://evil.example')).toEqual([1008, []])
  expect(await closed('null')).toEqual([1008, []])
  expect(await closed(`http://${here}`, 'ZZZZZ')).toEqual([1000, [{ t: 'no', reason: 'No room with that code' }]])

  const ws = new WebSocket(`ws://${here}/api/rooms/${code}/ws?name=Bo&cls=scout`, { origin: `http://${here}` })
  ws.binaryType = 'arraybuffer'
  const snap = await new Promise<ArrayBuffer>((done) => ws.on('message', (d, binary) => { if (binary) done(d as ArrayBuffer) }))
  expect(decodeSnap(snap).s).toMatchObject({ mode: 'tdm' })
  expect(decodeSnap(snap).s.players.find((p) => !p.bot)).toMatchObject({ name: 'Bo', cls: 'scout' })

  const end = new Promise((done) => ws.on('close', (c) => done(c)))
  server.stop()
  expect(await end).toBe(4001)
})
