import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { scopePairs, type ScopePairs } from '../packages/instruments/setup'
import { lessons } from '../packages/lessons'
import { driverReading } from '../packages/lessons/driver'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/ColourMixer.hex', 'utf8')
const scope = lessons.find((l) => l.key === 'driver')!.scope!
const original = scope.probes!

test('the driver estimate follows both polarities and the measured current, not a nominal constant', () => {
  const c = example('driver')
  c.parts[0].setting = 1
  const lab = new Lab(c, hex)
  lab.advance(16000)
  const f = lab.frame(true)
  const values = f.trace.at(-1)!.values
  for (const flipR of [false, true]) {
    for (const flipD of [false, true]) {
      const pairs: ScopePairs = [
        flipR ? ['e21', 'a15'] : ['b15', 'b21'],
        flipD ? ['D8', '5V'] : ['5V', 'D8'],
      ]
      const { drops, estimate } = driverReading(c, lab.topology, f, pairs)
      expect(drops[0]).toBeCloseTo((flipR ? -1 : 1) * values.R1! * 1000, 12)
      expect(drops[1]).toBeCloseTo((flipD ? -1 : 1) * (5 - values.D8!), 12)
      expect(estimate?.reversed).toEqual([flipR, flipD])
      expect(estimate?.current).toBeCloseTo(-values['I:D8']!, 12)
      expect(estimate?.ohms).toBeCloseTo(25, 10)
      expect(estimate?.rounded).toBeCloseTo(24.84, 2)
    }
  }
  // A different source characteristic, sampled with the same R1.
  const sample = {
    ...f.trace.at(-1)!,
    values: { ...values, D8: 4.9, b15: 4.9, b21: 2.9, R1: 0.002, 'I:D8': -0.002 },
  }
  expect(driverReading(c, lab.topology, { ...f, trace: [sample] }, original).estimate?.ohms).toBeCloseTo(
    50,
    10,
  )
})

test('edits and manual leads select the current pair, even with equal timestamps', () => {
  const c = example('driver')
  c.parts[0].setting = 1
  const lab = new Lab(c, hex)
  lab.advance(16000)
  const tick = lab.cpu.cycles
  for (const ohms of [470, 2000, 1000000]) {
    const next = example('driver')
    const resistor = next.parts.find((part) => part.id === 'R1')!
    resistor.pins = ['c21', 'c15']
    resistor.value = ohms
    lab.edit(next)
    const t = lab.topology,
      f = lab.frame(true)
    expect(f.cycle).toBe(tick)
    const { pairs } = scopePairs(next, t, original, scope)
    expect(pairs[0]).toEqual(resistor.pins)
    const { estimate } = driverReading(next, t, f, pairs)
    expect(estimate?.current).toBeCloseTo(-f.reading.amps.R1, 12)
    expect(estimate?.ohms).toBeCloseTo(25, 8)
    if (ohms === 1000000) expect(estimate?.rounded).toBeUndefined()
    const fixed = scopePairs(next, t, original, scope, [original[0]])
    expect(fixed.across).toBeUndefined()
    expect(fixed.pairs).toEqual(original)
    expect(driverReading(next, t, f, fixed.pairs).estimate).toBeUndefined()
  }
})

test('a low output, paused input, open return or second load cannot yield a driver estimate', () => {
  const c = example('driver')
  const lab = new Lab(c, hex)
  const read = () => driverReading(lab.c, lab.topology, lab.frame(true), original)
  lab.advance(16000)
  expect(read().drops).toEqual([0, 5])
  expect(read().estimate).toBeUndefined()
  lab.set('DS1', 1)
  expect(read().estimate).toBeUndefined()
  lab.advance(32000)
  expect(read().estimate).toBeDefined()
  lab.set('DS1', 0)
  expect(read().estimate).toBeUndefined()
  lab.set('DS1', 1)
  lab.advance(48000)
  lab.edit({ ...c, wires: c.wires.slice(0, -1) })
  expect(lab.drive.D8).toBe(1)
  expect(read().estimate).toBeUndefined()
  const shunt = { ...c.parts[3], id: 'R4', pins: ['c15', 'b22'] }
  lab.edit({ ...c, parts: [...c.parts, shunt] })
  expect(lab.reading.amps.R1).toBeGreaterThan(0)
  expect(read().estimate).toBeUndefined()
  expect(read().reason).toContain('different currents')
})
