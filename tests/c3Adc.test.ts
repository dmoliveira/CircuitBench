import { expect, test } from 'vitest'
import { dialSource } from '../packages/board-c3'
import { rawCode } from '../packages/board-c3/adc'
import { dialSketches } from '../packages/board-c3/examples'
import { capture } from '../packages/instruments'
import { adcCsv, adcMarker, conversion, freshConversion } from '../packages/instruments/adc'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const dial = () => example('pot', 'c3')
const sampleOnly = 'void setup() {} void loop() { analogRead(0); }'

test.each(dialSketches)(
  '$name keeps voltage distinct from a remembered digital level',
  ({ source, name }) => {
    const lab = new Lab(dial(), source)
    const lines: string[] = []
    for (const setting of [0, 50, 100, 50]) {
      lab.set('RV1', setting)
      lab.advance(lab.cpu.cycles + 12 * 16000)
      const text = String.fromCharCode(...lab.serial.map((e) => e.byte))
      lines.push(text.trim().split('\r\n').at(-1)!)
    }
    expect(lab.frame().adc.at(-1)).toMatchObject({ voltage: 1.65, code: 2703 })
    expect(lines).toEqual(
      name === 'Raw and bit'
        ? ['0', '0', '1', '1']
        : name === 'Sample only'
          ? ['', '', '', '']
          : ['0', '2703', '4095', '2703'],
    )
  },
)

test('each C3 transition separates adjacent raw codes; both ends clip', () => {
  const failures = []
  for (let n = 1; n < 4096; n++) {
    const edge = (n * 2.5) / 4096
    if (rawCode(edge - 1e-9) !== n - 1 || rawCode(edge) !== n) failures.push(n)
  }
  expect(failures).toEqual([])
  expect([-0.1, 0, 1.25, 2.5, 3.3].map(rawCode)).toEqual([0, 0, 2048, 4095, 4095])
})

test('the C3 reads the solved IO0 voltage even inside the digital X band', () => {
  const lab = new Lab(dial(), sampleOnly)
  const codes: number[] = []
  for (let w = 0; w <= 100; w++) {
    lab.set('RV1', w)
    lab.advance(lab.cpu.cycles + 160)
    const sample = freshConversion(lab.frame(), 'IO0')!
    const bottom = Math.max(1, 100 * w)
    const volts = (3.3 * bottom) / (bottom + Math.max(1, 100 * (100 - w)))
    expect(sample.voltage).toBeCloseTo(volts, 12)
    expect(sample.code).toBe(Math.min(4095, Math.floor((volts * 4096) / 2.5)))
    if (w === 50) {
      expect(lab.reading.logic.IO0).toBe('X')
      expect(lab.reading.faults).toEqual([])
      expect(lab.reading.diagnostics[0].advisory).toContain('0.825 V and 2.475 V')
    }
    codes.push(sample.code)
  }
  expect(codes).toEqual([...codes].sort((a, b) => a - b))
  expect([0, 25, 50, 75, 76, 100].map((w) => codes[w])).toEqual([0, 1351, 2703, 4055, 4095, 4095])
  expect(lab.serial).toEqual([])
})

test('a paused change follows the sample at that tick, including after replay with different slices', () => {
  const lab = new Lab(dial(), dialSource)
  lab.advance(319)
  expect(lab.frame().adc).toHaveLength(0)
  lab.set('RV1', 75)
  lab.advance(320)
  const s = lab.frame().adc[0]
  expect(s).toEqual({ pin: 'IO0', voltage: 2.475, cycle: 320, code: 4055 })
  expect(adcMarker(lab.frame(true), s, 1)?.hold).toBe(320)
  lab.set('RV1', 76)
  lab.set('RV1', 100)
  expect(freshConversion(lab.frame())).toBeUndefined()
  expect(adcMarker(lab.frame(true), s, 1)).toBeUndefined()
  lab.advance(176000)
  expect(freshConversion(lab.frame())).toMatchObject({ code: 4095, cycle: 170080 })
  expect(String.fromCharCode(...lab.serial.map((b) => b.byte))).toBe('4055\r\n4095\r\n')
  expect([...new Set(lab.serial.map((b) => b.cycle))]).toEqual([320, 170080])
  const replay = new Lab(dial(), dialSource)
  replay.events = lab.log.slice()
  for (const until of [305, 320, 170079, 176000]) replay.advance(until)
  expect(replay.frame().adc).toEqual(lab.frame().adc)
  expect(replay.trace).toEqual(lab.trace)
  expect(replay.serial).toEqual(lab.serial)
})

test('IO0 loss, repair and history eviction stay explicit in the C3 exports', () => {
  const c = dial()
  const open = { ...c, wires: c.wires.slice(0, 2) }
  const lab = new Lab(open, sampleOnly)
  lab.advance(160)
  expect(lab.frame().adc[0]).toMatchObject({ voltage: null, code: 0 })
  lab.edit(c)
  lab.advance(320)
  expect(lab.frame().reading.faults).toEqual([])
  lab.edit(open)
  lab.advance(480)
  expect(lab.frame().reading.diagnostics[0]).toMatchObject({ code: 'ADC_FLOATING', sampleTick: 480 })
  expect(adcCsv(lab.frame())).toContain('3,IO0,480,12,ADC_ATTEN_DB_11,2.5,,2703,1,\r\n')
  lab.edit(c)
  lab.advance(513 * 160)
  const f = lab.frame()
  expect(f.reading.faults).toEqual([])
  expect(f.adcDropped).toBe(128)
  expect(conversion(f, 1)).toBeUndefined()
  expect(conversion(f, 129)?.cycle).toBe(129 * 160)
  const trace = JSON.parse(capture(f, 'c3', 'f'.repeat(64)))
  expect(trace).toMatchObject({
    engineVersion: '2',
    gap: true,
    signalGap: false,
    adcMeta: { channel: 'ADC1_CH0', fullScale: 2.5, bits: 12, calibrated: false, dropped: 128 },
  })
  expect(trace.adc[0]).toEqual({ pin: 'IO0', cycle: 129 * 160, code: 2703, voltage: 1.65 })
})
