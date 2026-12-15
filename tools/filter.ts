// Lab 23: use the *observed* D9 transition ticks as the SPICE stimulus.
// Keep the fixed driver impedance separate from the switchable load.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { intervalStats, measure, series, windowAt } from '../packages/instruments'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

function reference(source: string[], closed: boolean, start: number, stop: number) {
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
    'print mean low high total',
    'quit',
    '.endc',
    '.end',
    '',
  ].join('\n')
  const output = execFileSync('ngspice', ['-b', '-n'], { input, encoding: 'utf8', timeout: 12000 })
  const result = Object.fromEntries(
    Array.from(output.matchAll(/^(mean|low|high|total)\s*=\s*(\S+)$/gm), (m) => [m[1], Number(m[2])]),
  )
  const { mean, low, high, total } = result
  assert.ok([mean, low, high, total].every(Number.isFinite), output)
  return { mean, low, high, peakToPeak: high - low, rms: total }
}

const hex = readFileSync('fixtures/firmware/Dial.hex', 'utf8')
const rows = ['dial_pct,S1,start_tick,stop_tick,metric,circuitbench_V,ngspice_V,absolute_error_V']
const errors = { mean: 0, rms: 0, peakToPeak: 0, low: 0, high: 0 }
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
    const spice = reference(source, closed, pulse.rise, pulse.next)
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
assert.ok(errors.mean < 0.0005 && errors.rms < 0.002 && errors.peakToPeak < 0.01)
assert.ok(errors.low < 0.006 && errors.high < 0.006)
writeFileSync('evidence/filter.csv', rows.join('\n') + '\n')
