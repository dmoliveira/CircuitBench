// Lab 23: use the *observed* D9 transition ticks as the SPICE stimulus.
// Keep the fixed driver impedance separate from the switchable load.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { intervalStats, measure, series, windowAt, type Pulse } from '../packages/instruments'
import { filterExperiment, filterModel, filterPath } from '../packages/lessons/filter'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

function reference(source: string[], closed: boolean, { rise: start, fall, next: stop }: Pulse) {
  const interval = `from=${start / 16e6} to=${stop / 16e6}`
  const input = [
    'Lab 23 PWM low-pass filter',
    'Vsrc in 0 PWL(0 0',
    ...source,
    '+ )',
    'Rout in d9 25',
    'R1 d9 mid 1k',
    'R2 mid a1 9k',
    ...(closed ? ['Rsw mid a1 0.1'] : []),
    'C1 a1 0 1u IC=0',
    '.options reltol=1e-9 abstol=1e-12',
    '.control',
    'set numdgt=14',
    'tran 1u 150m 140m 1u uic',
    `meas tran mean avg v(a1) ${interval}`,
    `meas tran low min v(a1) ${interval}`,
    `meas tran high max v(a1) ${interval}`,
    `meas tran total rms v(a1) ${interval}`,
    `meas tran v0 find v(a1) at=${start / 16e6}`,
    `meas tran vh find v(a1) at=${fall / 16e6}`,
    `meas tran v1 find v(a1) at=${stop / 16e6}`,
    'print mean low high total v0 vh v1',
    'quit',
    '.endc',
    '.end',
    '',
  ].join('\n')
  const output = execFileSync('ngspice', ['-b', '-n'], { input, encoding: 'utf8', timeout: 12000 })
  const result = Object.fromEntries(
    Array.from(output.matchAll(/^(mean|low|high|total|v0|vh|v1)\s*=\s*(\S+)$/gm), (m) => [
      m[1],
      Number(m[2]),
    ]),
  )
  const { mean, low, high, total, v0, vh, v1 } = result
  assert.ok([mean, low, high, total, v0, vh, v1].every(Number.isFinite), output)
  const up = (fall - start) / Math.log((5 - v0) / (5 - vh))
  const down = (stop - fall) / Math.log(vh / v1)
  return { mean, low, high, peakToPeak: high - low, rms: total, up, down }
}

const hex = readFileSync('fixtures/firmware/Dial.hex', 'utf8')
const rows = ['dial_pct,S1,start_tick,stop_tick,metric,circuitbench_V,ngspice_V,absolute_error_V']
const errors = { mean: 0, rms: 0, peakToPeak: 0, low: 0, high: 0 }
const modelErrors = { mean: 0, ripple: 0 }
const fitErrors: number[] = []
for (const percent of [25, 50, 75]) {
  for (const closed of [true, false]) {
    const lab = new Lab(example('filter'), hex)
    lab.set('RV1', percent)
    lab.contact('S1', 1, closed)
    const source: string[] = []
    let previous = 0
    // Read the edges before trace eviction. Each SPICE transition uses
    // a symmetric 1 ns ramp centred at the actual CPU observation tick.
    for (let until = 400000; until <= 2400000; until += 400000) {
      const before = lab.cpu.cycles
      lab.advance(until)
      for (const { cycle, bits } of lab.trace) {
        if (cycle <= before || bits.D9 === previous) continue
        assert.ok(typeof bits.D9 === 'number')
        const ns = cycle * 62.5
        source.push(`+ ${ns - 0.5}n ${previous * 5} ${ns + 0.5}n ${bits.D9 * 5}`)
        previous = bits.D9
      }
    }
    const w = windowAt(lab.cpu.cycles, 160000)
    const { pulse } = measure(series(lab.trace, w, { pin: 'D9' }), w)
    assert.ok(pulse && pulse.rise >= 2240000 && pulse.next <= 2400000)
    const output = series(lab.trace, w, { pin: 'A1', reference: 'GND' })
    const stats = intervalStats(output, w, [pulse.rise - w.start, pulse.next - w.start])
    assert.ok(stats)
    const spice = reference(source, closed, pulse)
    const frame = lab.frame(true)
    frame.trace = frame.trace.slice(-2048)
    const path = filterPath(lab.c, lab.topology)
    assert.ok(path)
    const { setup, reading } = filterExperiment(path, frame)
    assert.ok(reading)
    assert.ok(reading.fit)
    for (const half of ['up', 'down'] as const) {
      assert.ok(Math.abs(spice[half] - setup.tau) / 16 < 0.1)
      fitErrors.push((reading.fit[half] - spice[half]) / 16)
    }
    assert.deepEqual(reading.pulse, pulse)
    assert.equal(reading.closed, closed)
    assert.equal(reading.wiper, percent)
    for (const key of ['mean', 'peakToPeak', 'rms'] as const) assert.equal(reading[key], stats[key])
    const model = filterModel(setup)
    assert.ok(model)
    modelErrors.mean = Math.max(modelErrors.mean, Math.abs(model.mean - spice.mean))
    modelErrors.ripple = Math.max(modelErrors.ripple, Math.abs(model.ripple - spice.peakToPeak))
    for (const metric of Object.keys(errors) as (keyof typeof errors)[]) {
      const diff = Math.abs(stats[metric] - spice[metric])
      errors[metric] = Math.max(errors[metric], diff)
      rows.push(
        [
          percent,
          closed ? 'closed' : 'open',
          pulse.rise,
          pulse.next,
          metric,
          stats[metric],
          spice[metric],
          diff,
        ].join(','),
      )
    }
    console.log(percent, closed ? 'closed' : 'open', 'A1 Vpp:', stats.peakToPeak, spice.peakToPeak)
  }
}
console.log('Largest differences (V):', errors)
console.log('Continuous predictions vs observed-edge SPICE (V):', modelErrors)
console.log('A1 fitted τ minus SPICE (µs):', Math.min(...fitErrors), 'to', Math.max(...fitErrors))
assert.ok(fitErrors.every((us) => us > 4.8 && us < 5.1))
assert.ok(modelErrors.mean < 0.0005 && modelErrors.ripple < 0.0005)
assert.ok(errors.mean < 0.0005 && errors.rms < 0.002 && errors.peakToPeak < 0.01)
assert.ok(errors.low < 0.006 && errors.high < 0.006)
writeFileSync('evidence/filter.csv', rows.join('\n') + '\n')
