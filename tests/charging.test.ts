import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { commitCapacitors, solve, type Inputs } from '../packages/electrical'
import { chargePath, chargePoint, chargeTarget, predictedCharge } from '../packages/lessons/charging'
import { Lab } from '../packages/runtime'
import { compile } from '../packages/topology'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/ReadA0.hex', 'utf8')

test('the RC reference is tied to the recorded grid, not an ADC hold or a later instruction', () => {
  const c = example('rc')
  c.parts[0].pins.reverse()
  c.parts[1].value = 2
  const lab = new Lab(c, hex)
  const path = chargePath(c, lab.topology)!
  lab.advance(16000)
  expect(lab.frame().adc[0].code).toBe(98)
  expect(chargePoint(path, lab.frame(true))).toBeUndefined()
  lab.advance(chargeTarget(path, lab.frame(true))!.until)
  const stopped = lab.frame(true)
  const point = chargePoint(path, stopped)!
  expect(stopped.cycle).toBeGreaterThan(point.tick)
  expect(point.tick).toBe(32000)
  expect(point.volts).toBe(stopped.trace.at(-1)!.values.A0)
  expect(point.amps).toBeCloseTo((5 - point.volts) / 1000, 12)
  expect(point.error * 1000).toBeCloseTo(-4.589, 3)
  expect(point.crossing).toBeUndefined()
  lab.advance(160000)
  const later = lab.frame(true)
  expect(chargePoint(path, later)).toEqual({
    ...point,
    crossing: 32160,
    later: expect.objectContaining({ tick: 160000, volts: later.reading.volts.A0 }),
  })
  expect(chargePoint(path, { ...later, trace: later.trace.slice(-100) })).toBeUndefined()
  expect(chargePoint(path, { ...later, drive: { A0: 'pull' } })).toBeUndefined()
  expect(chargePoint(path, { ...later, error: 'unavailable' })).toBeUndefined()
})

test('an ADC hold can be the first recorded crossing without subdividing the next grid step', () => {
  const c = example('rc')
  c.parts[1].value = 0.198
  const lab = new Lab(c, hex)
  const path = chargePath(c, lab.topology)!
  lab.advance(4800)
  const frame = lab.frame(true)
  const point = chargePoint(path, frame)!
  expect(point.tick).toBe(3200)
  expect(point.crossing).toBe(frame.adc[0].cycle)
  expect(point.crossing).toBe(3260)
  expect(frame.trace.find((s) => s.cycle === 3360)?.values.A0).toBeCloseTo(
    5 * (1 - (1 + 10 / 198) ** -21),
    12,
  )
})

test('an electrical edit discharges C1 and starts a new grid at that exact tick', () => {
  const lab = new Lab(example('rc'), hex)
  lab.advance(32000)
  const changed = example('rc')
  changed.parts[0].value = 3333
  changed.parts[1].pins = ['i20', 'i14']
  const start = lab.cpu.cycles
  lab.edit(changed)
  const path = chargePath(changed, lab.topology)!
  expect(chargePoint(path, lab.frame(true))).toBeUndefined()
  const target = chargeTarget(path, lab.frame(true))!
  expect(target.until).toBe(start + 3340 * 16)
  lab.advance(target.until)
  const point = chargePoint(path, lab.frame(true))!
  expect(point.crossing).toBe(3340 * 16)
  expect(point.ideal).toBeCloseTo(5 * (1 - Math.exp(-3340 / 3333)), 12)
  expect(point.volts).toBeCloseTo(predictedCharge(path, 160), 12)
  expect(chargePoint(path, { ...lab.frame(true), trace: lab.trace.slice(-1) })?.crossing).toBeUndefined()
  const disconnected = { ...changed, wires: changed.wires.slice(0, 2) }
  expect(chargePath(disconnected, compile(disconnected))).toBeUndefined()
})

test('coarse and fine grid predictions match the breadboard solver, including a short last step', () => {
  const c = example('rc')
  c.parts[1].value = 1.01
  const t = compile(c)
  const path = chargePath(c, t)!
  for (const step of [320, 160, 80, 40]) {
    const history: Inputs = {}
    for (let tick = 0; tick < path.offset; tick += step) {
      const seconds = Math.min(step, path.offset - tick) / 16e6
      commitCapacitors(c, solve(c, t, {}, {}, history, seconds), history)
    }
    expect(predictedCharge(path, step)).toBeCloseTo(history.C1, 12)
  }
  c.parts[1].value = 1e8
  const huge = new Lab(c, hex)
  expect(chargeTarget(chargePath(c, huge.topology)!, huge.frame(true))).toBeUndefined()
})
