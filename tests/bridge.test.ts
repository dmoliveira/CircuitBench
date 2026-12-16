import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { resistance } from '../packages/electrical'
import { bridgeModel, bridgePath, bridgeReading, bridgeSeat } from '../packages/lessons/bridge'
import { Lab } from '../packages/runtime'
import { compile } from '../packages/topology'
import { example } from '../packages/topology/examples'

const image = readFileSync('fixtures/firmware/ReadA0.hex', 'utf8')

test('zero difference with two live midpoints, then a current before the next ADC hold', () => {
  const c = example('bridge')
  const lab = new Lab(c, image)
  const path = bridgePath(c, lab.topology)!
  const read = () => bridgeReading(path, lab.frame(true))
  expect(resistance(c, lab.topology, 'A0', 'A1')).toBeCloseTo(500, 10)
  expect(read()).toBeUndefined()
  lab.advance(16000)
  const balance = read()!
  expect(balance).toMatchObject({ a: 2.5, b: 2.5, delta: 0, amps: 0, closed: false })
  const adc = lab.frame(true).adc.slice()
  lab.set('S1', 1)
  const loaded = read()!
  expect(loaded.tick).toEqual(balance.tick)
  expect(loaded.closed).toBe(true)
  expect(loaded.amps).toBeCloseTo(454.512399e-6, 12)
  expect(loaded.delta).toBeCloseTo(loaded.amps! * 1000, 12)
  expect(lab.frame(true).adc).toEqual(adc)
  lab.set('S1', 0)
  expect(read()).toEqual(balance)
})

test('the signed bridge measurement and Thévenin prediction follow changed arms, reversed parts and an absent load', () => {
  const c = example('bridge')
  c.parts.find((p) => p.id === 'R1')!.value = 3300
  c.parts.find((p) => p.id === 'R5')!.pins = ['g15', 'e15']
  c.parts.find((p) => p.id === 'R6')!.pins.reverse()
  c.parts.find((p) => p.id === 'S1')!.pins.reverse()
  const lab = new Lab(c, image)
  lab.advance(16000)
  const read = () => {
    const path = bridgePath(lab.c, lab.topology)!
    const now = bridgeReading(path, lab.frame(true))!
    const model = bridgeModel(path, now.closed)
    expect(now.delta).toBeLessThan(0)
    expect(now.delta).toBeCloseTo(model.open - (now.amps ?? 0) * model.series, 10)
    if (path.load) {
      expect(now.amps).toBeCloseTo(model.amps!, 12)
      expect(now.amps).toBeCloseTo(-lab.reading.amps.R5, 12)
    } else {
      expect(now.amps).toBeUndefined()
      expect(model.amps).toBeUndefined()
    }
    return now
  }
  read()
  lab.set('S1', 1)
  const loaded = read()
  lab.edit({ ...c, parts: c.parts.filter((p) => p.id !== 'R5') })
  const open = read()
  expect(open.closed).toBe(true)
  expect(open.tick).toBe(loaded.tick)
  expect(open.delta).toBeLessThan(loaded.delta)
  expect(bridgeSeat(lab.c, lab.topology)?.pins).toEqual(['d15', 'g15'])
})

test('a missing sense wire, extra load, unavailable pin or occupied socket cannot give false balance', () => {
  const c = example('bridge')
  const lab = new Lab(c, image)
  lab.advance(16000)
  const f = lab.frame(true)
  const path = bridgePath(c, lab.topology)!
  expect(bridgeReading(path, { ...f, drive: { ...f.drive, A1: 'pull' } })).toBeUndefined()
  expect(bridgeReading(path, { ...f, reading: { ...f.reading, amps: {} } })).toBeUndefined()
  for (const cut of c.wires) {
    const broken = { ...c, wires: c.wires.filter((w) => w !== cut) }
    expect(bridgePath(broken, compile(broken))).toBeUndefined()
    const moved = { ...cut, pins: [cut.pins[0], 'b2'] }
    const miswired = { ...broken, wires: [...broken.wires, moved] }
    expect(bridgePath(miswired, compile(miswired))).toBeUndefined()
  }
  const extra = { ...c, parts: [...c.parts, { ...c.parts[0], id: 'R7', pins: ['e15', 'e22'] }] }
  expect(bridgePath(extra, compile(extra))).toBeUndefined()
  const bare = { ...c, parts: c.parts.filter((p) => p.id !== 'R5') }
  bare.wires.find((w) => w.pins.includes('A0'))!.pins = ['A0', 'd15']
  const t = compile(bare)
  expect(bridgePath(bare, t)).toBeDefined()
  expect(bridgeSeat(bare, t)).toBeUndefined()
})
