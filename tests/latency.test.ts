import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { latencyClass } from '../packages/lessons/classroom'
import { latencyPath, latencyReading } from '../packages/lessons/latency'
import { Lab } from '../packages/runtime'
import { compile } from '../packages/topology'
import { example } from '../packages/topology/examples'

const image = readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8')

function manual(steps: number) {
  const lab = new Lab(example('latency'), image)
  const step = () => lab.advance(lab.cpu.cycles + 16000)
  for (let i = 0; i < steps; i++) step()
  lab.contact('S1', 1, true)
  step()
  lab.contact('S1', 1, false)
  lab.advance(400000)
  return lab
}

test('startup backlog, last frame and drained writes match manual Guided steps tick for tick', () => {
  const expected = [
    [1, 16169, 185636, 169467, 10, 0],
    [11, 176172, 185627, 9455, 0, 1],
    [12, 192095, 192239, 144, 0, 1],
  ]
  for (const [i, [steps, rise, write, delay, unwritten, level]] of expected.entries()) {
    const { circuit, events, end } = latencyClass.experiments[i].build()
    const lab = new Lab(circuit, image)
    lab.events = events.slice()
    lab.advance(end)
    const control = manual(steps)
    expect(events).toEqual(control.log)
    expect(lab.trace).toEqual(control.trace)
    expect(lab.serial).toEqual(control.serial)
    const f = lab.frame(true)
    const { reading: r } = latencyReading(f)
    expect(r).toMatchObject({ ms: steps, rise, write, index: 11, unwritten })
    expect(r!.write - r!.rise).toBe(delay)
    expect(r!.rise > r!.lastLF + r!.frameCycles).toBe(steps === 12)
    expect(r!.volts).toBeCloseTo(level * 4.927536, 6)
    expect(r!.amps * 1000).toBeCloseTo(level * 2.89855, 5)
    expect(f.reading.amps.LED1).toBe(0)
  }
})

test('the first D of DOWN needs a complete print and one observed pulse on this revision', () => {
  const lab = manual(12)
  const f = lab.frame(true)
  const skip = (changes: Partial<typeof f>) =>
    expect(latencyReading({ ...f, ...changes }).reading).toBeUndefined()
  skip({ paused: false })
  skip({ gap: true })
  skip({ serialDropped: 1 })
  skip({ serial: f.serial.slice(0, -1) })
  skip({ serial: f.serial.map((b, i) => (i === 11 ? { ...b, byte: 65 } : b)) })
  skip({ serialFormats: [] })
  skip({ trace: f.trace.slice(2) })
  skip({ trace: f.trace.filter((s) => s.bits.D8 !== 1) })
  skip({ trace: f.trace.map((s) => (s.bits.D8 === 1 ? { ...s, bits: { ...s.bits, D8: 'X' } } : s)) })
  skip({
    trace: f.trace.map((s) => (s.bits.D8 === 1 ? { ...s, values: { ...s.values, LED1: null } } : s)),
  })
  lab.edit(lab.c)
  expect(latencyReading(lab.frame(true)).reason).toContain('unbroken trace')
  const extra = manual(1)
  extra.contact('S1', 1, true)
  extra.contact('S1', 1, false)
  expect(latencyReading(extra.frame(true)).reading).toBeUndefined()
  const custom = latencyReading(manual(14).frame(true)).reading!
  expect(custom.write - custom.rise).toBe(144)
  expect(custom.ms).toBeUndefined()
})

test('the latching switch can be reversed but an open path or a pushbutton cannot run the trials', () => {
  const c = example('latency')
  c.parts.find((p) => p.id === 'S1')!.pins.reverse()
  expect(latencyPath(c, compile(c))).toBeDefined()
  c.wires.pop()
  expect(latencyPath(c, compile(c))).toBeUndefined()
  const button = example('button')
  expect(latencyPath(button, compile(button))).toBeUndefined()
})
