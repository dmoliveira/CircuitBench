// Independent DC reference: do not derive the SPICE netlist from the
// simulator's topology. An open switch removes that arm completely.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { example } from '../packages/topology/examples'
import { Lab } from '../packages/runtime'

const lab = new Lab(example('switches'), readFileSync('fixtures/firmware/ReadA0.hex', 'utf8'))
console.log('DS1_mask ngspice_V CircuitBench_V abs_error_V serial_ADC')
for (const mask of [0, 1, 2, 3]) {
  const input = [
    'Lab 18: DIP resistor divider',
    'Vcc vcc 0 5',
    'R3 a0 0 10k',
    ...(mask & 1 ? ['Rsw1 vcc a 0.1', 'R1 a a0 20k'] : []),
    ...(mask & 2 ? ['Rsw2 vcc b 0.1', 'R2 b a0 10k'] : []),
    '.control',
    'set numdgt=14',
    'op',
    'print v(a0)',
    'quit',
    '.endc',
    '.end',
    '',
  ].join('\n')
  const out = execFileSync('ngspice', ['-b', '-n'], { input, encoding: 'utf8', timeout: 4000 })
  const expected = Number(out.match(/v\(a0\)\s*=\s*(\S+)/i)?.[1])
  lab.set('DS1', mask)
  lab.advance(lab.cpu.cycles + 960000)
  const measured = lab.reading.volts.A0
  assert.ok(measured !== null)
  const error = Math.abs(expected - measured)
  assert.ok(error < 1e-9, `Mask ${mask}: expected ${expected} V, saw ${measured} V`)
  const text = String.fromCharCode(...lab.serial.map((b) => b.byte))
  const last = text.trim().split(/\s+/).at(-1)
  assert.equal(last, String(Math.floor((1024 * expected) / 5)))
  console.log(mask, expected.toFixed(8), measured.toFixed(8), error.toExponential(3), last)
}
