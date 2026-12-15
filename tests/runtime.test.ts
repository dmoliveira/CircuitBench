import { test, expect } from 'vitest'
import { readFileSync as read } from 'node:fs'
import { createHash } from 'node:crypto'
import { Lab } from '../packages/runtime'
import { parseHex } from '../packages/board-uno/hex'
import { lessonSource } from '../packages/board-c3'
import { example } from '../packages/topology/examples'
import manifest from '../fixtures/firmware/manifest.json'
const image = (s = 'ButtonLamp') => read(`fixtures/firmware/${s}.hex`, 'utf8')
const text = (lab: Lab) => String.fromCharCode(...lab.serial.map((b) => b.byte))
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
    expect(lab.advance(cycle + 16000, 'D8')).toBe(true)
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
