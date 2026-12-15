import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { compile, component } from '../packages/topology'
import { example } from '../packages/topology/examples'
import { Lab } from '../packages/runtime'
import { pack, unpack } from '../packages/schema/project'
import { resistance } from '../packages/electrical'
import { decodeSpi, spiCsv, unoSpi } from '../packages/instruments/spi'

const hex = readFileSync('fixtures/firmware/ShiftLab.hex', 'utf8')
const line = (lab: Lab) => String.fromCharCode(...lab.serial.map(({ byte }) => byte))

test('archived switch changes at one tick replay in order and the CB8 holds its mode until the next select', async () => {
  const circuit = example('shift')
  const original = new Lab(circuit, hex)
  original.advance(4200)
  const tick = original.cpu.cycles
  expect(original.frame().registers?.U1.selected).toBe(true)
  original.contact('DS1', 1)
  original.contact('DS1', 2)
  original.contact('S1', 1)
  original.advance(500000)
  expect(line(original)).toBe('Mode 0 MSB RX 96 A6 3D\r\nMode 3 LSB RX 69 A6 3D\r\n')
  const saved = await pack({
    schema: 2,
    key: 'shift',
    lesson: 23,
    circuit,
    image: hex,
    source: readFileSync('fixtures/firmware/ShiftLab/ShiftLab.ino', 'utf8'),
    end: original.cpu.cycles,
    events: original.log,
  })
  const restored = await unpack(saved)
  const replay = new Lab(restored.circuit, restored.image)
  replay.events = restored.events.slice()
  replay.advance(restored.end)
  expect(
    replay.trace.filter((t) => t.cycle === tick).map(({ bits }) => [bits.D2, bits.D3, bits.D4]),
  ).toEqual([
    [0, 1, 1],
    [0, 0, 1],
    [0, 0, 0],
  ])
  expect(replay.trace).toEqual(original.trace)
  expect(replay.serial).toEqual(original.serial)
  expect(replay.frame().registers).toEqual(original.frame().registers)
})

test('wire decoding reacts to the chosen sample edge and channel, independently of the sketch', () => {
  const lab = new Lab(example('shift'), hex)
  lab.advance(16000)
  const { trace } = lab
  const [clean] = decodeSpi(trace, unoSpi).transfers
  expect(clean.words.map((w) => [w.mosi, w.miso])).toEqual([
    [0xa6, 0x96],
    [0x3d, 0xa6],
    [0, 0x3d],
  ])
  expect(clean.words[0].samples[0]).toEqual({ cycle: 2949, mosi: 1, miso: 1 })
  const reverse = decodeSpi(trace, { ...unoSpi, lsb: true })
  expect(reverse.transfers[0].words[0]).toMatchObject({ mosi: 0x65, miso: 0x69 })
  const phase = decodeSpi(trace, { ...unoSpi, mode: 1 }).transfers[0]
  expect(phase.words[0].miso).toBeNull()
  expect(phase.words[0].warning).toContain('CPHA')
  const idle = decodeSpi(trace, { ...unoSpi, mode: 2 }).transfers[0]
  expect(idle.fault).toContain('CPOL')
  expect(idle.words).toHaveLength(0)
  const unwired = decodeSpi(trace, { ...unoSpi, miso: 'D6' })
  expect(unwired.transfers[0].words[0]).toMatchObject({ mosi: 0xa6, miso: null })
  expect(spiCsv({ ...unoSpi, miso: 'D6' }, unwired)).toContain(',2949,1,Z,A6,??,Floating')
  const inverted = trace.map((t) => ({
    ...t,
    bits: {
      ...t.bits,
      D10: t.bits.D10 === 1 ? (0 as const) : t.bits.D10 === 0 ? (1 as const) : t.bits.D10,
    },
  }))
  expect(decodeSpi(inverted, { ...unoSpi, activeHigh: true }).transfers).toEqual([clean])
})

test('the decoder refuses a missing select edge, partial clock and ambiguous clock, then recovers', () => {
  const lab = new Lab(example('shift'), hex)
  lab.advance(16000)
  const { trace } = lab
  const first = trace.findIndex((s) => s.bits.D10 === 0)
  expect(decodeSpi(trace.slice(first), unoSpi).transfers).toHaveLength(0)
  expect(decodeSpi(trace.slice(0, -1), unoSpi).transfers).toHaveLength(0)
  const cut = decodeSpi([...trace.slice(0, -3), trace.at(-1)!], unoSpi)
  expect(cut.transfers[0].fault).toContain('Incomplete')
  const broken = structuredClone(trace)
  broken[first + 2].bits.D13 = 'X'
  const next = trace.map((t) => ({ ...t, cycle: t.cycle + 16000 }))
  const frames = decodeSpi([...broken, ...next], unoSpi).transfers
  expect(frames[0].fault).toContain('indeterminate')
  expect(frames[0].words).toHaveLength(0)
  expect(frames[1].words[1].miso).toBe(0xa6)
})

test('a real GPIO controller reads the CB8 preload and two previous bytes in all eight switch settings', () => {
  for (let mode = 0; mode < 4; mode++)
    for (const lsb of [false, true]) {
      const circuit = example('shift')
      circuit.parts[1].setting = mode
      circuit.parts[2].setting = Number(lsb)
      const lab = new Lab(circuit, hex)
      lab.advance(60000)
      expect(line(lab)).toBe(`Mode ${mode} ${lsb ? 'LSB RX 69' : 'MSB RX 96'} A6 3D\r\n`)
      expect(lab.frame().registers?.U1).toMatchObject({
        mode,
        output: 'Z',
        register: 0,
        bits: 24,
        selected: false,
      })
      expect(lab.reading.faults).toEqual([])
      expect(lab.reading.logic.D12).toBe(1) // Uno's pull-up after release
      expect(lab.reading.amps.U1).toBe(0)
      const low = lab.trace.find((t) => t.bits.D12 === 0)!
      expect(low.values.U1).toBeCloseTo(5 / (30000 + 25), 12)
      expect(low.values.D12).toBeCloseTo((25 * 5) / (30000 + 25), 12)
      expect(resistance(circuit, lab.topology, 'D12', 'GND')).toBe(Infinity)
    }
})

test('removing each input or supply releases MISO; unplugging only the return isolates a working chip', () => {
  for (const wire of ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W10', 'W11']) {
    const c = example('shift')
    c.wires = c.wires.filter((w) => w.id !== wire)
    const lab = new Lab(c, hex)
    lab.advance(60000)
    expect(line(lab)).toContain('RX FF FF FF')
    const u = lab.frame().registers!.U1
    expect(u.output).toBe('Z')
    if (wire === 'W4') {
      expect(u.bits).toBe(24)
      expect(lab.trace.some((t) => t.bits.e18 === 0 && t.bits.D12 === 1)).toBe(true)
      expect(lab.reading.logic.e18).toBe('Z')
    } else {
      expect(u.fault).toBeTruthy()
      expect(u.bits).toBe(0)
    }
  }
})

test('opposite preloads on a shared select cause real contention, then both outputs release', () => {
  const c = example('shift')
  c.parts[0].value = 0
  const chip = component(c, 'cb8')
  chip.value = 255
  chip.pins = ['f23', 'f24', 'f25', 'f26', 'e26', 'e25', 'e24', 'e23']
  c.parts.push(chip)
  for (const [i, pin] of c.parts[0].pins.entries()) {
    const side = i < 4 ? 'g' : 'd'
    c.wires.push({
      id: `W${15 + i}`,
      pins: [side + pin.slice(1), side + chip.pins[i].slice(1)],
      colour: '#f3f1dd',
    })
  }
  const lab = new Lab(c, hex)
  expect(lab.advance(16000, { pin: 'D10', edge: 'falling' })).toBe(true)
  expect(lab.reading.logic.D12).toBe('X')
  expect(lab.reading.volts.D12).toBeCloseTo(2.5, 2)
  expect(lab.reading.faults.join()).toContain('Drive conflict')
  expect(lab.reading.diagnostics[0]).toMatchObject({
    code: 'DRIVE_CONFLICT',
    pins: [c.parts[0].pins[5], 'GND'],
    branch: 'U1',
  })
  expect(lab.reading.diagnostics[0].message).toMatch(/U1 .*U2 /)
  expect(lab.reading.amps.U1).toBeGreaterThan(0.099)
  expect(lab.reading.amps.U2).toBeLessThan(-0.099)
  lab.advance(16000)
  expect(lab.reading.faults).toEqual([])
  expect(lab.reading.amps.U1).toBe(0)
  expect(lab.reading.amps.U2).toBe(0)
  expect(lab.reading.logic.D12).toBe(1)
  for (const value of [256, 1.5, -1]) {
    chip.value = value
    expect(() => compile(c)).toThrow(/Invalid U2/)
  }
})
