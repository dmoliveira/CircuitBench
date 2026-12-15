// F04: compare the *first* ReadA0 conversion after reset at each DC level.
// The two engines load the same sketch but implement different quantisers.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { adcConfig } from 'avr8js'
import { Uno } from '../packages/board-uno'
import { parseHex } from '../packages/board-uno/hex'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/ReadA0.hex', 'utf8')
const { bytes, size } = parseHex(hex)
const native = spawnSync('build/adc-ref', ['fixtures/firmware/ReadA0.elf'], {
  encoding: 'utf8',
  timeout: 20000,
})
if (native.error) throw native.error
assert.equal(native.status, 0, native.stderr)
const flash = readFileSync('build/adc.flash')
assert.ok(flash.equals(bytes.subarray(0, size)), 'ELF and HEX must load identical flash')
console.log('ReadA0 flash', flash.length, 'bytes', createHash('sha256').update(flash).digest('hex'))
const reference = Array.from(native.stdout.matchAll(/^ADC (\d+) (\d+) (\d+)$/gm), (m) => ({
  mv: +m[1],
  code: +m[2],
  tick: +m[3],
}))
assert.equal(reference.length, 5001)

// A 5 kΩ unloaded divider gives exactly one nominal millivolt per ohm
// in its lower leg. The endpoints are direct wires, not zero-ohm parts.
function fixture(mv: number) {
  const c = example('divider')
  if (mv === 0 || mv === 5000) {
    c.parts = []
    c.wires = [{ id: 'W1', pins: ['A0', mv ? '5V' : 'GND'], colour: '#54bdec' }]
  } else {
    c.parts[0].value = 5000 - mv
    c.parts[1].value = mv
  }
  return c
}

const raw = ['millivolts,circuitbench,simavr']
const edges = ['code,circuitbench_first_mV,simavr_first_mV']
let errors = 0,
  difference = 0
const first: number[] = [],
  nativeFirst: number[] = []
for (const [mv, ref] of reference.entries()) {
  assert.equal(mv, ref.mv)
  const lab = new Lab(fixture(mv), hex)
  lab.advance(16000)
  assert.ok(lab.cpu instanceof Uno)
  const registers = lab.cpu.cpu.data
  assert.equal(registers[adcConfig.ADMUX], 0x40, 'Expected right-adjusted ADC0 and AVCC')
  assert.ok(lab.serial.length, 'Sketch must have started printing')
  const code = registers[adcConfig.ADCL] | (registers[adcConfig.ADCH] << 8)
  const voltage = lab.reading.volts.A0
  assert.ok(voltage !== null)
  const [sample] = lab.cpu.adc.conversions
  assert.equal(sample.voltage, voltage)
  assert.equal(sample.code, code)
  assert.equal(sample.reference, 5)
  difference = Math.max(difference, Math.abs(voltage - mv / 1000))
  assert.equal(code, Math.min(1023, Math.floor((mv * 1024) / 5000)), `CircuitBench at ${mv} mV`)
  assert.equal(ref.code, Math.floor((mv * 1023) / 5000), `simavr at ${mv} mV`)
  assert.ok(code === ref.code || code === ref.code + 1)
  if (code !== ref.code) errors++
  // Each measurement must repeat the prior code or enter the next bin.
  for (const [starts, value] of [
    [first, code],
    [nativeFirst, ref.code],
  ] as const) {
    if (value === starts.length) starts.push(mv)
    else assert.equal(value, starts.length - 1, `Missing or decreasing code at ${mv} mV`)
  }
  raw.push([mv, code, ref.code].join(','))
  if (mv % 625 === 0 || [4, 5, 2499, 2501, 4995, 4996].includes(mv)) {
    lab.advance(120000)
    assert.equal(String.fromCharCode(...lab.serial.map((e) => e.byte)), `${code}\r\n`)
  }
}
assert.ok(difference < 1e-12)
assert.equal(first.length, 1024)
assert.equal(nativeFirst.length, 1024)
for (const [code, mv] of first.entries()) edges.push([code, mv, nativeFirst[code]].join(','))
writeFileSync('build/adc-ramp.csv', raw.join('\n') + '\n')
writeFileSync('evidence/adc-thresholds.csv', edges.join('\n') + '\n')
console.log('5001 DC levels, 1024 codes in order in both engines;', errors, 'differ by one')
console.log(
  'Largest voltage difference',
  difference,
  'V; simavr acquisition ticks',
  new Set(reference.map((r) => r.tick)),
)
console.log([edges[0], edges[2], edges[513], edges.at(-1)].join('\n'))
