import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { filterExperiment, filterModel, filterPath } from '../packages/lessons/filter'
import { Lab, type Frame } from '../packages/runtime'
import { compile } from '../packages/topology'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/Dial.hex', 'utf8')

function fixture() {
  const lab = new Lab(example('filter'), hex)
  const path = filterPath(lab.c, lab.topology)!
  function advance(ms: number) {
    lab.advance(lab.cpu.cycles + 16000 * ms)
    const f = lab.frame(true)
    return structuredClone({ ...f, trace: f.trace.slice(-2048) })
  }
  const check = (f: Frame, before?: Frame) => filterExperiment(path, f, before)
  return { lab, check, advance }
}

test('a pulse during startup and the waveform before opening the bypass are not settled evidence', () => {
  const { lab, check, advance } = fixture()
  expect(check(advance(1)).reason).toContain('two complete')
  expect(check(advance(5)).reason).toContain('settling')
  const closed = advance(20)
  const first = check(closed)
  expect(first.reading?.mean).toBeCloseTo(2.5098, 4)
  expect(first.reading?.peakToPeak).toBeCloseTo(2.2912, 4)
  expect(first.reading!.fit!.up / 16000).toBeCloseTo(1.03007, 5)
  expect(first.reading!.fit!.down / 16000).toBeCloseTo(1.03007, 5)
  expect(filterModel(first.setup)?.ripple).toBeCloseTo(2.30076, 5)
  lab.contact('S1', 1, false)
  const changed = advance(0)
  expect(changed.cycle).toBe(closed.cycle)
  const interim = check(changed, closed)
  expect(interim.open).toBeUndefined()
  expect(interim.closed).toEqual(first.reading)
  expect(interim.setup.runMs).toBe(115)
  expect(check(advance(80)).reading).toBeUndefined()
  const settled = advance(35)
  expect(settled.trace[0].cycle).toBeGreaterThan(closed.cycle)
  const { closed: a, open: b } = check(settled, closed)
  expect(b?.mean).toBeCloseTo(a!.mean, 4)
  expect(b?.peakToPeak).toBeCloseTo(0.25401, 5)
  expect(b?.rms).toBeCloseTo(2.5109, 4)
  expect(b!.fit!.up / 16000).toBeCloseTo(10.02998, 5)
  expect(b!.fit!.down / 16000).toBeCloseTo(10.02998, 5)
  lab.set('RV1', 75)
  expect(check(advance(1), closed).reason).toContain('sample A0')
  const next = check(advance(169), closed)
  expect(next.closed).toBeUndefined()
  expect(next.open?.code).toBe(768)
  expect(next.open?.mean).toBeCloseTo(3.7647, 4)
})

test('current, uninterrupted D9 edges and complete, stable A1 observations are required', () => {
  const { lab, check, advance } = fixture()
  const f = advance(25)
  const { rise, next } = check(f).reading!.pulse
  expect(check({ ...f, paused: false }).reading).toBeUndefined()
  expect(check({ ...f, trace: f.trace.filter((s) => s.cycle >= rise) }).reading).toBeUndefined()
  expect(check({ ...f, drive: { ...f.drive, A1: 'pull' } }).reading).toBeUndefined()
  const missing = structuredClone(f)
  missing.trace.find((s) => s.cycle > rise)!.values.A1 = null
  expect(check(missing).reason).toContain('not recorded')
  const irregular = structuredClone(f)
  // The charge update and D9 transition share a tick. The final state wins.
  irregular.trace.filter((s) => s.cycle === rise).at(-1)!.bits.D9 = 'X'
  expect(check(irregular).reading).toBeUndefined()
  for (const s of f.trace) {
    if (s.cycle >= rise && s.cycle < next) s.values.A1! += 0.01
  }
  expect(check(f).reason).toContain('2 mV')
  for (const value of [0, 100]) {
    lab.set('RV1', value)
    const dc = check(advance(80))
    expect(dc.reason).toContain('constant level')
    expect(dc.reading).toBeUndefined()
    expect(filterModel(dc.setup)?.mean).toBe(value / 20)
  }
})

test('equivalent leads and changed time constants work, a broken filter or wrong dial cannot qualify', () => {
  const c = example('filter')
  for (const p of c.parts) if (p.kind !== 'pot') p.pins.reverse()
  c.parts.find((p) => p.id === 'C1')!.value = 2
  c.parts.find((p) => p.id === 'R1')!.pins = ['d12', 'd6']
  const lab = new Lab(c, hex)
  const path = filterPath(c, lab.topology)!
  lab.advance(16000 * 25)
  const early = filterExperiment(path, lab.frame(true))
  expect(early.setup.tau / 16000).toBeCloseTo(2.0502, 4)
  expect(early.reading).toBeUndefined()
  lab.advance(16000 * 40)
  expect(filterExperiment(path, lab.frame(true)).reading?.peakToPeak).toBeCloseTo(1.216, 2)
  for (const cut of c.wires) {
    const wires = c.wires.map((w) => (w === cut ? { ...w, pins: [w.pins[0], 'b2'] } : w))
    const moved = { ...c, wires }
    expect(filterPath(moved, compile(moved))).toBeUndefined()
  }
  c.parts.find((p) => p.id === 'RV1')!.pins.reverse()
  expect(filterPath(c, compile(c))).toBeUndefined()
})
