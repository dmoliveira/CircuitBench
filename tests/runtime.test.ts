import { test, expect } from 'vitest'
import { readFileSync as read } from 'node:fs'
import { createHash } from 'node:crypto'
import { Lab } from '../packages/runtime'
import { Uno } from '../packages/board-uno'
import { usart0Config } from 'avr8js'
import { parseHex } from '../packages/board-uno/hex'
import { lessonSource } from '../packages/board-c3'
import { example } from '../packages/topology/examples'
import manifest from '../fixtures/firmware/manifest.json'
const image = (s = 'ButtonLamp') => read(`fixtures/firmware/${s}.hex`, 'utf8')
const text = (lab: Lab) => String.fromCharCode(...lab.serial.map((b) => b.byte))

test('Echo waits for RX, queues complete UTF-8 frames while paused and reports the real USART divisor', () => {
  const lab = new Lab(example('serial'), image('Echo'))
  expect(lab.send('early')).toContain('RX is off')
  expect(lab.replayable).toBe(true)
  lab.advance(16000)
  const packet = 'héllo\r\n'
  expect(lab.send(packet)).toBeUndefined()
  expect(lab.replayable).toBe(false)
  const frame = lab.frame()
  expect(frame.serial).toHaveLength(0)
  expect(frame.baud).toBe(9615)
  expect(frame.serialPort).toMatchObject({
    rx: true,
    tx: true,
    pending: 8,
    format: '8N1',
    frameCycles: 16640,
  })
  expect(lab.send('x'.repeat(4090))).toContain('queue full')
  lab.advance(320000)
  expect(lab.frame().serialPort?.pending).toBe(0)
  expect(lab.serial.map((s) => s.byte)).toEqual([...new TextEncoder().encode(packet)])
  expect(lab.serial[0].cycle).toBeGreaterThanOrEqual(frame.cycle + 16640)
  for (let i = 1; i < lab.serial.length; i++)
    expect(lab.serial[i].cycle - lab.serial[i - 1].cycle).toBeGreaterThanOrEqual(16640)
})

test('serial ring eviction does not mark a complete electrical trace as truncated', () => {
  const c = example('empty')
  c.board = 'c3'
  const lab = new Lab(c, 'void setup() {} void loop() { Serial.println("12345678"); }')
  lab.advance(450 * 16000)
  const frame = lab.frame()
  expect(frame.serialDropped).toBe(1024)
  expect(frame.serial.length + frame.serialDropped).toBe(4500)
  expect(frame.serial[0].byte).toBe('5'.charCodeAt(0))
  expect(frame.gap).toBe(false)
  expect(frame.trace[0].cycle).toBe(0)
  expect(frame.serialPort).toBeUndefined()
  expect(lab.send('test')).toContain('output only')
})

test('overlapping Uno RX and TX interrupts preserve every byte across a sustained Echo burst', () => {
  const lab = new Lab(example('serial'), image('Echo'))
  lab.advance(16000)
  const packet = 'abcdefghijklmnopqrstuvwxyz'.repeat(20)
  expect(lab.send(packet)).toBeUndefined()
  lab.advance(9e6)
  expect(text(lab)).toBe(packet)
})

test('masking RX interrupts keeps unread data, disabling the receiver flushes it', () => {
  const { cpu, uart } = new Uno(image('Echo'), () => {})
  const { UCSRA, UCSRB, UDR, rxCompleteInterrupt } = usart0Config
  cpu.writeData(UCSRB, 0x98)
  uart.writeByte(65, true)
  cpu.writeData(UCSRA, 0x40)
  cpu.writeData(UCSRB, 0x18)
  expect(cpu.readData(UCSRA) & 0x80).toBe(0x80)
  expect(cpu.nextInterrupt).toBe(-1)
  cpu.writeData(UCSRB, 0x98)
  expect(cpu.nextInterrupt).toBe(rxCompleteInterrupt)
  expect(cpu.readData(UDR)).toBe(65)
  uart.writeByte(66, true)
  cpu.writeData(UCSRB, 0x08)
  cpu.writeData(UCSRB, 0x98)
  expect(cpu.readData(UCSRA) & 0x80).toBe(0)
  expect(cpu.nextInterrupt).toBe(-1)
})

test('the running ReadA0 image preserves the fixed RC sample grid and the first time constant', () => {
  const lab = new Lab(example('rc'), image('ReadA0'))
  lab.advance(16000)
  expect(lab.time).toBe(16000)
  expect(lab.reading.volts.A0).toBeCloseTo(3.151444, 5)
  lab.advance(800000)
  expect(lab.trace.length).toBeLessThan(2048)
  expect(lab.trace[0].cycle).toBe(0)
})
test('application integrity, little endian and HEX rejection', () => {
  for (const [name, entry] of Object.entries(manifest)) {
    for (const [ext, hash] of Object.entries(entry)) {
      const path = ext === 'source' ? `${name}/${name}.ino` : `${name}.${ext}`
      expect(
        createHash('sha256')
          .update(read('fixtures/firmware/' + path))
          .digest('hex'),
      ).toBe(hash)
    }
  }
  const hex = image('toggle')
  expect(parseHex(hex).words[0]).toBe(0xe001)
  for (const bad of [
    hex.slice(0, -6),
    hex.replace('E0', 'F0'),
    hex + hex,
    hex.split('\n')[0] + '\n' + hex,
    ':020000040001F9\n' + hex,
  ])
    expect(() => parseHex(bad)).toThrow()
})
test('F01: real Uno, two schedules, live break and restoration without CPU reset', () => {
  for (const cycle of [400000, 1510307]) {
    const lab = new Lab(example('button'), image())
    lab.advance(cycle)
    expect(lab.reading.logic.D2).toBe(1)
    expect(lab.reading.logic.D8).toBe(0)
    lab.set('SW1', 1)
    expect(lab.advance(cycle + 16000, { pin: 'D8', edge: 'rising' })).toBe(true)
    expect(lab.reading.amps.LED1).toBeGreaterThan(0.002)
    lab.advance(cycle + 180000)
    lab.edit(example('open'))
    lab.set('SW1', 1)
    lab.advance(cycle + 200000)
    expect(lab.reading.logic.D8).toBe(1)
    expect(lab.reading.amps.LED1).toBe(0)
    lab.edit(example('button'))
    lab.advance(cycle + 500000)
    expect(text(lab)).toBe('READY\r\nUP\r\nDOWN\r\nUP\r\n')
  }
})
test('teaching C3: source controls pads, pull-up and current at 3.3 V', () => {
  const c = example('button')
  c.board = 'c3'
  c.wires[0].pins[0] = 'IO4'
  c.wires[2].pins[0] = 'IO5'
  const lab = new Lab(c, lessonSource)
  lab.advance(40000)
  lab.set('SW1', 1)
  lab.advance(90000)
  expect(lab.reading.amps.LED1).toBeCloseTo(1.3 / 1035, 8)
  expect(() => new Lab(c, lessonSource.replace('delay(1)', 'WiFi.begin()'))).toThrow()
})
test('ADC ramp and PWM edges are supplied by the Dial sketch', () => {
  const lab = new Lab(example('pwm'), image('Dial'))
  for (const v of [0, 25, 50, 75, 100]) {
    lab.set('RV1', v)
    lab.advance(lab.cpu.cycles + 960000)
  }
  const codes = text(lab).trim().split(/\s+/).map(Number)
  for (const n of [0, 256, 512, 768, 1023]) expect(codes.some((v) => Math.abs(n - v) <= 1)).toBe(true)
  const rise = lab.trace.filter((s, i, a) => s.bits.D9 === 1 && a[i - 1]?.bits.D9 === 0)
  expect(rise.length).toBeGreaterThan(20)
  expect(Math.abs(rise[3].cycle - rise[2].cycle - 32640)).toBeLessThan(10)
})
test('reseating a live potentiometer on equivalent clips preserves its wiper voltage', () => {
  const c = example('pot')
  const lab = new Lab(c, image('ReadA0'))
  lab.advance(32000)
  lab.set('RV1', 75)
  expect(lab.reading.volts.A0).toBeCloseTo(3.75, 4)
  lab.edit({ ...c, parts: [{ ...c.parts[0], pins: ['g8', 'g14', 'g20'] }] })
  expect(lab.reading.volts.A0).toBeCloseTo(3.75, 4)
  lab.edit({ ...c, parts: [] })
  lab.edit(c)
  expect(lab.reading.volts.A0).toBeCloseTo(2.5, 4)
})

test('ColourMixer reads all eight active-low patterns and drives three real resistor paths', () => {
  const c = example('mixer')
  const lab = new Lab(c, image('ColourMixer'))
  lab.advance(400000)
  // One physical slider at a time, including a return to all contacts open.
  for (const n of [0, 1, 3, 2, 6, 7, 5, 4, 0]) {
    lab.set('DS1', n & 3)
    lab.set('S1', n >> 2)
    lab.advance(lab.cpu.cycles + 300000)
    const on = [n & 1, (n >> 1) & 1, n >> 2]
    const { logic, amps, residual } = lab.reading
    expect([logic.D2, logic.D3, logic.D4]).toEqual(on.map((x) => 1 - x))
    expect([logic.D8, logic.D9, logic.D10]).toEqual(on)
    expect(text(lab).trim().split('\r\n').at(-1)).toBe(`R=${on[0]} G=${on[1]} B=${on[2]}`)
    for (const [i, id] of ['RGB1', 'RGB1G', 'RGB1B'].entries()) {
      const expected = (on[i] * (5 - [2, 2.9, 3.1][i])) / (25 + 1000 + 10)
      expect(amps[id]).toBeCloseTo(expected, 10)
      expect(amps['R' + (i + 1)]).toBeCloseTo(expected, 10)
    }
    expect(residual).toBeLessThan(1e-12)
  }
  // Losing only the common cathode breaks all three paths.
  lab.edit({ ...c, wires: c.wires.filter((w) => !w.pins.includes('a22')) })
  lab.set('DS1', 3)
  lab.set('S1', 1)
  lab.advance(lab.cpu.cycles + 120000)
  expect(lab.reading.amps).toMatchObject({ RGB1: 0, RGB1G: 0, RGB1B: 0 })
  expect(lab.reading.faults.join()).toMatch(/Open return/)
})

test('two DIP contacts give four distinct ADC readings with 0.1 Ω contact resistance', () => {
  const lab = new Lab(example('switches'), image('ReadA0'))
  for (const n of [0, 1, 3, 2]) {
    lab.set('DS1', n)
    lab.advance(lab.cpu.cycles + 960000)
    const g = (n & 1 ? 1 / 20000.1 : 0) + (n & 2 ? 1 / 10000.1 : 0)
    const volts = (5 * g) / (g + 1 / 10000)
    expect(lab.reading.volts.A0).toBeCloseTo(volts, 8)
    const { DS1, DS1B, R3 } = lab.reading.amps
    expect(DS1 + DS1B).toBeCloseTo(R3, 10)
    expect(Number(text(lab).trim().split(/\s+/).at(-1))).toBe(Math.floor((1024 * volts) / 5))
  }
})
