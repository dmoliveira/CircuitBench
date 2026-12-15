import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseHex } from '../packages/board-uno/hex'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'
import { decodeI2c, i2cAck, unoI2c } from '../packages/instruments/i2c'

const hex = readFileSync('fixtures/firmware/ThermoBus.hex', 'utf8')
const { bytes, size } = parseHex(hex)
const flash = createHash('sha256').update(bytes.subarray(0, size)).digest('hex')
const records = []
for (const [name, ambient, dip, strap, remove] of [
  ['room', 25, 0, 0, ''],
  ['cold', -30, 0, 0, ''],
  ['hot', 110, 0, 0, ''],
  ['second address', -20, 1, 1, ''],
  ['read ID', 25, 2, 0, ''],
  ['wrong address', 25, 0, 1, ''],
  ['missing sensor', 25, 0, 0, 'U1'],
  ['missing VCC', 25, 0, 0, 'W7'],
] as const) {
  const c = example('thermometer')
  c.parts[0].setting = ambient
  c.parts[4].setting = dip
  c.parts[5].setting = strap
  c.parts = c.parts.filter((p) => p.id !== remove)
  c.wires = c.wires.filter((w) => w.id !== remove)
  const lab = new Lab(c, hex)
  lab.advance(520000)
  const { trace, serial } = lab.frame()
  const levels = trace.map(({ cycle, bits }) => [cycle, bits.SCL, bits.SDA])
  assert.ok(levels.every((row) => row.every((n) => typeof n === 'number')))
  const { transfers, notice } = decodeI2c(trace, unoI2c)
  assert.equal(notice, undefined)
  assert.equal(transfers.length, 2)
  const uart = String.fromCharCode(...serial.map((b) => b.byte))
  const nack = !!remove || (dip & 1) !== strap
  const address = 0x48 + (dip & 1),
    id = !!(dip & 2)
  const expected = nack ? ['NACK', 'NACK'] : id ? ['ID CB', 'ID CB'] : ['WAIT', `TEMP ${ambient} C`]
  assert.equal(uart, expected.map((s) => `0x${address.toString(16)} ${s}\r\n`).join(''))
  const packets = []
  const ticks = []
  for (const [i, t] of transfers.entries()) {
    assert.equal(t.fault, undefined)
    const data = id ? 0xcb : i === 0 ? 0x80 : ambient & 255
    const write = address * 2
    assert.deepEqual(
      t.words.map((w) => w.raw),
      nack ? [write] : [write, Number(id), write + 1, data],
    )
    assert.deepEqual(
      t.words.map((w) => w.ack),
      nack ? [false] : [true, true, true, false],
    )
    for (const w of t.words) {
      const addressByte = w.start != null
      if (addressByte) packets.push([w.start, w.start === t.start ? 'START' : 'START REPEAT', null])
      packets.push([
        w.samples[0].cycle,
        `${addressByte ? 'ADDRESS' : 'DATA'} ${w.read ? 'READ' : 'WRITE'}`,
        addressByte ? w.address : w.raw,
      ])
      packets.push([w.samples[8].cycle, i2cAck(w), null])
      ticks.push(...w.samples.map((s) => s.cycle))
    }
    packets.push([t.end, 'STOP', null])
  }
  const ninth = trace.find((s) => s.cycle === transfers[0].words[0].samples[8].cycle)!
  assert.equal(ninth.values['I:A4'], 0)
  assert.equal(ninth.bits.SDA, Number(nack))
  assert.ok(Math.abs(ninth.values.A4! - (nack ? 5 : (5 * 25) / 4725)) < 1e-9)
  records.push({
    name,
    ambient,
    dip,
    strap,
    remove,
    clockHz: 16000000,
    flash,
    uart,
    ninth: { tick: ninth.cycle, volts: ninth.values.A4, sinkAmps: ninth.values.U1 ?? null },
    levels,
    observed: { packets, ticks },
  })
}
const reference = JSON.parse(
  execFileSync('python3', ['tools/sigrok-i2c.py'], {
    input: JSON.stringify(records.map((r) => r.levels)),
    encoding: 'utf8',
    timeout: 9000,
  }),
)
assert.deepEqual(
  reference,
  records.map((r) => r.observed),
)
writeFileSync(
  'evidence/i2c.jsonl',
  records.map((r, i) => JSON.stringify({ ...r, sigrok: reference[i] })).join('\n') + '\n',
)
const counts: Record<string, number> = {}
for (const r of records)
  for (const [, kind] of r.observed.packets) counts[kind as string] = (counts[kind as string] ?? 0) + 1
console.log(
  `${size} bytes, ${flash}. Matched ${records.flatMap((r) => r.observed.ticks).length} samples.`,
  counts,
)
