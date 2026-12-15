import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { compile, component } from '../packages/topology'
import { digitDetent } from '../packages/topology/digit'
import { example } from '../packages/topology/examples'
import { footprint } from '../packages/topology/placement'
import { begin, commit, travel } from '../packages/topology/history'
import { displayReading } from '../packages/electrical/display'
import { blank, resistance, solve } from '../packages/electrical'
import { Lab } from '../packages/runtime'
import { pack, unpack } from '../packages/schema/project'

const image = readFileSync('fixtures/firmware/HexDial.hex', 'utf8')
const source = readFileSync('fixtures/firmware/HexDial/HexDial.ino', 'utf8')
const text = (lab: Lab) => String.fromCharCode(...lab.serial.map((e) => e.byte))
const led = 3 / 1035
function setup(anode = false) {
  const c = example('hexDial')
  if (anode) {
    c.parts[0].kind = 'digitCA'
    c.wires.find((w) => w.id === 'W9')!.pins[0] = 'i2'
  }
  return c
}

test.each([false, true])(
  'the common sets driver polarity; every dial bin and the point are independent (anode %s)',
  (anode) => {
    const c = setup(anode),
      p = c.parts[0],
      lab = new Lab(c, image)
    const mode = anode ? 'CA' : 'CC'
    expect(displayReading(p, blank).name).toBe('Dark')
    expect(resistance(c, lab.topology, 'g16', 'd16')).toBe(0)
    expect(resistance(c, lab.topology, 'd14', 'd16')).toBe(Infinity)
    lab.advance(64000)
    expect(lab.frame().adc[0]).toMatchObject({ pin: 'A4', code: 512, voltage: 2.5 })
    expect(text(lab)).toBe(`${mode} 8 mask 7F\r\n`)
    expect(lab.drive.D5).toBe(anode ? 0 : 1)
    expect(lab.drive.A3).toBe(anode ? 1 : 0)
    expect(lab.reading.amps['I:D5']).toBeCloseTo(anode ? led : -led, 12)
    expect(lab.reading.amps.DIS1G).toBeCloseTo(led, 12)
    expect(lab.reading.amps.DIS1DP).toBe(0)
    for (let n = 0; n < 16; n++) {
      lab.set('RV1', digitDetent(n))
      lab.contact('S1', 1, !!(n % 2))
      lab.advance(lab.cpu.cycles + 398000)
      const name = n.toString(16).toUpperCase() + (n % 2 ? '.' : '')
      expect(lab.frame().adc.at(-1)!.code >> 6).toBe(n)
      expect(text(lab).trim().split('\r\n').at(-1)).toContain(`${mode} ${name} mask `)
      const result = displayReading(p, lab.reading)
      expect(result.name).toBe(name)
      expect(result.sum).toBeCloseTo(led * result.active.length, 12)
      expect(lab.reading.amps.DIS1DP).toBeCloseTo(n % 2 ? led : 0, 12)
    }
  },
)

test('the disconnected centre bar gives a real zero without changing the sketch or previously measured samples', () => {
  const c = setup(),
    p = c.parts[0],
    lab = new Lab(c, image)
  lab.advance(64000)
  const before = lab.trace.at(-1)!
  const open = { ...c, wires: c.wires.filter((w) => w.id !== 'W7') }
  lab.edit(open)
  expect(lab.reading.faults.join()).toContain('Floating segment: g (d14)')
  expect(displayReading(p, lab.reading).name).toBe('0')
  expect(lab.trace.at(-1)!.values).toMatchObject({ DIS1G: 0, R7: 0, d14: null })
  expect(lab.reading.volts.D5).toBeCloseTo(5)
  expect(before.values.DIS1G).toBeCloseTo(led, 12)
  expect(lab.frame().brightness.DIS1G).toBe(0)
  lab.advance(510000)
  expect(text(lab)).toBe('CC 8 mask 7F\r\n')
  lab.edit(c)
  expect(displayReading(p, lab.reading).name).toBe('8')
  expect(lab.frame().brightness.DIS1G).toBeGreaterThan(0.9)
})

test('wrong polarity, an open return, a changed limiter and an excessive current remain observable', () => {
  for (const anode of [false, true]) {
    const c = setup(anode)
    const p = c.parts[0],
      lab = new Lab(c, image)
    lab.advance(64000)
    const wrong = structuredClone(c)
    wrong.parts[0].kind = anode ? 'digit' : 'digitCA'
    lab.edit(wrong)
    expect(displayReading(p, lab.reading).name).toBe('Dark')
    expect(lab.reading.faults.join()).toMatch(/polarity is reversed/)
    lab.edit({ ...c, wires: c.wires.filter((w) => w.id !== 'W9') })
    expect(lab.reading.logic.A5).toBe('Z')
    expect(lab.reading.faults.join()).toContain('Open common')
    expect(displayReading(p, lab.reading).sum).toBe(0)
    for (const value of [2200, 100]) {
      const changed = { ...c, parts: c.parts.map((p) => (p.id === 'R7' ? { ...p, value } : p)) }
      const r = solve(changed, compile(changed), lab.drive)
      expect(r.amps.DIS1G).toBeCloseTo(3 / (value + 35), 12)
      expect(r.amps.DIS1A).toBeCloseTo(led, 12)
      expect(r.faults.some((x) => x.startsWith('DIS1G ·'))).toBe(value === 100)
    }
  }
})

test('a second display, half turn, deletion, undo and archive replay preserve physical leads and individual currents', async () => {
  const c = setup(true),
    p = c.parts[0],
    t = compile(c)
  const other = component(c, 'digit')
  const seat = footprint(t, other, 0).at(t.holes.g20)!
  expect(seat.blocked).toBeUndefined()
  other.pins = seat.pins
  const rotated = footprint(t, p, 2).at(t.holes.d18)!
  expect(rotated.pins).toEqual(['d18', 'd17', 'd16', 'd15', 'd14', 'g14', 'g15', 'g16', 'g17', 'g18'])
  const both = { ...c, parts: [{ ...p, pins: rotated.pins }, ...c.parts.slice(1), other] }
  const state = travel(commit(commit(begin(c), both), c), true)
  const nets = compile(state.current)
  expect(nets.net('d22')).toBe(nets.net('g22'))
  expect(nets.net('d22')).not.toBe(nets.net('d16'))
  const lab = new Lab(state.current, image)
  lab.advance(64000)
  lab.set('RV1', digitDetent(10))
  lab.contact('S1', 1)
  lab.advance(480000)
  expect(lab.reading.amps.DIS2G).toBe(0)
  const file = await pack({
    schema: 2,
    circuit: state.current,
    source,
    image,
    key: 'hexDial',
    lesson: 25,
    end: lab.cpu.cycles,
    events: lab.log,
  })
  const reopened = await unpack(file)
  expect(reopened.circuit).toEqual(both)
  const replay = new Lab(reopened.circuit, reopened.image)
  replay.events = reopened.events.slice()
  replay.advance(reopened.end)
  expect(replay.trace).toEqual(lab.trace)
  expect(replay.serial).toEqual(lab.serial)
})
