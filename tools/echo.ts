// Build build/ref with simavr as described in evidence/README.md.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { parseHex } from '../packages/board-uno/hex'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/Echo.hex', 'utf8')
const { bytes, size } = parseHex(hex)
const flash = bytes.subarray(0, size)
console.log('Echo flash', size, 'bytes', createHash('sha256').update(flash).digest('hex'))
for (const text of ['hello\r\n', 'héllo\r\n', ''.padEnd(4000, 'abcdefghijklmnopqrstuvwxyz')]) {
  const packet = Buffer.from(text)
  const native = spawnSync('build/ref', ['fixtures/firmware/Echo.elf', '--echo'], {
    input: packet,
    encoding: 'utf8',
    timeout: 15000,
  })
  if (native.error) throw native.error
  assert.equal(native.status, 0, `simavr failed for ${packet.length} bytes: ${native.stderr}`)
  assert.ok(readFileSync('build/native.flash').equals(flash), 'ELF and HEX must load identical flash')
  const reference = Array.from(native.stdout.matchAll(/^(\d+) UART (\d+)/gm), (m) => ({
    cycle: Number(m[1]),
    byte: Number(m[2]),
  }))
  const lab = new Lab(example('serial'), hex)
  lab.advance(16000)
  assert.equal(lab.send(text), undefined)
  lab.advance(16000 + (packet.length + 10) * 20000)
  for (const [engine, events] of [
    ['simavr', reference],
    ['AVR8js', lab.serial],
  ] as const) {
    const output = Buffer.from(events.map((e) => e.byte))
    const cycles = events.map((e) => e.cycle)
    console.log(engine, output.length, 'bytes; first/last TX ticks', cycles[0], cycles.at(-1))
    assert.equal(output.length, packet.length)
    assert.ok(
      output.equals(packet),
      `${engine} differs at byte ${packet.findIndex((b, i) => b !== output[i]) + 1}`,
    )
  }
}
