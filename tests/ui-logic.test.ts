import { expect, test } from 'vitest'
import { abilityWaitText, bearing, buggyHint, classMarks, classStatWord, clock, crosshairGap, explain, firstTimeHint, inviteLink, mapPickLabel, markers, parseClass, parseCode, parseMapPick, parseSettings, pickHint, serverAddress, speedStreakIntensity, stepMapPick, stepMode, verdict, DEFAULT_SETTINGS } from '../src/client/ui/logic.ts'
import { READY } from '../src/shared/maps.ts'
import type { Player, Snapshot } from '../src/shared/types.ts'

const player = (o: Partial<Player> = {}): Player => ({
  id: 1, name: 'Ana', bot: false, team: 1, cls: 'trooper', hook: null, zip: null, hookWait: 0, abilityWait: 0, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false,
  hp: 100, alive: true, weapon: 'rifle', guns: ['rifle'], ammo: { rifle: 30 }, reloading: false, reload: 0, vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0, ...o,
})
const snap = (o: Partial<Snapshot> = {}): Snapshot => ({
  tick: 0, mapId: 'island', gadgets: [], foes: [], build: false, length: 'normal', pieces: [], chaos: null, mode: 'tdm', phase: 'playing', timeLeft: 60, teamScores: [0, 0, 0], winner: null,
  players: [player()], vehicles: [], projectiles: [], pickups: [], objective: {}, ...o,
})

test('invite links use the configured server, else the page', () => {
  expect(serverAddress(undefined, 'http://here:5173')).toBe('http://here:5173')
  expect(inviteLink(serverAddress('https://game.example/', 'capacitor://localhost'), 'ABCDE')).toBe('https://game.example/?room=ABCDE')
})

test('takes a typed code or a pasted link, and nothing else', () => {
  expect(parseCode(' ktrmw ')).toBe('KTRMW')
  expect(parseCode('https://game.example/?room=ktrmw')).toBe('KTRMW')
  for (const bad of ['', 'ABCD', 'ABCDL', 'https://game.example/']) expect(parseCode(bad)).toBeNull()
})

test('explains the server reasons', () => {
  expect(explain('No room with that code')).toMatch(/no room/i)
  expect(explain('Room is full')).toMatch(/full/)
  expect(explain('Could not connect')).toMatch(/could not be reached/)
  expect(explain('Failed to fetch')).toMatch(/could not be reached/)
  expect(explain('Connection lost')).toMatch(/lost/)
})

test('stored settings survive rubbish', () => {
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('nonsense')).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('{"sensitivity":99,"volume":-1,"camera":"sideways","leftHanded":true}'))
    .toEqual({ ...DEFAULT_SETTINGS, sensitivity: 3, volume: 0, leftHanded: true })
})

test('small sums', () => {
  expect(clock(224)).toBe('3:44')
  expect(clock(-1)).toBe('0:00')
  expect(stepMode('ffa', -1)).toBe('missions')
  expect(crosshairGap('shotgun', false, 0, 720)).toBeGreaterThan(crosshairGap('rifle', false, 0, 720))
  expect(crosshairGap('rifle', false, 0.03, 720)).toBeGreaterThan(crosshairGap('rifle', false, 0, 720))
})

test('bearings follow the yaw convention: forward is -Z, right is +X', () => {
  const o = { x: 0, y: 0, z: 0 }
  expect(bearing(o, 0, { x: 0, z: -5 })).toBeCloseTo(0)
  expect(bearing(o, 0, { x: 5, z: 0 })).toBeCloseTo(Math.PI / 2)
  // Turned left (counter-clockwise), what was ahead is now to the right.
  expect(bearing(o, Math.PI / 2, { x: 0, z: -5 })).toBeCloseTo(Math.PI / 2)
})

test('offers the buggy only when it can be entered', () => {
  const car = { id: 1, pos: { x: 2, y: 0, z: 0 }, yaw: 0, vel: { x: 0, y: 0, z: 0 }, hp: 1, alive: true, seats: [null, null] as [number | null, number | null] }
  expect(buggyHint(snap({ vehicles: [car] }), player())).toBe('enter')
  expect(buggyHint(snap({ vehicles: [car] }), player({ pos: { x: 20, y: 0, z: 0 } }))).toBeNull()
  expect(buggyHint(snap(), player({ vehicle: 1 }))).toBe('exit')
  const taken = { ...car, seats: [2, null] as [number, null] }
  expect(buggyHint(snap({ vehicles: [taken], players: [player(), player({ id: 2, team: 2, vehicle: 1 })] }), player())).toBeNull()
})

test('marks the objective, off-height teammates and names the winner', () => {
  const flags = [{ pos: { x: 0, y: 12, z: -10 }, carrier: null, home: true }, { pos: { x: 0, y: -5, z: 10 }, carrier: 1, home: false }]
  const list = markers(snap({ objective: { flags }, players: [player(), player({ id: 2, name: 'Marlow', team: 1, pos: { x: 5, y: 9, z: -5 } })] }), player())
  expect(list.map((m) => m.label)).toEqual(['Your flag', 'Enemy flag, carried by you', 'Marlow'])
  expect(list[0].dy).toBe(12)
  expect(list[1].dy).toBe(-5)
  expect(list[2].dy).toBe(9)
  expect(markers(snap({ objective: { zone: { x: 30, z: 0, radius: 10 } } }), player())[0]).toMatchObject({ label: 'Get back inside', distance: 20 })
  expect(verdict(snap({ winner: { team: 1 } }), 1)).toBe('Your team wins')
  expect(verdict(snap({ winner: { team: 2 } }), 1)).toBe('Teal wins')
  expect(verdict(snap({ winner: { player: 1 } }), 1)).toBe('You win')
  expect(verdict(snap(), 1)).toBe('Draw')
})

test('map pick, class marks and first-time hints', () => {
  expect(parseMapPick('volcano')).toBe('volcano')
  expect(parseMapPick('nonsense')).toBe('shuffle')
  expect(stepMapPick(READY.at(-1)!, 1)).toBe('shuffle')
  expect(stepMapPick('shuffle', 1)).toBe('island')
  expect(mapPickLabel('shuffle')).toBe('Shuffle')
  expect(parseClass('engineer')).toBe('engineer')
  expect(parseClass('wizard')).toBe('trooper')
  expect(classMarks('heavy').hp).toBeGreaterThan(classMarks('scout').hp)
  expect(classMarks('scout').speed).toBeGreaterThan(classMarks('heavy').speed)
  expect(firstTimeHint('grapple', 'trooper', false)).toMatch(/E/)
  expect(firstTimeHint('grapple', 'trooper', true)).toMatch(/Hook/)
  expect(firstTimeHint('ability', 'engineer', false)).toMatch(/Turret/)
  expect(firstTimeHint('camera', 'trooper', false)).toMatch(/V/)
  expect(firstTimeHint('camera', 'trooper', true)).toMatch(/Cam/)
})

test('plain class words, single-hint priority and speed streak triggers', () => {
  expect(classStatWord('health', 'heavy')).toBe('Tough')
  expect(classStatWord('health', 'scout')).toBe('Light')
  expect(classStatWord('speed', 'scout')).toBe('Fast')
  expect(classStatWord('speed', 'heavy')).toBe('Slow')
  expect(abilityWaitText('scout')).toBe('7 s wait')
  expect(abilityWaitText('engineer')).toBe('20 s wait')

  // At most one hint, in strict priority order: click > buggy > grapple > ability.
  expect(pickHint({ click: true, buggy: 'enter', teach: 'grapple', cls: 'trooper', touch: false })).toBe('Click to aim')
  expect(pickHint({ click: false, buggy: 'enter', teach: 'grapple', cls: 'trooper', touch: true })).toMatch(/buggy/)
  expect(pickHint({ click: false, buggy: null, teach: 'grapple', cls: 'trooper', touch: true })).toMatch(/Hook/)
  expect(pickHint({ click: false, buggy: null, teach: null, cls: 'trooper', touch: true })).toBeNull()

  // Speed streaks fire for grapple, zipline, and fast falling only while alive.
  expect(speedStreakIntensity(undefined)).toBe(0)
  expect(speedStreakIntensity(player())).toBe(0)
  expect(speedStreakIntensity(player({ hook: { x: 1, y: 5, z: 0 }, vel: { x: 0, y: 12, z: 0 } }))).toBeGreaterThan(0.6)
  expect(speedStreakIntensity(player({ zip: 0, vel: { x: 10, y: 0, z: 0 } }))).toBeGreaterThan(0.6)
  expect(speedStreakIntensity(player({ grounded: false, vel: { x: 0, y: -20, z: 0 } }))).toBeGreaterThan(0.4)
  expect(speedStreakIntensity(player({ alive: false, hook: { x: 1, y: 5, z: 0 } }))).toBe(0)
})
