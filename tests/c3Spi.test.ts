import { readFileSync } from 'node:fs'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { spiSource, TeachingC3 } from '../packages/board-c3'
import { capture } from '../packages/instruments'
import { decodeSpi, spiCsv, teachingSpi } from '../packages/instruments/spi'
import { spiComparison } from '../packages/lessons/spi'
import { Lab } from '../packages/runtime'
import { replayEngine } from '../packages/runtime/replay'
import { pack, sha, unpack } from '../packages/schema/project'
import { example } from '../packages/topology/examples'

const circuit = () => example('shift', 'c3')
const serial = (lab: Lab) => lab.serial.map((e) => e.byte)
const edited = (mode: number, lsb: boolean, hz = 100000) =>
  spiSource
    .replace('SPI_MODE0', `SPI_MODE${mode}`)
    .replace('MSBFIRST', lsb ? 'LSBFIRST' : 'MSBFIRST')
    .replace('100000', String(hz))
const cut = (wire: string) => {
  const c = circuit()
  c.wires = c.wires.filter((w) => w.id !== wire)
  return c
}

test('all 24 C3 clock, mode and order settings reproduce the independent decoder captures', async () => {
  const reference = readFileSync('evidence/c3-spi.jsonl', 'utf8').trim().split('\n')
  const settings = new Set<string>()
  for (const line of reference) {
    const { hz, lsb, mode, sourceSha256, sigrok } = JSON.parse(line)
    settings.add(`${hz}/${mode}/${lsb}`)
    const source = edited(mode, lsb, hz)
    expect(await sha(source)).toBe(sourceSha256)
    const c = circuit()
    c.parts[1].setting = mode
    const lab = new Lab(c, source)
    lab.advance(16000)
    const f = lab.frame(true)
    const config = { ...teachingSpi, mode, lsb }
    const { transfers } = decodeSpi(f.trace, config)
    expect(transfers).toHaveLength(1)
    const [t] = transfers
    expect([t.start, t.end]).toEqual(sigrok.select)
    expect(t.words.flatMap((w) => w.samples.map((s) => s.cycle))).toEqual(sigrok.ticks)
    expect(t.words.map((w) => [w.mosi, w.miso])).toEqual(sigrok.words)
    expect(serial(lab)).toEqual([lsb ? 0x69 : 0x96, 0xa6, 0x3d])
    expect(f.spi).toMatchObject({ model: 'SPI-1', frequencyHz: hz, mode, lsb })
    expect(f.registers?.U1).toMatchObject({ bits: 24, selected: false, output: 'Z', mode })
    const { pair } = spiComparison(c, lab.topology, f)
    expect(pair?.clock).toBe(`${hz / 1000} kHz · ${16000000 / hz} ticks/bit`)
    expect(pair?.readings.map((r) => [r.value, r.tick])).toEqual([
      [lsb ? 'MISO 69 A6 3D' : 'MISO 96 A6 3D', t.end],
      [lsb ? 'MISO 96 65 BC' : 'MISO 69 65 BC', t.end],
    ])
    expect(f.reading.diagnostics).toEqual([])
    expect(f.reading.volts.IO5).toBeCloseTo(3.3, 12)
    const low = f.trace.find((s) => s.bits.IO5 === 0)!
    expect(low.values.IO5).toBeCloseTo((3.3 * 25) / 10025, 12)
    expect(low.values.U1).toBeCloseTo(3.3 / 10025, 12)
  }
  expect(settings.size).toBe(24)
})

test('each byte returns on the next exchange, including leading zeroes, for either order', () => {
  for (const lsb of [true, false]) {
    for (let start = 0; start < 256; start += 64) {
      const data = Array.from({ length: 64 }, (_, i) => i + start)
      const image = edited(3, lsb, 200000).replace(
        /  Serial\.write[^]*?(?=  digitalWrite\(7, HIGH\);)/,
        [...data, 0].map((n) => `Serial.write(SPI.transfer(${n}));`).join('\n'),
      )
      const c = circuit()
      c.parts[1].setting = 3
      const lab = new Lab(c, image)
      lab.advance(150000)
      expect(serial(lab)).toEqual([lsb ? 0x69 : 0x96, ...data])
    }
  }
})

test('controller, decoder and target settings are independent, including fault cases', () => {
  const lab = new Lab(circuit(), spiSource)
  lab.advance(16000)
  const reversed = decodeSpi(lab.trace, { ...teachingSpi, lsb: true }).transfers[0]
  expect(reversed.words.map((w) => [w.mosi, w.miso])).toEqual([
    [0x65, 0x69],
    [0xbc, 0x65],
    [0x00, 0xbc],
  ])
  const phase = decodeSpi(lab.trace, { ...teachingSpi, mode: 1 }).transfers[0]
  expect(phase.words.every((w) => w.miso == null && w.warning?.includes('CPHA'))).toBe(true)
  const idle = decodeSpi(lab.trace, { ...teachingSpi, mode: 2 }).transfers[0]
  expect(idle.fault).toContain('CPOL')
  expect(serial(lab)).toEqual([0x96, 0xa6, 0x3d])

  const wrong = new Lab(circuit(), edited(1, false))
  wrong.advance(16000)
  const f = wrong.frame(true)
  expect(f.reading.diagnostics[0]).toMatchObject({ code: 'SPI_SAMPLE', sampleTick: 1120 })
  expect(f.reading.diagnostics[0].message).toContain('CPHA')
  expect(f.spi?.last?.changedMask).toBeGreaterThan(0)
  // With no clock at U1, the controller sees the 10 kΩ pull-up throughout.
  const missing = new Lab(cut('W1'), spiSource)
  missing.advance(16000)
  expect(serial(missing)).toEqual([255, 255, 255])
  expect(missing.frame().registers?.U1).toMatchObject({ bits: 0, output: 'Z' })
  expect(missing.reading.faults.join()).toContain('Clock is floating')
})

test('an open W4 gives a real chip reply at e18, unknown IO5 bits and explicit held zeros', () => {
  const lab = new Lab(cut('W4'), spiSource)
  lab.advance(16000)
  const f = lab.frame(true)
  expect(serial(lab)).toEqual([0, 0, 0])
  expect(f.spi?.last).toMatchObject({ heldMask: 255, changedMask: 0 })
  expect(f.reading.diagnostics[0]).toMatchObject({ code: 'SPI_SAMPLE', sampleTick: 1040 })
  expect(f.reading.diagnostics[0].message).toContain('held bit (0)')
  const pad = decodeSpi(f.trace, teachingSpi)
  expect(spiCsv(teachingSpi, pad)).toContain('1040,1,Z,A6,??,Floating')
  expect(pad.transfers[0].words.map((w) => w.miso)).toEqual([null, null, null])
  const chip = decodeSpi(f.trace, { ...teachingSpi, miso: 'e18' })
  expect(chip.transfers[0].words.map((w) => w.miso)).toEqual([0x96, 0xa6, 0x3d])
})

test('a paused rewire on a sample tick invalidates the partial word until the next selection', () => {
  const lab = new Lab(circuit(), spiSource)
  lab.advance(1200)
  lab.edit(cut('W4'))
  lab.edit(circuit())
  lab.advance(190000)
  const [broken, good] = decodeSpi(lab.trace, teachingSpi).transfers
  expect(broken.fault).toContain('Wiring changed')
  expect(broken.words).toEqual([])
  expect(good.words.map((w) => w.miso)).toEqual([0x96, 0xa6, 0x3d])
  expect(lab.replayIssue).toBe('rewired')
})

test('the bit-order guide never substitutes earlier samples, fallback bits or a pull-up for a reply', () => {
  const c = circuit()
  const lab = new Lab(c, spiSource)
  const read = () => spiComparison(lab.c, lab.topology, lab.frame(true))
  lab.advance(16000)
  expect(read().pair).toBeDefined()
  expect(spiComparison(c, lab.topology, lab.frame(false)).pair).toBeUndefined()
  lab.contact('DS1', 1)
  expect(read().reason).toContain('after the change')
  lab.advance(170960)
  expect(read().reason).toContain('Still selected')
  lab.advance(190000)
  expect(read().reason).toContain('U1 straps read mode 1')
  expect(read().pair).toBeUndefined()
  lab.contact('DS1', 1)
  lab.edit(cut('W1'))
  lab.advance(360000)
  expect(read()).toMatchObject({ pad: 'FF FF FF', reason: expect.stringContaining('Connect SCK') })
  expect(read().pair).toBeUndefined()
  lab.edit(cut('W4'))
  lab.advance(530000)
  expect(read()).toMatchObject({ pad: '?? ?? ??', chip: { pin: 'e18', data: '96 A6 3D' } })
  expect(read().pair).toBeUndefined()
  lab.edit(c)
  expect(read().pair).toBeUndefined()
  lab.advance(700000)
  expect(read().pair?.readings[0].value).toBe('MISO 96 A6 3D')
  const f = lab.frame(true)
  const start = read().start!
  f.trace = f.trace.filter((row) => row.cycle > start)
  expect(spiComparison(c, lab.topology, f).pair).toBeUndefined()
})

test('step boundaries, a trigger and two switches on the same tick replay without moving a sample', async () => {
  const c = circuit()
  const lab = new Lab(c, spiSource)
  expect(lab.advance(16000, { pin: 'IO4', edge: 'rising' })).toBe(true)
  expect(lab.cpu.cycles).toBe(1040)
  lab.contact('DS1', 1)
  lab.contact('DS1', 2)
  expect(lab.frame().registers?.U1).toMatchObject({ mode: 0, bits: 1 })
  lab.advance(2239)
  expect(lab.frame().spi?.active).toEqual({ startTick: 960, edges: 15 })
  expect(serial(lab)).toEqual([])
  lab.advance(2240)
  expect(lab.serial).toEqual([{ cycle: 2240, byte: 150 }])
  for (let tick = 2241; tick < 190000; tick += 317) lab.advance(tick)
  lab.advance(190000)
  expect(serial(lab)).toEqual([0x96, 0xa6, 0x3d, 255, 255, 255])
  const saved = await pack({
    schema: 2,
    key: 'shift',
    lesson: 32,
    circuit: c,
    source: '// working draft',
    image: spiSource,
    end: lab.cpu.cycles,
    events: lab.log,
  })
  const files = unzipSync(saved)
  const lock = JSON.parse(strFromU8(files['part-lock.json']))
  expect(lock.execution).toMatchObject({ engineVersion: '2', spi: 'SPI-1', print: 'Print-1' })
  const p = await unpack(saved)
  const other = new Lab(p.circuit, p.image)
  other.events = p.events.slice()
  other.advance(p.end)
  const trace = capture(other.frame(true), 'c3', lock.image)
  expect(trace).toEqual(capture(lab.frame(true), 'c3', lock.image))
  expect(JSON.parse(trace).spi).toMatchObject({ model: 'SPI-1', pins: { clock: 'IO4', miso: 'IO5' } })
  for (const execution of [
    { ...lock.execution, spi: 'SPI-2' },
    { ...lock.execution, spi: undefined },
    undefined,
  ]) {
    files['part-lock.json'] = strToU8(JSON.stringify({ ...lock, execution }))
    await expect(unpack(zipSync(files))).rejects.toThrow('Incompatible replay')
  }
})

test('bare transfers and nested decimal prints use the same electrical shift path', () => {
  const image = spiSource
    .replace('Serial.write', 'Serial.print')
    .replace('Serial.write', 'Serial.println')
    .replace('Serial.write(SPI.transfer(0x00))', 'SPI.transfer(0)')
  const lab = new Lab(circuit(), image)
  lab.advance(32000)
  expect(Buffer.from(serial(lab)).toString()).toBe('150166\r\n')
  expect(lab.frame().spi?.last?.rx).toBe(0x3d)
  const bare = spiSource
    .replace('Serial.begin(115200);', '')
    .replaceAll(/Serial\.write\((SPI[^;]+)\);/g, '$1;')
  const other = new Lab(circuit(), bare)
  other.advance(16000)
  expect(other.serial).toEqual([])
  expect(decodeSpi(other.trace, teachingSpi).transfers[0].words.map((w) => w.miso)).toEqual([
    150, 166, 61,
  ])
  expect(replayEngine({ circuit: circuit(), image: bare })).not.toHaveProperty('print')
  const text = 'void setup(){Serial.println("SPI.begin(4, 5, 6, 7);");}void loop(){delay(5);}'
  expect(replayEngine({ circuit: circuit(), image: text })).not.toHaveProperty('spi')
})

test.each([
  ['4, 5, 6, 7', '4, 6, 5, 7', 'SCK, MISO, MOSI, CS'],
  ['SPI.begin(4, 5, 6, 7);', '', 'in setup() first'],
  ['digitalWrite(7, HIGH);', '', 'before SPI.begin'],
  ['pinMode(7, OUTPUT)', 'pinMode(5, INPUT)', 'controls these pins'],
  ['pinMode(7, OUTPUT)', 'ledcAttach(4, 1000, 8)', 'both need IO4'],
  ['100000, MSBFIRST', '1000000, MSBFIRST', '200000 Hz'],
  ['100000, MSBFIRST', '100000, REVERSED', 'LSBFIRST'],
  ['SPI_MODE0', 'SPI_MODE4', 'mode 0–3'],
  ['digitalWrite(7, LOW);', '', 'IO7 LOW before SPI.transfer'],
  ['digitalWrite(7, LOW);', 'digitalWrite(7, digitalRead(5));', 'transfer bytes'],
  ['0xA6', '256', 'one byte'],
  ['0xA6', '0x100', 'one byte'],
  ['0xA6', '010', 'one byte'],
  ['0xA6', '-1', 'one byte'],
  ['0xA6', '0, 1', 'one byte'],
  ['Serial.begin(115200);', '', 'before printing an SPI reply'],
  ['SPI.endTransaction();', '', 'same block'],
  ['SPI.endTransaction();', 'digitalWrite(7, LOW);', 'transfer bytes'],
  ['#include <SPI.h>', '#include <Other.h>', 'Expected void setup'],
])('reject malformed SPI statement %s → %s before any output', (from, to, message) => {
  const bytes: number[] = []
  const image = spiSource.replace(from, to).replaceAll('\n', '\r\n')
  expect(() => new TeachingC3(image, (_, b) => bytes.push(b))).toThrow(message)
  expect(bytes).toEqual([])
})
