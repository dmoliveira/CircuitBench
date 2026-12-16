import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { solve } from '../packages/electrical'
import { buttonSequence, groupFindings, missingAck } from '../packages/instruments/diagnostics'
import { decodeI2c, unoI2c } from '../packages/instruments/i2c'
import { Lab } from '../packages/runtime'
import { compile } from '../packages/topology'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8')
test('the same button input and software edges do not imply the same lamp current', () => {
  for (const key of ['button', 'open', 'reverse'] as const) {
    const c = example(key)
    const lab = new Lab(c, hex)
    lab.events = [{ id: 'SW1', cycle: 1600000, value: 1 }]
    lab.advance(1800000)
    const sequence = buttonSequence(c, lab.frame())!
    expect(sequence.pair).toEqual([1600000, 1600158])
    const [fall, rise] = sequence.rows.slice(-2)
    expect(fall).toMatchObject({ input: 0, output: 0, lamp: 0 })
    expect(fall.contact).toBeCloseTo(5 / 30000.1, 10)
    expect(rise).toMatchObject({ input: 0, output: 1 })
    expect(rise.lamp).toBeCloseTo(key === 'button' ? 3 / 1035 : 0, 10)
    // A static change after the CPU stopped cannot retroactively explain its response.
    lab.edit(example('button'))
    const now = buttonSequence(lab.c, lab.frame())!
    expect(now.rows).toHaveLength(1)
    expect(now.pair).toBeUndefined()
  }
})

test('a clipped predecessor, a released switch and same-tick changes cannot supply a missing edge', () => {
  const c = example('button')
  const lab = new Lab(c, hex)
  lab.advance(100000)
  lab.set('SW1', 1)
  lab.advance(120000)
  const frame = lab.frame()
  const [before, fall, rise] = frame.trace.slice(-3)
  const unknown = { ...fall, cycle: fall.cycle + 1, bits: { ...fall.bits, D2: 'X' as const } }
  for (const trace of [
    [fall, rise],
    [before, fall, { ...rise, cycle: fall.cycle }],
    [before, fall, { ...before, cycle: fall.cycle }, rise],
    [before, fall, unknown, rise],
    [before, fall, { ...before, cycle: fall.cycle + 1 }, rise],
  ])
    expect(buttonSequence(c, { ...frame, trace })?.pair).toBeUndefined()
})

test('conflict evidence groups only the affected conductor and retains both driver currents', () => {
  const c = example('empty')
  c.wires.push(
    { id: 'W1', pins: ['D2', 'D3'], colour: '#123456' },
    { id: 'W2', pins: ['D4', 'j9'], colour: '#123456' },
  )
  const t = compile(c)
  const reading = solve(c, t, { D2: 1, D3: 0, D4: 'Z' })
  const groups = groupFindings(t, reading.diagnostics)
  expect(groups.map((g) => g.main.code)).toEqual(['DRIVE_CONFLICT', 'FLOATING_INPUT'])
  expect(groups[0].related.map((d) => d.branch)).toEqual(['I:D2', 'I:D3'])
  expect(groups[1].main.pins).toEqual(['D4', 'GND'])
})

test('a valid analogue midpoint does not hide a warning or excuse opposing drivers', () => {
  const c = example('divider')
  const midpoint = solve(c, compile(c), { A0: 'Z' })
  expect(midpoint.logic.A0).toBe('X')
  expect(midpoint.volts.A0).toBeCloseTo(2.5, 9)
  expect(midpoint.faults).toEqual([])
  expect(midpoint.diagnostics[0].advisory).toContain('1.5 V and 3 V')
  c.wires.push({ id: 'W4', pins: ['A1', 'j9'], colour: '#123456' })
  const mixed = solve(c, compile(c), { A0: 'Z', A1: 'Z' })
  expect(mixed.diagnostics[0].code).toBe('FLOATING_INPUT')
  expect(mixed.faults).toHaveLength(1)
  const bus = example('empty')
  bus.wires.push(
    { id: 'W1', pins: ['A0', 'j9'], colour: '#123456' },
    { id: 'W2', pins: ['D2', 'i9'], colour: '#123456' },
    { id: 'W3', pins: ['D3', 'h9'], colour: '#123456' },
  )
  const conflict = solve(bus, compile(bus), { A0: 'Z', D2: 1, D3: 0 })
  expect(conflict.logic.A0).toBe('X')
  expect(conflict.diagnostics[0].code).toBe('DRIVE_CONFLICT')
  expect(conflict.diagnostics.some((d) => d.advisory)).toBe(false)
})

test('the latest completed transfer separates target and controller NACKs and respects rewiring', () => {
  const c = example('thermometer')
  const lab = new Lab(c, readFileSync('fixtures/firmware/ThermoBus.hex', 'utf8'))
  const result = () => missingAck(lab.trace, unoI2c, decodeI2c(lab.trace, unoI2c).transfers.at(-1))
  lab.advance(520000)
  expect(result()).toBeUndefined()
  lab.contact('S1', 1)
  lab.advance(940000)
  const missed = result()!
  expect(missed).toMatchObject({ code: 'BUS_NO_ACK', volts: 5, byte: 0 })
  expect(lab.trace.find((s) => s.cycle === missed.sampleTick)?.bits).toMatchObject({ SCL: 1, SDA: 1 })
  lab.edit(c)
  expect(result()).toBeUndefined()
  lab.advance(1360000)
  expect(result()!.start).toBeGreaterThan(missed.start)
  lab.contact('DS1', 1)
  lab.advance(1800000)
  expect(result()).toBeUndefined()
})
