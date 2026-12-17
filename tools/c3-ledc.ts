// Compare Lab 31 with an independent pulse source and load. The source uses
// ideal count ratios, not the simulator's rounded edge times. No native C3.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { ledcSource } from '../packages/board-c3'
import { ledcExperiment, type LedcReading } from '../packages/lessons/ledc'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

function reference(hz: number, bits: number, code: number, ohms: number, open: boolean) {
  const period = 1 / hz
  const pulsed = code > 0 && code < 2 ** bits - 1
  const width = (period * code) / 2 ** bits
  // With symmetric 100 ps ramps the two 1.65 V crossings are width apart.
  const drive = pulsed
    ? `pulse(0 3.3 ${period} 100p 100p ${width - 1e-10} ${period})`
    : code
      ? '3.3'
      : '0'
  const window = `from=${period * 3} to=${period * 5}`
  const input = [
    'IO4 to series LED and resistor',
    `Vio drive 0 ${drive}`,
    'Rd drive pad 25',
    `R1 pad red ${ohms}`,
    ...(open ? [] : ['Bled red 0 i=max(0,(v(red)-2)/10)']),
    '.options reltol=1e-9 abstol=1e-12',
    '.control',
    'set numdgt=15',
    // Count from the initial low state. Starting midway through a high
    // pulse would put the nth falling edge before the nth rising edge.
    `tran ${period / 1000} ${6 * period}`,
    `let amps = (v(pad)-v(red))/${ohms}`,
    `meas tran mean_v avg v(pad) ${window}`,
    `meas tran peak_v max v(pad) ${window}`,
    `meas tran led_i avg amps ${window}`,
    ...(pulsed
      ? [
          'meas tran width trig v(pad) val=1.65 rise=3 targ v(pad) val=1.65 fall=3',
          'meas tran period trig v(pad) val=1.65 rise=3 targ v(pad) val=1.65 rise=4',
        ]
      : []),
    `print mean_v peak_v led_i${pulsed ? ' width period' : ''}`,
    'quit',
    '.endc',
    '.end',
    '',
  ].join('\n')
  const out = execFileSync('ngspice', ['-b', '-n'], { input, encoding: 'utf8', timeout: 6000 })
  const read = (key: string) => {
    const value = Number(out.match(new RegExp(`^${key}\\s*=\\s*(\\S+)$`, 'm'))?.[1])
    assert.ok(Number.isFinite(value), out)
    return value
  }
  return {
    mean: read('mean_v'),
    peak: read('peak_v'),
    amps: read('led_i'),
    period: pulsed ? read('period') : undefined,
    high: pulsed ? read('width') : undefined,
  }
}

const rows = [
  'requested_Hz,bits,code,ohms,return,start_tick,end_tick,period_ticks,high_ticks,mean_V,peak_V,LED1_mean_A,spice_period_s,spice_high_s,spice_mean_V,spice_peak_V,spice_LED1_mean_A',
]
const errors = { meanV: 0, peakV: 0, ledA: 0, periodTicks: 0, highTicks: 0, residualV: 0, residualA: 0 }
const readings: LedcReading[] = []
const codes = [0, 64, 128, 192, 254, 255]
function compare(hz: number, bits: number, code: number, ohms = 1000, open = false) {
  const c = example('pwm', 'c3')
  c.parts.find((p) => p.id === 'R1')!.value = ohms
  if (open) c.wires = c.wires.filter((w) => w.id !== 'W2')
  const lab = new Lab(c, ledcSource(code, hz, bits))
  lab.advance(8 * 16000)
  const { reading: r, reason } = ledcExperiment(c, lab.frame(true))
  assert.ok(r && r.meanAmps !== undefined, reason)
  const ref = reference(hz, bits, code, ohms, open)
  if (ref.period && ref.high) {
    assert.equal(r.hz, hz)
    errors.periodTicks = Math.max(errors.periodTicks, Math.abs(r.end - r.start - ref.period * 16e6))
    errors.highTicks = Math.max(errors.highTicks, Math.abs(r.high - ref.high * 16e6))
  } else {
    assert.equal(r.hz, undefined)
    assert.equal(r.high, code ? r.end - r.start : 0)
  }
  errors.meanV = Math.max(errors.meanV, Math.abs(r.mean - ref.mean))
  errors.peakV = Math.max(errors.peakV, Math.abs(r.peak - ref.peak))
  errors.ledA = Math.max(errors.ledA, Math.abs(r.meanAmps - ref.amps))
  // A half-tick error at 2 kHz can shift the mean by about 204 µV.
  // Check the residual after accounting for that quantisation separately.
  const ideal = code === 2 ** bits - 1 ? 1 : code / 2 ** bits
  const delta = r.high / (r.end - r.start) - ideal
  const on = open ? 0 : 1.3 / (25 + ohms + 10)
  errors.residualV = Math.max(errors.residualV, Math.abs(r.mean - ref.mean - delta * ref.peak))
  errors.residualA = Math.max(errors.residualA, Math.abs(r.meanAmps - ref.amps - delta * on))
  rows.push(
    [
      hz,
      bits,
      code,
      ohms,
      open ? 'open' : 'closed',
      r.start,
      r.end,
      r.hz && r.end - r.start,
      r.hz && r.high,
      r.mean,
      r.peak,
      r.meanAmps,
      ref.period,
      ref.high,
      ref.mean,
      ref.peak,
      ref.amps,
    ].join(','),
  )
  return r
}
for (const hz of [500, 1000, 2000]) {
  for (const code of codes) {
    const r = compare(hz, 8, code)
    if (hz === 1000) readings.push(r)
  }
  compare(hz, 4, 8)
  compare(hz, 10, 513)
}
compare(1000, 8, 128, 470)
compare(1000, 8, 128, 1000, true)
console.log(rows.length - 1, 'ngspice comparisons; largest absolute differences', errors)
assert.ok(errors.highTicks <= 0.501 && errors.periodTicks <= 0.001)
assert.ok(errors.meanV < 0.00021 && errors.peakV < 0.000001 && errors.ledA < 8e-8)
assert.ok(errors.residualV < 1e-6 && errors.residualA < 1e-9)
writeFileSync('evidence/c3-ledc.csv', rows.join('\n') + '\n')

// Each lane spans two repeats of the observed interval. A steady lane has
// neither an invented rising edge nor a measured period.
const lanes = readings.map((r, i) => {
  const y = 147 + i * 57
  const duty = r.high / (r.end - r.start)
  const path = r.hz
    ? `M121 0h${174 * duty}v30H295V0h${174 * duty}v30H469`
    : `M121 ${r.high ? 0 : 30}H469`
  const colour = !r.hz ? '#ffca85' : '#84ebd1'
  return `  <g transform="translate(0 ${y})">
    <text x="31" y="22" font-weight="bold">${r.code}</text>
    <path d="M121 30H469" stroke="#47575b" stroke-dasharray="3 4"/>
    <path d="${path}" fill="none" stroke="${colour}" stroke-width="3"/>
    <text x="501" y="22" fill="${colour}">${r.hz ? `${Number((100 * duty).toFixed(2))}%` : r.high ? 'High' : 'Low'}</text>
    <text x="630" y="22">${r.mean.toFixed(3)} V</text>
    <text x="756" y="22">${(1000 * r.meanAmps!).toFixed(3)} mA</text>
  </g>`
})
writeFileSync(
  'docs/images/c3-ledc.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="544" viewBox="0 0 900 544" role="img" aria-labelledby="title desc">
  <title id="title">Lab 31 · Duty and LED current on IO4</title>
  <desc id="desc">At code 128 the high time is 500 microseconds and the mean LED current is 0.628 milliamps. Code 254 has a narrow low interval. Codes 0 and 255 are constant levels.</desc>
  <rect width="900" height="544" rx="16" fill="#182326"/>
  <g font-family="system-ui, sans-serif" fill="#ecf4f3" font-size="18">
    <text x="28" y="43" font-size="26" font-weight="bold"><tspan fill="#ffc782">Lab 31</tspan> · How does duty change the current?</text>
    <text x="29" y="79" fill="#c7d8da">ESP32-C3 teaching model · 1 kHz · 8 bits · IO4 → 1 kΩ → red LED → GND</text>
    <g font-weight="600" fill="#b5d6d9" font-size="16">
      <text x="30" y="119">Code</text><text x="120" y="119">IO4 · 2 ms view</text>
      <text x="500" y="119">Duty / level</text><text x="630" y="119">Mean IO4</text><text x="756" y="119">Mean LED1</text>
    </g>
    <path d="M28 132H872M28 482H872M295 136V473" fill="none" stroke="#47575b"/>
${lanes.join('\n')}
    <text x="29" y="519" fill="#ffca85">Code 254 goes low for 7.8125 µs per cycle. Code 255 stays high.</text>
  </g>
</svg>
`,
)
