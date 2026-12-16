import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { displayReading } from '../packages/electrical/display'
import { greenhouse, glyph, nominalBin, scanCsv } from '../packages/instruments/greenhouse'
import { greenhouseClass } from '../packages/lessons/classroom'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const image = readFileSync('fixtures/firmware/Greenhouse.hex', 'utf8')
function replay(n: number) {
  const { circuit, end, events } = greenhouseClass.experiments[n - 1].build()
  const lab = new Lab(circuit, image)
  lab.events = events.slice()
  lab.advance(end)
  const f = lab.frame()
  const result = greenhouse(f)
  const { scans } = result
  expect(result.skipped).toBe(0)
  expect(scans.length * 2).toEqual(f.adc.length)
  const lines = String.fromCharCode(...f.serial.map((e) => e.byte))
    .trim()
    .split('\r\n')
  expect(lines.map((l) => l.split(' ').slice(0, 3).join(' '))).toEqual(
    scans.map((s) => `A4=${s.light.code} A5=${s.heat.code} ${glyph(s.high)}`),
  )
  const lit = scans.map((s) => glyph(s.lit))
  expect(lit.at(-1)).toBe(displayReading(circuit.parts[0], f.reading).name)
  return { lab, f, scans, lit, lines }
}

test('nominal light bins recover all ten references and the LED point remembers heat between thresholds', () => {
  const sunrise = replay(1)
  expect(sunrise.lit).toEqual(['C', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])
  sunrise.f.log.forEach(({ value }, i) => {
    const s = sunrise.scans[i + 1]
    const [low, high] = nominalBin(s.light)!
    expect(low).toBeLessThanOrEqual(value)
    expect(high).toBeGreaterThan(value)
    expect(s.heat.code).toBe(512)
    expect(s.heat.voltage).toBeCloseTo((5 * 10000.1) / 20000.1, 10)
  })
  const heat = replay(2)
  expect(heat.lit).toEqual(['C', '8', '8', '8.', '8.', '8', '8'])
  expect(heat.scans.map((s) => s.heat.code)).toEqual([589, 589, 610, 620, 589, 567, 589])
  expect(heat.scans[4].amps! - heat.scans[1].amps!).toBeCloseTo(3 / 1035, 11)
  expect(heat.scans.every((s) => s.light.code === 961)).toBe(true)
})

test('opening either return pulls only that input high and a second fault restarts confirmation', () => {
  const lost = replay(3)
  expect(lost.lit).toEqual(['C', '3', 'E', 'E', 'E', 'E'])
  expect(lost.scans.at(-1)?.light).toMatchObject({ code: 1023 })
  expect(lost.f.reading.amps.LDR1).toBeCloseTo(0, 12)
  expect(lost.f.reading.amps.NTC1).toBeGreaterThan(0)
  const interrupted = replay(5)
  expect(interrupted.lit).toEqual(['C', '3', 'E', 'E', 'C', 'E', 'C', '8.'])
  expect(interrupted.lines[5]).toBe('A4=961 A5=1023 E A5')
  expect(nominalBin(interrupted.scans[5].heat)).toBeUndefined()
  const { lab } = interrupted
  lab.set('DS1', 0)
  lab.advance(190 * 16000)
  expect(greenhouse(lab.frame()).scans.at(-1)).toMatchObject({
    light: { code: 1023 },
    heat: { code: 1023 },
    lit: 0x79,
  })
})

test('a missing bar leaves marker times, ADC samples and transmitted bytes unchanged after recovery', () => {
  const reference = replay(4)
  const broken = replay(7)
  expect(reference.lit).toEqual(['C', '3', 'E', 'E', 'C', '8.'])
  expect(broken.lit).toEqual(['C', 'Partial', 'C', 'C', 'C', '0.'])
  expect(broken.f.adc).toEqual(reference.f.adc)
  expect(broken.f.serial).toEqual(reference.f.serial)
  expect(broken.scans.map((s) => s.tick)).toEqual(reference.scans.map((s) => s.tick))
  expect(broken.f.reading.amps.DIS1G).toBe(0)
  expect(broken.f.reading.volts.D5).toBeCloseTo(5, 10)
  expect(broken.f.reading.volts.d14).toBeNull()
  broken.lab.edit(example('greenhouse'))
  expect(greenhouse(broken.lab.frame())).toMatchObject({ scans: [], rewired: true })
  expect(broken.lab.reading.amps.DIS1G).toBeCloseTo(3 / 1035, 11)
})

test('a 7 ms outage misses both holds, a later one between holds affects only A5', () => {
  const { f, scans, lit, lines } = replay(6)
  expect(lit).toEqual(['C', '3', '3', 'E', 'C', '3'])
  const [miss, restored, split] = f.log
  expect(f.trace.find((s) => s.cycle === miss.cycle)?.values.A4).toBeCloseTo(5)
  expect(scans[1].heat.cycle).toBeLessThan(miss.cycle)
  expect(scans[2].light.cycle).toBeGreaterThan(restored.cycle)
  const { light, heat } = scans[3]
  expect(light.cycle).toBeLessThan(split.cycle)
  expect(split.cycle).toBeLessThan(heat.cycle)
  expect(heat.cycle - light.cycle).toBe(1792)
  expect(lines[3]).toBe('A4=512 A5=1023 E A5')
  expect(scanCsv(greenhouse(f))).toContain(
    `${scans[3].tick},7,${light.cycle},${light.voltage},512,0,${heat.cycle},5,1023,0,121,121,`,
  )
})

test('freezing the display at 3 removes the previous C, independent of frame cadence', () => {
  for (const interval of [20, 50, 130]) {
    const { circuit, events, end } = greenhouseClass.experiments[5].build()
    const lab = new Lab(circuit, image)
    lab.events = events
    lab.advance(end - interval * 16000)
    lab.frame(false)
    lab.advance(end)
    const f = lab.frame(true)
    expect(f.brightness).toMatchObject({ DIS1E: 0, DIS1F: 0, DIS1DP: 0 })
    for (const bar of 'ABCDG') expect(f.brightness[`DIS1${bar}`]).toBeGreaterThan(0.98)
    expect(greenhouse(f).scans.map((s) => glyph(s.lit))).toEqual(['C', '3', '3', 'E', 'C', '3'])
  }
})

test('floating samples, unpaired markers, unknown GPIOs and missing segments stay distinguishable', () => {
  const c = example('greenhouse')
  c.wires = c.wires.filter((w) => !w.pins.includes('A4'))
  const lab = new Lab(c, image)
  lab.advance(70000 * 16)
  const f = lab.frame()
  const { scans } = greenhouse(f)
  expect(scans[0].light).toMatchObject({ code: 0, voltage: null })
  expect(nominalBin(scans[0].light)).toBeUndefined()
  expect(scanCsv(greenhouse(f))).toContain(`${scans[0].light.cycle},,0,1,`)
  const edge = f.trace.find((s) => s.cycle === scans[1].tick)!
  edge.bits.D5 = 'X'
  delete edge.values.DIS1B
  const { scans: partial, skipped } = greenhouse({ ...f, adc: f.adc.slice(1) })
  expect(skipped).toBe(1)
  expect(partial).toHaveLength(2)
  expect(partial[0].high).toBeUndefined()
  expect(partial[0].lit).toBeUndefined()
  expect(partial[0].amps).toBeUndefined()
  expect(partial[1].lit).toBe(0x79)
})
