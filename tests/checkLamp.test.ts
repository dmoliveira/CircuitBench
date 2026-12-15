import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { checkLamp } from '../packages/lessons/checkLamp'
import { lampClass } from '../packages/lessons/classroom'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8')
function runs(c = example('button'), image = hex) {
  const result = checkLamp(c, image)
  if ('unavailable' in result) throw Error(result.unavailable)
  return result.attempts
}

test('two cold boots exercise the real button, distinguish the three dark loads and leave the original alone', () => {
  const c = example('button')
  c.parts[2].setting = 1
  const prior = structuredClone(c)
  const [single, double] = runs(c)
  expect(c).toEqual(prior)
  expect([single.issue, double.issue]).toEqual([undefined, undefined])
  expect(single.changes.map((e) => [e.ms, e.applied, e.response])).toEqual([
    [100, 1600000, 1600158],
    [150, 2400002, 2400094],
  ])
  expect(double.changes.map((e) => [e.down, e.response! - e.applied])).toEqual([
    [true, 93],
    [false, 170],
    [true, 141],
    [false, 84],
  ])
  for (const [i, reason] of ['Reverse bias', 'Open return', 'Same strip'].entries()) {
    const { circuit } = lampClass.experiments[i + 1].build()
    for (const r of runs(circuit)) {
      expect(r.issue).toContain(reason)
      expect(r.changes[0]).toMatchObject({ input: 0, output: 1, amps: 0 })
    }
  }
})

test('the negative control never reads D2 but matches the entire first schedule', () => {
  const timed = readFileSync('tests/fixtures/timed-lamp.hex', 'utf8')
  const [single, double] = runs(example('button'), timed)
  expect(single.issue).toBeUndefined()
  expect(single.changes.map((e) => e.response)).toEqual([1601008, 2401011])
  expect(double.issue).toContain('within 2 ms')
  expect(double.changes[0]).toMatchObject({ input: 0, output: 0, amps: 0 })
})

test('equivalent wiring includes a cathode limiter, swapped contacts, renamed parts and a parallel return', () => {
  const c = example('button')
  const [r, led, button] = c.parts
  // D8 → LED → (1 kΩ || 2 kΩ) → GND. Positive current goes
  // against R1's lead ordering, and D8 names both a pad and a legacy part.
  r.pins = ['d14', 'b12']
  led.pins = ['b6', 'd12']
  led.id = 'D8'
  button.id = 'KEY9'
  button.pins.reverse()
  c.parts.push({ ...r, id: 'R9', pins: ['e12', 'e14'], value: 2000 })
  for (const a of runs(c)) {
    expect(a.issue).toBeUndefined()
    expect(a.through).toEqual(['D8', 'R1'])
    for (const s of a.changes) expect(s.amps).toBeCloseTo(s.down ? 3 / (35 + 2000 / 3) : 0, 10)
  }
})

test('a changed bias and a two-part limiter work with the same unmodified firmware', () => {
  const c = example('button')
  const r = c.parts[0]
  r.pins[1] = 'b9'
  c.parts.push(
    { ...r, id: 'R7', pins: ['e12', 'e9'] },
    { ...r, id: 'R3', pins: ['i18', 'i22'], value: 10000 },
  )
  c.wires.push({ id: 'W5', pins: ['5V', 'j18'], colour: '#dd4422' })
  for (const a of runs(c)) {
    expect(a.issue).toBeUndefined()
    expect(a.through).toEqual(['R1', 'R7', 'LED1'])
    expect(a.changes[0].amps).toBeCloseTo(3 / 2035, 10)
    expect(a.changes[0].disconnectedAmps).toBe(0)
  }
  c.parts[0].value = c.parts[3].value = 22
  expect(runs(c)[0].issue).toContain('outside the 20 mA')
})

test('a lit LED, a parasitic supply, a spare resistor and a missing input cannot pass', () => {
  const always = example('button')
  always.wires[0].pins[0] = '5V'
  expect(runs(always)[0].issue).toContain('before the first press')
  const extra = example('button')
  extra.parts.push({ ...extra.parts[0], id: 'R2', pins: ['c18', 'c12'], value: 3300 })
  extra.wires.push({ id: 'W5', pins: ['5V', 'a18'], colour: '#aadd99' })
  const fed = runs(extra)[0]
  expect(fed.issue).toContain('D8 disconnected')
  expect(fed.changes[0].disconnectedAmps).toBeCloseTo(3 / 3310, 10)
  const bypass = example('button')
  bypass.parts[1].value = 4.6 // 11.43 mA, within range even with R1 bypassed.
  bypass.wires.push({ id: 'W5', pins: ['d6', 'e12'], colour: '#dd8844' })
  const trial = runs(bypass)[0]
  expect(trial.changes[0].amps).toBeGreaterThan(0.01)
  expect(trial.issue).toContain('conducting resistor')
  const absent = example('button')
  absent.wires.splice(2, 1)
  expect(runs(absent)[0].issue).toContain('path from D2')
  expect(checkLamp(example('empty'), hex)).toHaveProperty('unavailable')
})
