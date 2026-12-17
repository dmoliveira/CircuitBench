// Compare the measured C3 wires with libsigrokdecode. No byte, select
// boundary or sample time is passed to the external decoder.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { spiSource } from '../packages/board-c3'
import { decodeSpi, teachingSpi } from '../packages/instruments/spi'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

// Alternative controller: a sketch made only of the original GPIO calls.
// Unlike SPI-1, each data write occupies a separate tick from the clock.
function gpio(mode: number, lsb: boolean) {
  const idle = mode >> 1
  const late = mode & 1
  const calls: string[] = []
  const set = (pin: number, value: number) => calls.push(`digitalWrite(${pin},${value});`)
  set(4, idle)
  set(7, 0)
  for (const data of [0xa6, 0x3d, 0])
    for (let i = 0; i < 8; i++) {
      if (late) set(4, 1 - idle)
      set(6, (data >> (lsb ? i : 7 - i)) & 1)
      set(4, late ? idle : 1 - idle)
      if (!late) set(4, idle)
    }
  set(7, 1)
  return `void setup(){pinMode(7,OUTPUT);digitalWrite(7,HIGH);pinMode(4,OUTPUT);pinMode(5,INPUT);pinMode(6,OUTPUT);}
    void loop(){${calls.join('')}delay(10);}`
}

function compareLeads(source: string, lsb: boolean, mode: number) {
  const c = example('shift', 'c3')
  c.parts[1].setting = mode
  const config = { ...teachingSpi, mode, lsb }
  const alternate = gpio(mode, lsb)
  return [undefined, ...c.wires].map((open) => {
    const wiring = { ...c, wires: c.wires.filter((w) => w !== open) }
    const run = (sketch: string) => {
      const lab = new Lab(wiring, sketch)
      lab.advance(16000)
      const f = lab.frame(true)
      const [t] = decodeSpi(f.trace, config).transfers
      const pairs = t.words.map((w) => [w.mosi, w.miso])
      return { pairs, chip: f.registers!.U1 }
    }
    const spi = run(source)
    const slow = run(alternate)
    assert.deepEqual(spi.pairs, slow.pairs)
    if (open?.id === 'W10' && mode === 1 && !lsb) {
      assert.equal(spi.chip.mode, 0)
      assert.ok(spi.pairs.every(([, rx]) => rx === null))
      assert.equal(slow.chip.register, 0x80)
      assert.equal(spi.chip.register, 0)
    } else assert.deepEqual(spi.chip, slow.chip)
    return { open: open?.id ?? null, pairs: spi.pairs, shiftedBits: spi.chip.bits }
  })
}

const records = []
for (const hz of [50000, 100000, 200000])
  for (const lsb of [false, true])
    for (let mode = 0; mode < 4; mode++) {
      const source = spiSource
        .replace('100000', String(hz))
        .replace('MSBFIRST', lsb ? 'LSBFIRST' : 'MSBFIRST')
        .replace('SPI_MODE0', `SPI_MODE${mode}`)
      const c = example('shift', 'c3')
      c.parts[1].setting = mode
      const lab = new Lab(c, source)
      lab.advance(16000)
      const f = lab.frame(true)
      const config = { ...teachingSpi, mode, lsb }
      const { transfers } = decodeSpi(f.trace, config)
      assert.equal(transfers.length, 1)
      const [transfer] = transfers
      const ticks = transfer.words.flatMap((w) => w.samples.map((s) => s.cycle))
      const words = transfer.words.map((w) => [w.mosi, w.miso])
      const reply = [lsb ? 0x69 : 0x96, 0xa6, 0x3d]
      assert.deepEqual(
        words,
        [0xa6, 0x3d, 0x00].map((tx, i) => [tx, reply[i]]),
      )
      assert.deepEqual(
        f.serial.map((e) => e.byte),
        reply,
      )
      assert.deepEqual(f.reading.diagnostics, [])
      assert.equal(f.registers?.U1.bits, 24)
      assert.equal(f.registers?.U1.output, 'Z')
      const rows = f.trace.map(({ cycle, bits }) => [cycle, bits.IO4, bits.IO5, bits.IO6, bits.IO7])
      const definite = (r: (typeof rows)[number]) => r.every((v) => typeof v === 'number')
      const levels = rows.slice(rows.findIndex(definite))
      assert.ok(levels.every(definite) && levels[0][4] === 1)
      const edges = levels.filter((r, i) => i && r[4] === 0 && levels[i - 1][1] !== r[1])
      assert.equal(edges.length, 48)
      for (const [i, row] of edges.entries()) {
        const index = Math.floor(i / 16)
        const half = 8000000 / hz
        const start = 960 + index * (16 * half + 1600)
        assert.equal(row[0], start + ((i % 16) + 1) * half)
        assert.equal(row[1], 1 - ((i % 2) ^ (mode >> 1)))
        if (i % 16 === 15) assert.equal(f.serial[index].cycle, row[0])
      }
      const shifted = decodeSpi(f.trace, { ...config, mode: mode ^ 1 }).transfers[0]
      assert.ok(shifted.words.every((w) => w.miso === null && w.warning?.includes('CPHA')))
      const reversed = decodeSpi(f.trace, { ...config, lsb: !lsb }).transfers[0]
      assert.deepEqual(
        reversed.words.map((w) => w.mosi),
        [0x65, 0xbc, 0],
      )
      assert.deepEqual(
        reversed.words.map((w) => w.miso),
        [lsb ? 0x96 : 0x69, 0x65, 0xbc],
      )
      records.push({
        model: f.spi?.model,
        sourceSha256: createHash('sha256').update(source).digest('hex'),
        hz,
        mode,
        lsb,
        levels,
        serial: f.serial,
        observed: { select: [transfer.start, transfer.end], ticks, words },
        gpioComparison: hz === 100000 ? compareLeads(source, lsb, mode) : undefined,
      })
    }

const decoded = JSON.parse(
  execFileSync('python3', ['tools/sigrok-spi.py'], {
    input: JSON.stringify(records.map(({ mode, lsb, levels }) => ({ mode, lsb, levels }))),
    encoding: 'utf8',
    timeout: 9000,
  }),
)
assert.deepEqual(
  decoded,
  records.map((r) => r.observed),
)
writeFileSync(
  'evidence/c3-spi.jsonl',
  records.map((record, i) => JSON.stringify({ ...record, sigrok: decoded[i] })).join('\n') + '\n',
)
console.log(
  `${records.length} transfers · ${records.length * 48} clock edges · ${records.length * 24} matching sample ticks · ${records.length * 3} matching word pairs`,
)
console.log(records.flatMap((r) => r.gpioComparison ?? []).length, 'GPIO comparisons')
