import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { greenhouse, glyph } from '../packages/instruments/greenhouse'
import { compareSampling, openAt, pulseOrigin, timingCircuit } from '../packages/lessons/sampling'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const hex = (name: string) => readFileSync(`fixtures/firmware/${name}.hex`, 'utf8')
const images: [string, string] = [hex('Greenhouse'), hex('GreenhouseGap')]

function compare(offset: number, width: number, circuit = example('greenhouse')) {
  const result = compareSampling(circuit, { offset, width }, images)
  if ('unavailable' in result) throw Error(result.unavailable)
  return result
}

test('the same 150 µs interruption falls after both original holds but inside the delayed A5 read', () => {
  const { trials } = compare(300 * 16, 150 * 16)
  const [early, late] = trials.map((t) => t.scans[3])
  expect(early.heat.cycle - early.light.cycle).toBe(112 * 16)
  expect(late.heat.cycle - late.light.cycle).toBe(272 * 16)
  expect(early.heat.cycle).toBeLessThan(trials[0].applied[0].cycle)
  expect(late.heat.cycle).toBeGreaterThan(trials[1].applied[0].cycle)
  expect(late.heat.cycle).toBeLessThan(trials[1].applied[1].cycle)
  expect(trials.map((t) => t.scans.slice(3).map((s) => glyph(s.lit)))).toEqual([
    ['3', '3', '3'],
    ['E', 'C', '3'],
  ])
})

test('an ADC hold wins a tie with either contact edge; applied-tick replays keep the same result', () => {
  const { requested, trials } = compare(2226, 1792)
  const [a, b] = trials.map((t) => t.scans[3])
  expect(requested.map((e) => e.cycle - pulseOrigin)).toEqual([2226, 4018])
  expect(trials[0].applied.map((e) => e.cycle)).toEqual([a.light.cycle, a.heat.cycle])
  expect([a.light.code, a.heat.code, b.light.code, b.heat.code]).toEqual([512, 1023, 1023, 512])
  for (const [i, trial] of trials.entries()) {
    for (const held of [trial.scans[3].light, trial.scans[3].heat])
      expect(openAt(trial, held.cycle)).toBe(held.voltage === 5)
    const replay = new Lab(example('greenhouse'), images[i])
    replay.events = trial.applied.slice()
    replay.advance(trial.end)
    const frame = replay.frame(true)
    expect(frame.log).toEqual(trial.applied)
    expect(greenhouse(frame).scans).toEqual(trial.scans)
  }
  const [short] = compare(2226, 1).trials
  expect(short.applied.map((e) => e.cycle)).toEqual([a.light.cycle, a.light.cycle])
  expect(short.scans[3].light.code).toBe(512)
  expect(openAt(short, a.light.cycle)).toBe(false)
})

test('isolated boots use live sensor settings, retain a missing segment and leave the bench alone', () => {
  const c = example('greenhouse')
  c.wires = c.wires.filter((w) => w.id !== 'W7')
  c.parts.find((p) => p.id === 'DS1')!.setting = 0
  const before = structuredClone(c)
  const inputs = { DS1: 1, LDR1: 500, NTC1: 35 }
  const trial = timingCircuit(c, inputs)
  const [early, late] = compare(4800, 2400, trial).trials.map((t) => t.scans[3])
  expect([early.light.code, early.heat.code]).toEqual([961, 620])
  expect([glyph(early.high), glyph(early.lit)]).toEqual(['8.', '0.'])
  expect([glyph(late.high), glyph(late.lit)]).toEqual(['E', 'C'])
  expect(c).toEqual(before)
  expect(inputs.DS1).toBe(1)
  c.parts = c.parts.filter((p) => p.id !== 'DS1')
  expect(() => compare(0, 16, timingCircuit(c, inputs))).toThrow(/DS1/)
})
