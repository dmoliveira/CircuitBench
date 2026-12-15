import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'
import { component } from '../packages/topology'
import { cbtReply, decodeI2c, i2cCsv, i2cNote, unoI2c } from '../packages/instruments/i2c'
import { pack, unpack } from '../packages/schema/project'

const hex = readFileSync('fixtures/firmware/ThermoBus.hex', 'utf8')
const lines = (lab: Lab) => String.fromCharCode(...lab.serial.map((e) => e.byte))

test('the thermometer sinks the ninth bit through R1, then releases the line for the controller NACK', () => {
  const lab = new Lab(example('thermometer'), hex)
  lab.advance(520000)
  expect(lines(lab)).toBe('0x48 WAIT\r\n0x48 TEMP 25 C\r\n')
  expect(lab.reading.faults).toEqual([])
  const ack = lab.trace.find((s) => s.cycle === 7428)!
  expect(ack.bits.SCL).toBe(1)
  expect(ack.bits.SDA).toBe(0)
  expect(ack.values.SDA).toBeCloseTo((5 * 25) / 4725, 12)
  expect(ack.values.U1).toBeCloseTo(5 / 4725, 12)
  expect(ack.values['I:A4']).toBe(0)
  expect(ack.values.R1).toBeCloseTo(-5 / 4725, 12)
  const end = lab.trace.find((s) => s.cycle === 22789)!
  expect(end.values.U1).toBe(0)
  expect(end.values.A4).toBe(5)
  for (const row of lab.trace) {
    expect(row.bits.A4).toBe(row.bits.SDA)
    expect(row.bits.A5).toBe(row.bits.SCL)
    expect(row.values.U1).toBeGreaterThanOrEqual(0)
    expect(row.values['I:A4']).toBeGreaterThanOrEqual(0)
    expect(row.values['I:A5']).toBeGreaterThanOrEqual(0)
  }
})

test('conversion boundaries precede paused changes, and archive replay needs no intermediate UI frames', async () => {
  const c = example('thermometer')
  const lab = new Lab(c, hex)
  lab.advance(159980)
  expect(lab.frame().thermometers!.U1.temperature).toBeUndefined()
  lab.advance(160000)
  lab.set('U1', -20)
  expect(lab.frame().thermometers!.U1).toMatchObject({ temperature: 25, sampleTick: 160000 })
  lab.advance(319980)
  expect(lab.frame().thermometers!.U1.temperature).toBe(25)
  lab.advance(320000)
  expect(lab.frame().thermometers!.U1).toMatchObject({ temperature: -20, sampleTick: 320000 })
  lab.advance(520000)
  expect(lines(lab)).toContain('0x48 TEMP -20 C')
  lab.contact('S1', 1)
  lab.advance(940000)
  expect(lines(lab)).toMatch(/0x48 NACK\r\n$/)
  lab.contact('DS1', 1)
  lab.advance(1360000)
  expect(lines(lab)).toMatch(/0x49 TEMP -20 C\r\n$/)
  lab.contact('DS1', 2)
  lab.advance(1800000)
  expect(lines(lab)).toMatch(/0x49 ID CB\r\n$/)
  expect(decodeI2c(lab.trace, unoI2c).transfers.map(cbtReply)).toEqual([
    'WAIT',
    '-20 °C',
    undefined,
    '-20 °C',
    'ID CB',
  ])
  const file = await pack({
    schema: 2,
    key: 'thermometer',
    lesson: 24,
    circuit: c,
    image: hex,
    source: readFileSync('fixtures/firmware/ThermoBus/ThermoBus.ino', 'utf8'),
    end: lab.cpu.cycles,
    events: lab.log,
  })
  const restored = await unpack(file)
  const replay = new Lab(restored.circuit, restored.image)
  replay.events = restored.events.slice()
  replay.advance(restored.end)
  expect(replay.serial).toEqual(lab.serial)
  expect(replay.trace).toEqual(lab.trace)
  expect(replay.frame().thermometers).toEqual(lab.frame().thermometers)
})

test('a missing target leaves SDA high on the ninth bit; a missing pull-up leaves a floating wire', () => {
  for (const id of ['U1', 'W4', 'W7', 'R1', 'R2', 'R3']) {
    const c = example('thermometer')
    c.parts = c.parts.filter((p) => p.id !== id)
    c.wires = c.wires.filter((w) => w.id !== id)
    const lab = new Lab(c, hex)
    lab.advance(520000)
    if (id === 'R1' || id === 'R2') {
      const pin = id === 'R1' ? 'SDA' : 'SCL'
      expect(lab.reading.logic[pin]).toBe('Z')
      expect(lab.reading.volts[pin]).toBeNull()
      expect(lab.reading.faults.join()).toContain(`${pin} is floating`)
      const wire = lab.reading.diagnostics.find((d) => d.code === 'IC_STATE')!.pins[0]
      expect(wire).toBe(id === 'R1' ? 'e18' : 'e19')
      expect(lab.topology.net(wire)).toBe(lab.topology.net(pin))
      expect(lines(lab)).toBe('0x48 BUS LOW\r\n'.repeat(2))
    } else {
      expect(lines(lab)).toBe('0x48 NACK\r\n'.repeat(2))
      expect(lab.trace.find((s) => s.cycle === 7428)?.bits.SDA).toBe(1)
      expect(lab.trace.every((t) => !t.values.U1)).toBe(true)
    }
  }
})

test('two responders with one address return the wired AND and a diagnostic, without a push-pull conflict', () => {
  const c = example('thermometer')
  const second = component(c, 'cbt')
  second.pins = ['f26', 'f27', 'f28', 'f29', 'e29', 'e28', 'e27', 'e26']
  second.setting = 50
  c.parts.push(second)
  for (const [from, to] of [
    ['g16', 'g26'],
    ['g18', 'g28'],
    ['g19', 'g29'],
    ['c19', 'c29'],
    ['c18', 'c28'],
  ]) {
    c.wires.push({ id: `W${c.wires.length + 1}`, pins: [from, to], colour: '#228899' })
  }
  const lab = new Lab(c, hex)
  lab.advance(520000)
  expect(lines(lab)).toContain(`0x48 TEMP ${25 & 50} C`)
  expect(lab.reading.faults).toHaveLength(1)
  expect(lab.reading.faults[0]).toContain('Duplicate I²C address 0x48')
  const ack = lab.trace.find((s) => s.cycle === 7428)!
  expect(ack.values.A4).toBeCloseTo((5 * 12.5) / (4700 + 12.5), 12)
  expect(ack.values.U1).toBeCloseTo(ack.values.U2!, 12)
  expect(lab.trace.every((s) => s.bits.SDA !== 'X')).toBe(true)
})

test('passive I²C uses the wires alone and distinguishes a final read NACK from a missing target', () => {
  const lab = new Lab(example('thermometer'), hex)
  lab.advance(520000)
  const capture = decodeI2c(lab.trace, unoI2c)
  expect(decodeI2c(lab.trace, { scl: 'e19', sda: 'A4' })).toEqual(capture)
  const [first, second] = capture.transfers
  expect(first.words.map((w) => w.raw)).toEqual([0x90, 0, 0x91, 0x80])
  expect(second.words.map((w) => w.raw)).toEqual([0x90, 0, 0x91, 25])
  expect(cbtReply(second)).toBe('25 °C')
  const differentTarget = structuredClone(second)
  differentTarget.words[2].address = 0x49
  expect(cbtReply(differentTarget)).toBeUndefined()
  expect(second.words.map((w) => w.start)).toEqual([427435, undefined, 437945, undefined])
  expect(i2cNote(unoI2c, second, 3, 8)).toContain('Sr 0x48 R ACK · 19 NACK · P')
  expect(i2cNote(unoI2c, second, 3, 8)).toContain('Controller ends the read')
  expect(i2cCsv(unoI2c, capture).trim().split('\r\n')).toHaveLength(73)
  lab.contact('S1', 1)
  lab.advance(940000)
  const miss = decodeI2c(lab.trace, unoI2c).transfers.at(-1)!
  expect(miss.words).toHaveLength(1)
  expect(cbtReply(miss)).toBeUndefined()
  expect(i2cNote(unoI2c, miss, 0, 8)).toContain('No reply at 0x48')
})

test('a clipped repeated START, ambiguous sample or partial byte cannot invent a valid reading', () => {
  const lab = new Lab(example('thermometer'), hex)
  lab.advance(520000)
  const { trace } = lab
  const clipped = decodeI2c(trace.slice(14), unoI2c)
  expect(clipped.transfers.map((t) => t.start)).toEqual([427435])
  expect(
    decodeI2c(
      trace.filter((s) => s.cycle < 23505),
      unoI2c,
    ).transfers,
  ).toEqual([])
  const incomplete = decodeI2c(
    trace.filter((s) => s.cycle !== 4199),
    unoI2c,
  )
  expect(incomplete.transfers[0].fault).toContain('Incomplete byte')
  expect(incomplete.transfers[0].words).toEqual([])
  expect(incomplete.transfers[1]).toEqual(clipped.transfers[0])
  const ambiguous = decodeI2c(
    trace.filter((s) => s.cycle !== 2992),
    unoI2c,
  )
  expect(ambiguous.transfers[0].fault).toContain('ambiguous')
  expect(ambiguous.transfers[0].words).toEqual([])
  expect(ambiguous.transfers[1]).toEqual(clipped.transfers[0])
  const floating = decodeI2c(trace, { scl: 'SCL', sda: 'D6' })
  expect(floating.notice).toContain('SDA is floating')
  expect(floating.transfers).toEqual([])
})
