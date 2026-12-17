import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { adcConfig, usart0Config } from 'avr8js'
import { Uno } from '../packages/board-uno'
import {
  capture,
  cursorWindow,
  intervalStats,
  locateEvent,
  measure,
  precedingEdges,
  readAt,
  series,
  signal,
  windowAt,
} from '../packages/instruments'
import { lineNote, reconstruct, serialCsv, serialNote } from '../packages/instruments/serial'
import { adcCsv, adcMarker, adcNote, conversion } from '../packages/instruments/adc'
import { type Sample, Lab, emptyFrame } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const sample = (cycle: number, bit: Sample['bits'][string], volts: number | null): Sample => ({
  cycle,
  bits: { D9: bit },
  values: { D9: volts, A0: 2.5, GND: 0 },
})

test('a serial marker respects trace retention, the capture end and both scope origins', () => {
  const trace = [sample(16000, 0, 0)]
  expect(locateEvent(trace, 320000, 15999, 100)).toBeUndefined()
  expect(locateEvent(trace, 320000, 320001, 100)).toBeUndefined()
  expect(locateEvent(trace, 320000, 192003, 0.01)).toEqual({ scale: 1, offset: 32003 })
  expect(locateEvent(trace, 320000, 192003, 0.01, true)).toEqual({ scale: 2, offset: 192003 })
  expect(locateEvent(trace, 320000000, 16000, 1)).toBeUndefined()
})

test('zoom keeps both ticks visible in a rolling trace and rejects clipped or unrecorded endpoints', () => {
  const w = windowAt(400000, 320000)
  expect(cursorWindow(w, [112239, 112095], 80000)).toEqual({ start: 192087, span: 160, end: 192247 })
  expect(cursorWindow(w, [0, 1], 80001)).toBeUndefined()
  const rc = windowAt(16000, 80000, true)
  expect(cursorWindow(rc, [0, 16001], 0)).toBeUndefined()
  expect(cursorWindow(rc, [0, 16000], 0)).toEqual({ start: 0, span: 32000, end: 16000 })
})

test('serial notes ignore clipped and unfinished lines and cannot relabel an evicted selection', () => {
  const serial = Array.from(new TextEncoder().encode('tail\nhé\r\nhalf'), (byte, i) => ({
    byte,
    cycle: 16000 + i * 1600,
  }))
  const f = { ...emptyFrame, serial, serialDropped: 1024 }
  expect(lineNote({ ...f, serial: serial.slice(0, 8) })).toBeUndefined()
  expect(lineNote(f)).toBe('[1.9 ms] Teaching line · "hé" · CRLF')
  expect(serialNote(f, 1023)).toBeUndefined()
  expect(serialNote(f, 1024)).toBe('[1 ms] Teaching print #1025 · 0x74 (116) t')
  expect(serialNote(f, 1033)).toContain('0x0a (10) LF · Δ 100 µs')
  expect(serialCsv(f).split('\r\n')[1]).toBe('1025,16000,1,,116,0x74')
  expect(reconstruct(f, 0)).toBeUndefined()
})

test('frame reconstruction uses each write’s register settings, not the final baud or C3 print times', () => {
  const lab = new Lab(example('serial'), readFileSync('fixtures/firmware/Echo.hex', 'utf8'))
  if (!(lab.cpu instanceof Uno)) throw Error('Expected Uno')
  const { cpu } = lab.cpu
  const { UCSRC, UBRRL, UDR } = usart0Config
  // Echo has selected double speed, UBRR0=207, 8N1.
  lab.advance(16000)
  lab.send('h')
  lab.advance(64000)
  cpu.writeData(UBRRL, 103)
  cpu.writeData(UCSRC, 0x2c) // 7E2
  cpu.writeData(UDR, 0x7f)
  lab.advance(80000)
  cpu.writeData(UCSRC, 0x34) // 7O1
  cpu.writeData(UDR, 0x7f)
  lab.advance(96000)
  cpu.writeData(UCSRC, 0x46) // synchronous mode
  cpu.writeData(UDR, 65)
  const f = lab.frame()
  const first = reconstruct(f, 0)!
  expect(first).toMatchObject({ format: '8N1', hex: '68', bitUs: 104, frameUs: 1040 })
  expect(first.symbols.map((s) => s.value)).toEqual([0, 0, 0, 0, 1, 0, 1, 1, 0, 1])
  const even = reconstruct(f, 1)!
  expect(even).toMatchObject({ format: '7E2', bitUs: 52, frameUs: 572 })
  expect(even.symbols.slice(-3)).toEqual([
    { label: 'Even', value: 1 },
    { label: 'Stop', value: 1 },
    { label: 'Stop', value: 1 },
  ])
  expect(reconstruct(f, 2)?.symbols.at(-2)).toEqual({ label: 'Odd', value: 0 })
  expect(reconstruct(f, 3)).toBeUndefined()
  expect(JSON.parse(capture(f, 'uno', 'echo')).serialMeta.formats[1]).toEqual({
    firstEvent: 2,
    format: '7E2',
    frameCycles: 9152,
  })
})

test('a legacy D8 diode cannot overwrite the Uno D8 driver current or the pad voltage', () => {
  const c = example('blink')
  c.parts[1] = { ...c.parts[1], kind: 'diode', value: 0.7, id: 'D8' }
  const lab = new Lab(c, readFileSync('fixtures/firmware/Blink.hex', 'utf8'))
  lab.advance(160000)
  const amps = (5 - 0.7) / (1000 + 25 + 2)
  const sample = lab.trace.at(-1)!.values
  expect(sample.D8).toBeCloseTo(5 - amps * 25, 9)
  expect(sample['I:D8']).toBeCloseTo(-amps, 9)
  expect(sample['I:part:D8']).toBeCloseTo(amps, 9)
  lab.edit({ ...c, parts: c.parts.slice(0, 1) })
  const trace = JSON.parse(capture(lab.frame(), 'uno', 'diode'))
  expect(trace.units).toMatchObject({ D8: 'V', 'I:D8': 'A', 'I:part:D8': 'A' })
  expect(trace.signals.at(-1).values['I:part:D8']).toBeUndefined()
})

test('a signed probe subtracts its reference and weights held values by duration, not event count', () => {
  const w = windowAt(125, 100)
  const samples = [sample(0, 0, 0), sample(50, 1, 5), sample(51, 1, 5), sample(52, 1, 5)]
  const data = series(samples, w, { pin: 'D9', reference: 'A0' })
  expect(readAt(data, w, 25)).toBe(-2.5)
  expect(readAt(data, w, 50)).toBe(2.5)
  expect(measure(data, w)).toMatchObject({ range: { low: -2.5, high: 2.5 }, mean: 1.25 })
  samples[3].values.A0 = null
  const floating = series(samples, w, { pin: 'D9', reference: 'A0' })
  expect(readAt(floating, w, 80)).toBe('Z')
  expect(measure(floating, w).mean).toBeUndefined()
})

test('cursor statistics use held voltage and elapsed ticks, excluding the next edge and unknown gaps', () => {
  const w = windowAt(80, 70)
  const trace = [sample(15, 0, 1.5), sample(25, 1, 5), sample(25, 1, 4.5), sample(40, 'Z', null)]
  const probes = [
    { pin: 'D9', reference: 'A0' },
    { pin: 'A1', reference: 'GND' },
  ]
  const points = series(trace, w, probes[0])
  // The half-open interval [20,40) holds −1 V for 5 ticks, +2 V for 15.
  const expected = { low: -1, high: 2, peakToPeak: 3, mean: 1.25, rms: Math.sqrt(3.25) }
  expect(intervalStats(points, w, [10, 30])).toEqual(expected)
  expect(intervalStats(points, w, [15, 10])).toMatchObject({ mean: -1, rms: 1, peakToPeak: 0 })
  expect(intervalStats(points, w, [4, 30])).toBeUndefined()
  expect(intervalStats(points, w, [10, 31])).toBeUndefined()
  expect(intervalStats(points, w, [10, 10])).toBeUndefined()
  expect(intervalStats(points, { ...w, end: 30 }, [10, 30])).toBeUndefined()
  const scope = { probes, window: w, cursors: [30, 10] }
  const saved = JSON.parse(capture({ ...emptyFrame, cycle: 80, trace }, 'uno', '', scope))
  expect(saved.scope.interval).toMatchObject({ unit: 'V', channels: [expected, null] })
  expect(saved.scope.cursorPs).toEqual(['2500000', '1250000'])
})

test('a missing prefix, indeterminate bit or zero-width glitch cannot complete a digital pulse', () => {
  const w = windowAt(100, 100)
  const data = series(
    [
      sample(10, 0, 0),
      sample(20, 1, 5),
      sample(30, 'X', 2.5),
      sample(40, 0, 0),
      sample(45, 1, 5),
      sample(45, 0, 0),
      sample(50, 1, 5),
      sample(60, 0, 0),
    ],
    w,
    { pin: 'D9' },
  )
  expect(readAt(data, w, 9)).toBeUndefined()
  expect(readAt(data, w, 35)).toBe('X')
  expect(readAt(data, w, 45)).toBe(0)
  expect(precedingEdges(data, w, 45)).toEqual({})
  expect(precedingEdges(data, w, 55)).toEqual({ rising: 50 })
  expect(precedingEdges(data, w, 100)).toEqual({ rising: 50, falling: 60 })
  expect(precedingEdges(data, w, 101)).toEqual({})
  expect(measure(data, w)).toMatchObject({ edges: 3, pulse: undefined, mean: undefined })
  expect(signal(data, w, 100, 50)).toContain('H300.000M400.000')
})

test('one noisy press reports seven edges over 6.36 ms rather than a fictitious clock', () => {
  const lab = new Lab(example('bounce'), readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8'))
  lab.advance(1600000)
  lab.set('SW1', 1, true)
  lab.advance(lab.cpu.cycles + 112000)
  const w = windowAt(lab.cpu.cycles, 160000)
  const { edges, edgeSpan, pulse } = measure(series(lab.trace, w, { pin: 'D2' }), w)
  expect(edges).toBe(7)
  expect((edgeSpan![1] - edgeSpan![0]) / 16000).toBeCloseTo(6.36, 3)
  expect(pulse).toBeUndefined()
})

test('the ADC instrument links only to retained, matching electrical states and keeps absolute sample IDs', () => {
  const lab = new Lab(example('pot'), readFileSync('fixtures/firmware/Blink.hex', 'utf8'))
  lab.advance(16000)
  if (!(lab.cpu instanceof Uno)) throw Error()
  const { cpu } = lab.cpu
  // Blink never touches the ADC in its loop. Request conversions directly
  // at /2 to exercise eviction without simulating 25 seconds of delays.
  cpu.writeData(adcConfig.ADMUX, 0x40)
  for (let i = 0; i < 513; i++) {
    cpu.writeData(adcConfig.ADCSRA, 0xc1)
    lab.advance(cpu.cycles + 128)
  }
  const f = { ...lab.frame(), paused: true }
  expect(f.adcDropped).toBe(128)
  expect(conversion(f, 1)).toBeUndefined()
  expect(conversion(f, 129)).toBe(f.adc[0])
  expect(conversion(f, 513)).toBe(conversion(f))
  expect(adcCsv(f).split('\r\n')[1]).toMatch(/^129,A0,.*5,2\.5,512,0$/)
  const data = JSON.parse(capture(f, 'uno', ''))
  expect(data.adcMeta.dropped).toBe(128)
  expect(data.gap).toBe(true)
  expect(data.signalGap).toBe(false)
  expect(data.serialMeta.dropped).toBe(0)
  const s = f.adc[0]
  if (!('ready' in s)) throw Error('Expected an AVR conversion')
  const rolling = adcMarker(f, s, 0.001)!
  expect(rolling.ready - rolling.hold).toBe(s.ready - s.cycle)
  expect(adcMarker(f, s, 0.001, true)?.hold).toBe(s.cycle)
  const changed = { ...sample(s.cycle, 0, 0), values: { A0: 1.25 } }
  expect(adcMarker({ ...f, trace: [...f.trace, changed] }, s, 1)).toBeUndefined()
  expect(adcMarker({ ...f, trace: [sample(s.cycle + 1, 0, 0)] }, s, 1, true)).toBeUndefined()
})

test('one RC step leaves the remaining four milliseconds unrecorded, including in the export', () => {
  const lab = new Lab(example('rc'), readFileSync('fixtures/firmware/ReadA0.hex', 'utf8'))
  lab.advance(16000)
  const frame = lab.frame()
  const window = windowAt(frame.cycle, 80000, true)
  const probes = [{ pin: 'A0', reference: 'GND' }]
  const data = series(frame.trace, window, probes[0])
  expect(readAt(data, window, 16000)).toBeCloseTo(3.151444, 6)
  expect(readAt(data, window, 32000)).toBeUndefined()
  expect(signal(data, window, 50, 5)).toMatch(/H200\.000$/)
  const json = JSON.parse(capture(frame, 'uno', 'rc', { window, probes, cursors: [16000] }))
  expect(json.scope).toMatchObject({ probes, endPs: '1000000000', cursorPs: ['1000000000'] })
  const [s] = json.adc
  expect(json.adcMeta.dropped).toBe(0)
  expect(readAt(data, window, s.cycle)).toBe(s.voltage)
  expect(readAt(data, window, s.ready)).toBeCloseTo(5 * (1 - Math.exp(-s.ready / 16000)), 1)
  expect(adcNote(s)).toContain('0.917587 V → 187')
})

test('both trigger directions stop on real Timer1 edges and the meter resolves PWM and its DC endpoints', () => {
  const hex = readFileSync('fixtures/firmware/Dial.hex', 'utf8')
  const probe = { pin: 'D9', reference: 'GND' }
  for (const position of [0, 25, 50, 75, 100]) {
    const c = example('pwm')
    c.parts.find((p) => p.kind === 'pot')!.setting = position
    const lab = new Lab(c, hex)
    lab.advance(1600000)
    const window = windowAt(lab.cpu.cycles, 160000)
    const { pulse, edges } = measure(series(lab.trace, window, probe), window)
    if (position === 0 || position === 100) {
      expect(edges).toBe(0)
      expect(pulse).toBeUndefined()
      continue
    }
    // One phase-correct PWM cycle spans 510 timer counts at /64.
    // GPIO callbacks land on instruction boundaries, a few CPU ticks apart.
    expect(Math.abs(pulse!.next - pulse!.rise - 510 * 64)).toBeLessThan(5)
    expect(Math.abs(pulse!.fall - pulse!.rise - (position / 25) * 8192)).toBeLessThan(5)
    for (const edge of ['rising', 'falling'] as const) {
      expect(lab.advance(lab.cpu.cycles + 40000, { pin: 'D9', edge })).toBe(true)
      expect(lab.reading.logic.D9).toBe(edge === 'rising' ? 1 : 0)
      expect(lab.cpu.cycles).toBe(lab.trace.at(-1)?.cycle)
    }
  }
})
