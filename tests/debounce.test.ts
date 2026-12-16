import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { contactClass } from '../packages/lessons/classroom'
import { compareContacts } from '../packages/lessons/compareContacts'
import { debounce, contactCsv } from '../packages/instruments/debounce'
import { Lab, type Sample } from '../packages/runtime'
import type { Level } from '../packages/electrical'

function replay(i: number, program = 'Debounce') {
  const { circuit, events, end } = contactClass.experiments[i].build()
  const lab = new Lab(circuit, readFileSync(`fixtures/firmware/${program}.hex`, 'utf8'))
  lab.events = events.slice()
  lab.advance(end)
  expect(lab.log.map((e) => e.value)).toEqual(events.map((e) => e.value))
  expect(lab.log.every((e, n) => e.cycle >= events[n].cycle && e.cycle - events[n].cycle <= 4)).toBe(
    true,
  )
  return lab.frame()
}

test.each([
  ['clean', 0, 2, 2, 2],
  ['bouncing', 1, 14, 2, 2],
  ['short', 2, 14, 0, 0],
  ['double', 3, 28, 4, 4],
  ['phase', 4, 4, 2, 0],
] as const)(
  '%s: the same contact schedule reaches two different real sketches',
  (_, i, raw, actual, predicted) => {
    for (const program of ['ButtonLamp', 'Debounce']) {
      const f = replay(i, program)
      const c = debounce(f.trace, f.cycle, 20)
      expect(c).toMatchObject({ actual: program === 'ButtonLamp' ? raw : actual, predicted, gaps: 0 })
      expect(c.intervals.map((e) => e.cycle)).toEqual(f.log.map((e) => e.cycle))
      expect(c.intervals.filter((e) => e.observed === 'paired')).toHaveLength(c.actual)
      expect(c.intervals.filter((e) => e.ideal != null)).toHaveLength(predicted)
    }
  },
)

test('two equal 19.5 ms presses disagree under millis(); changing the ideal interval never changes measured edges', () => {
  const f = replay(4)
  const before = structuredClone(f.trace)
  const r = debounce(f.trace, f.cycle, 20)
  expect(r.intervals.filter((e) => e.input === 0).map((e) => e.until - e.cycle)).toEqual([
    312000, 312000,
  ])
  expect(r.intervals.map((e) => e.response)).toEqual([771792, 1099433, undefined, undefined])
  expect(r.intervals[0]).toMatchObject({ cycle: 464000, decision: 'short', observed: 'paired' })
  const exact = debounce(f.trace, f.cycle, 19.5)
  expect(exact.intervals.map((e) => e.ideal)).toEqual([776000, 1088000, 1752000, 2064000])
  expect(exact.intervals.map((e) => e.response)).toEqual(r.intervals.map((e) => e.response))
  expect(f.trace).toEqual(before)
  expect(contactCsv(r, false)).toContain(
    '464000,0,776000,next,320000,short,,1,paired,771792,307792,0,0,0',
  )
})

test('threshold sweeps use actual held durations including the final unchanging sample', () => {
  const f = replay(1)
  expect([0, 0.5, 1, 2, 20, 50].map((m) => debounce(f.trace, f.cycle, m).predicted)).toEqual([
    14, 10, 6, 2, 2, 0,
  ])
  const c = debounce(f.trace, f.cycle, 20)
  expect(c.intervals[6]).toMatchObject({ cycle: 821761, ideal: 1141761, response: 1148576 })
  const due = c.intervals[13].cycle + 320000
  expect(debounce(f.trace, due - 1, 20).intervals.at(-1)?.decision).toBe('waiting')
  expect(debounce(f.trace, due, 20).intervals.at(-1)?.ideal).toBe(due)
})

test('the two cold boots share deadlines, not applied ticks, even on a renamed, held switch', () => {
  const { circuit, events } = contactClass.experiments[1].build()
  const sw = circuit.parts.find((p) => p.kind === 'button')!
  sw.id = 'SW4'
  sw.setting = 1
  circuit.parts.find((p) => p.kind === 'resistor')!.value = 2000
  const prior = structuredClone(circuit)
  const images: [string, string] = [
    readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8'),
    readFileSync('fixtures/firmware/Debounce.hex', 'utf8'),
  ]
  const result = compareContacts(circuit, 1, images)
  if ('unavailable' in result) throw Error(result.unavailable)
  expect(circuit).toEqual(prior)
  expect(result.replay.events).toEqual(events.map((e) => ({ ...e, id: 'SW4' })))
  expect(result.replay.circuit.parts.find((p) => p.kind === 'button')?.setting).toBe(0)
  expect(result.trials.map((t) => t.cycle)).toEqual([3200000, 3200001])
  const pair = result.trials.map((t) => debounce(t.trace, t.cycle, 20))
  expect(pair.map((c) => c.intervals[0].cycle)).toEqual([720002, 720000])
  expect(pair.map((c) => c.intervals[6].response)).toEqual([821894, 1148576])
  for (const c of pair) {
    const sample = c.samples.find((s) => s.cycle === c.intervals[6].response)
    expect(sample?.values.LED1).toBeCloseTo(3 / 2035, 10)
  }
  circuit.wires.pop()
  expect(compareContacts(circuit, 1, images)).toHaveProperty('unavailable')
})

function sample(cycle: number, D2: Level, D8: Level, rewired?: true): Sample {
  return { cycle, bits: { D2, D8 }, values: {}, rewired }
}

test('same-tick writes settle once; ambiguous, opposite, missing and extra D8 edges are never paired', () => {
  const t = [
    sample(0, 1, 0),
    sample(1, 0, 0),
    sample(1, 1, 0),
    sample(2, 0, 1),
    sample(3, 1, 1),
    sample(4, 1, 0),
    sample(5, 1, 1),
    sample(6, 0, 1),
    sample(7, 0, 0),
    sample(8, 1, 0),
    sample(9, 1, 'X'),
    sample(10, 1, 0),
    sample(11, 0, 0),
    sample(12, 'Z', 0),
    sample(14, 1, 1),
  ]
  const c = debounce(t, 20, 1)
  expect(c.intervals.map((e) => [e.cycle, e.observed])).toEqual([
    [2, 'coincident'],
    [3, 'multiple'],
    [6, 'opposite'],
    [8, 'unknown'],
    [11, 'none'],
  ])
  expect(c.intervals.every((e) => e.response == null)).toBe(true)
  expect(c.intervals.at(-1)).toMatchObject({ decision: 'unknown', boundary: 'gap', until: 12 })
  expect(c.gaps).toBe(2)
  const after = debounce([...t, sample(14, 0, 1, true), sample(15, 1, 1), sample(17, 1, 0)], 30, 0)
  expect(after.edited).toBe(true)
  expect(after.intervals).toHaveLength(1)
  expect(after.intervals[0]).toMatchObject({ cycle: 15, response: 17, ideal: 15 })
})
