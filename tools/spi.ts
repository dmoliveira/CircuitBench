// Each test starts from power-on. Share the measured digital wires with
// sigrok, but no inferred select boundaries, sample edges or word values.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseHex } from '../packages/board-uno/hex'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'
import { decodeSpi, unoSpi } from '../packages/instruments/spi'

const hex = readFileSync('fixtures/firmware/ShiftLab.hex', 'utf8')
const { bytes, size } = parseHex(hex)
const digest = createHash('sha256').update(bytes.subarray(0, size)).digest('hex')
const inputs = []
const records = []
for (const lsb of [false, true])
  for (let mode = 0; mode <= 3; mode++) {
    const c = example('shift')
    c.parts[1].setting = mode
    c.parts[2].setting = Number(lsb)
    const lab = new Lab(c, hex)
    lab.advance(60000)
    const frame = lab.frame()
    const capture = decodeSpi(frame.trace, { ...unoSpi, mode, lsb })
    assert.equal(capture.transfers.length, 1)
    const transfer = capture.transfers[0]
    assert.equal(transfer.fault, undefined)
    const words = transfer.words.map((w) => [w.mosi, w.miso])
    const ticks = transfer.words.flatMap((w) => w.samples.map((s) => s.cycle))
    assert.deepEqual(words, [
      [0xa6, lsb ? 0x69 : 0x96],
      [0x3d, 0xa6],
      [0, 0x3d],
    ])
    const uart = String.fromCharCode(...frame.serial.map((b) => b.byte))
    assert.equal(uart, `Mode ${mode} ${lsb ? 'LSB RX 69' : 'MSB RX 96'} A6 3D\r\n`)
    assert.equal(frame.registers?.U1.output, 'Z')
    assert.equal(frame.reading.amps.U1, 0)
    assert.deepEqual(frame.reading.faults, [])
    // libsigrokdecode uses two-state input. Drop only the reset prefix
    // before these four digital channels are all driven.
    const levels = frame.trace.map(({ cycle, bits }) => [cycle, bits.D13, bits.D12, bits.D11, bits.D10])
    const definite = (row: (typeof levels)[number]) => row.every((x) => typeof x === 'number')
    const waveform = levels.slice(levels.findIndex(definite))
    assert.ok(waveform.every(definite) && waveform[0][4] === 1)
    const transitions = waveform.filter(
      (row, i) => i > 0 && row[1] !== waveform[i - 1][1] && row[4] === 0,
    )
    assert.equal(transitions.length, 48)
    for (const [i, row] of transitions.entries()) {
      assert.equal(row[1], 1 - ((i & 1) ^ (mode >> 1)))
      if ((i & 1) === (mode & 1)) assert.equal(row[0], ticks[i >> 1])
    }
    inputs.push({ mode, lsb, levels: waveform })
    records.push({
      mode,
      lsb,
      clockHz: 16000000,
      flash: digest,
      uart,
      levels: waveform,
      observed: { select: [transfer.start, transfer.end], words, ticks },
    })
  }
const decoded = JSON.parse(
  execFileSync('python3', ['tools/sigrok-spi.py'], {
    input: JSON.stringify(inputs),
    encoding: 'utf8',
    timeout: 9000,
  }),
)
assert.deepEqual(
  decoded,
  records.map((r) => r.observed),
)
writeFileSync(
  'evidence/spi.jsonl',
  records.map((record, i) => JSON.stringify({ ...record, sigrok: decoded[i] })).join('\n') + '\n',
)
console.log(
  `${size} bytes, ${digest}: ${records.length} transfers, 384 clock edges, 192 matching sample ticks, 24 matching MOSI/MISO pairs`,
)
