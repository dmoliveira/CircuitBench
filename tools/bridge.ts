// Independent bridge netlists. In the resistance test the power supply
// is physically absent; grounding the low probe chooses the reference.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { example } from '../packages/topology/examples'
import { resistance } from '../packages/electrical'
import { bridgeModel, bridgePath, bridgeReading } from '../packages/lessons/bridge'
import { Lab } from '../packages/runtime'

function reference(closed: boolean, load: number, powered: boolean) {
  const b = powered ? 'b' : '0'
  const low = powered ? '0' : 'lo'
  const input = [
    'Lab 20: bridge',
    powered ? 'V1 hi 0 5' : 'Itest 0 a 1',
    'R1 hi a 1k',
    `R2 a ${low} 1k`,
    `R3 hi ${b} 1k`,
    `R4 ${b} ${low} 1k`,
    ...(Number.isFinite(load) ? [`R5 a ${b} ${load}`] : []),
    ...(closed ? [`R6 c ${low} 1k`, `Rsw ${b} c 0.1`] : []),
    '.control',
    'set numdgt=14',
    'op',
    'print v(a)',
    ...(powered ? ['print v(b)'] : []),
    ...(powered && Number.isFinite(load) ? ['print @r5[i]'] : []),
    'quit',
    '.endc',
    '.end',
    '',
  ].join('\n')
  const text = execFileSync('ngspice', ['-b', '-n'], { input, encoding: 'utf8', timeout: 4000 })
  return [...text.matchAll(/^(?:v\([ab]\)|@r5\[i\])\s*=\s*(\S+)/gim)].map((m) => Number(m[1]))
}

const image = readFileSync('fixtures/firmware/ReadA0.hex', 'utf8')
const errors = { volts: 0, amps: 0, ohms: 0, predictedVolts: 0, predictedAmps: 0 }
console.log('S1 R5_ohms passive_ohms A0_V A1_V I5_uA ADC')
for (const closed of [false, true])
  for (const load of [1000, 2000, Infinity]) {
    const c = example('bridge')
    c.parts.find((p) => p.id === 'S1')!.setting = Number(closed)
    if (Number.isFinite(load)) c.parts.find((p) => p.id === 'R5')!.value = load
    else c.parts = c.parts.filter((p) => p.id !== 'R5')
    const lab = new Lab(c, image)
    const passive = resistance(c, lab.topology, 'd15', 'g15')
    lab.advance(1600000)
    const path = bridgePath(c, lab.topology)
    assert.ok(path)
    const reading = bridgeReading(path, lab.frame(true))
    assert.ok(reading)
    assert.equal(reading.closed, closed)
    const { a: A0, b: A1, amps: R5 } = reading
    const model = bridgeModel(path, closed)
    const [ohms] = reference(closed, load, false)
    const [a, b, amps] = reference(closed, load, true)
    errors.volts = Math.max(errors.volts, Math.abs(a - A0), Math.abs(b - A1))
    errors.ohms = Math.max(errors.ohms, Math.abs(passive - ohms))
    const predicted = model.open - (model.amps ?? 0) * model.series
    errors.predictedVolts = Math.max(errors.predictedVolts, Math.abs(predicted - (a - b)))
    if (Number.isFinite(load)) {
      assert.ok(R5 != null && model.amps != null)
      errors.amps = Math.max(errors.amps, Math.abs(amps - R5))
      errors.predictedAmps = Math.max(errors.predictedAmps, Math.abs(amps - model.amps))
    } else {
      assert.equal(R5, undefined)
      assert.equal(model.amps, undefined)
    }
    const code = String.fromCharCode(...lab.serial.map((s) => s.byte))
      .trim()
      .split(/\s+/)
      .at(-1)
    assert.equal(code, String(Math.floor((a * 1024) / 5)))
    console.log(
      Number(closed),
      load,
      passive.toFixed(6),
      A0.toFixed(8),
      A1.toFixed(8),
      R5 == null ? '-' : (R5 * 1e6).toFixed(6),
      code,
    )
  }
console.log('Max absolute differences', errors)
assert.ok(errors.volts < 1e-9 && errors.amps < 1e-12 && errors.ohms < 1e-6)
assert.ok(errors.predictedVolts < 1e-9 && errors.predictedAmps < 1e-12)
