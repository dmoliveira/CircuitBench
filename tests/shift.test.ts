import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { compile, component } from '../packages/topology'
import { example } from '../packages/topology/examples'
import { Lab } from '../packages/runtime'
import { resistance } from '../packages/electrical'

const hex = readFileSync('fixtures/firmware/ShiftLab.hex', 'utf8')
const line = (lab: Lab) => String.fromCharCode(...lab.serial.map(({ byte }) => byte))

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
