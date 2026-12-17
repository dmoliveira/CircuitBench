// Independently wire the Lab 30 divider in ngspice. Compare the voltage
// and the raw teaching transfer separately; ngspice is not a C3 ADC model.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dialSource } from '../packages/board-c3'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const settings = Array.from({ length: 101 }, (_, i) => i)
function reference(loaded: boolean) {
  const input = [
    '3.3 V dial, 10k pot with 1 ohm minimum per segment',
    'Vcc rail 0 3.3',
    ...settings.flatMap((i) => [
      `Rt${i} rail n${i} ${Math.max(1, 10000 - i * 100)}`,
      `Rb${i} n${i} 0 ${Math.max(1, i * 100)}`,
      ...(loaded ? [`Rl${i} n${i} 0 10k`] : []),
    ]),
    '.control',
    'set numdgt=16',
    'op',
    ...settings.map((i) => `print v(n${i})`),
    'quit',
    '.endc',
    '.end',
    '',
  ].join('\n')
  const out = execFileSync('ngspice', ['-b', '-n'], { input, encoding: 'utf8', timeout: 6000 })
  const rows = [...out.matchAll(/^v\(n(\d+)\)\s*=\s*(\S+)/gim)]
  assert.deepEqual(
    rows.map((m) => Number(m[1])),
    settings,
  )
  return rows.map((m) => Number(m[2]))
}

const rows = ['dial_pct,load_ohms,teaching_tick,input_V,ngspice_V,raw_code,serial_code']
const sweeps: number[][] = []
for (const loaded of [false, true]) {
  const volts = reference(loaded)
  const c = example('pot', 'c3')
  if (loaded) c.parts.push({ id: 'R1', kind: 'resistor', value: 10000, pins: ['g14', 'g20'] })
  const lab = new Lab(c, dialSource)
  let maxError = 0
  const codes = settings.map((i) => {
    lab.set('RV1', i)
    const from = lab.serial.length
    lab.advance(lab.cpu.cycles + 12 * 16000)
    const s = lab.frame().adc.at(-1)!
    assert.ok(s.voltage !== null && s.cycle > lab.cpu.cycles - 12 * 16000)
    maxError = Math.max(maxError, Math.abs(s.voltage - volts[i]))
    const text = String.fromCharCode(...lab.serial.slice(from).map((b) => b.byte))
    assert.ok(text.endsWith(`${s.code}\r\n`))
    const serial = Number(text.trim().split('\r\n').at(-1))
    assert.equal(serial, s.code)
    assert.equal(s.code, Math.min(4095, Math.floor((4096 * volts[i]) / 2.5)))
    rows.push([i, loaded ? 10000 : '', s.cycle, s.voltage, volts[i], s.code, serial].join(','))
    return s.code
  })
  assert.ok(maxError < 1e-12)
  assert.deepEqual(
    codes,
    [...codes].sort((a, b) => a - b),
  )
  sweeps.push(codes)
  console.log(loaded ? '10 kΩ load' : 'Unloaded', {
    maxError,
    first4095: codes.indexOf(4095),
    midpoint: codes[50],
  })
}
writeFileSync('evidence/c3-adc.csv', rows.join('\n') + '\n')

const [open, loaded] = sweeps
const x = (percent: number) => 80 + 7.4 * percent
const y = (code: number) => 338 - (code * 196) / 4095
const plots = sweeps.map((codes, i) => {
  const colour = i ? '#ffbf6e' : '#80e9cb'
  const first = codes.indexOf(4095)
  const points = codes.map((code, n) => `${x(n).toFixed(1)},${y(code).toFixed(2)}`)
  return `  <g stroke="${colour}" fill="${colour}">
    <polyline points="${points.join(' ')}" stroke-width="4" fill="none"${i ? ' stroke-dasharray="9 6"' : ''}/>
    <path d="M${x(first)} 142V338" stroke-dasharray="3 5" stroke-width="2"/>
    <circle cx="${x(first)}" cy="142" r="6"/>
    <circle cx="${x(50)}" cy="${y(codes[50]).toFixed(2)}" r="6"/>
    <text x="${x(first)}" y="123" stroke="none" font-weight="bold" text-anchor="middle">${first}%</text>
  </g>`
})
const grid = [0, 1024, 2048, 3072, 4095].map(
  (code, i) =>
    `    <path stroke="#34494b" d="M80 ${y(code).toFixed(1)}H820M${x(25 * i)} 142V338"/>
    <text x="65" y="${(y(code) + 6).toFixed(1)}" text-anchor="end">${code}</text>
    <text x="${x(25 * i)}" y="368" text-anchor="middle">${25 * i}%</text>`,
)
writeFileSync(
  'docs/images/c3-adc.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 860 472" width="860" height="472" font-family="sans-serif" font-size="19" role="img" aria-labelledby="title desc">
  <title id="title">Lab 30 · First dial setting that gives 4095 on IO0</title>
  <desc id="desc">Measured at each whole percent. At 50%, the unloaded code is ${open[50]} and the loaded code is ${loaded[50]}. The first top code moves from ${open.indexOf(4095)}% to ${loaded.indexOf(4095)}% with 10 kΩ to ground.</desc>
  <rect width="860" height="472" rx="14" fill="#172629"/>
  <text x="27" y="42" font-size="26" font-weight="bold" fill="#fff8eb"><tspan fill="#ffbf6e">Lab 30</tspan> · When does the dial reach 4095?</text>
  <text x="832" y="41" text-anchor="end" fill="#bfd7d4">ESP32-C3 · teaching model</text>
  <g fill="#d5e5e2">
    <path stroke="#80e9cb" stroke-width="4" d="M80 78h50"/><text x="143" y="84">RV1 alone</text>
    <path stroke="#ffbf6e" stroke-width="4" stroke-dasharray="9 6" d="M295 78h50"/><text x="358" y="84">10 kΩ from IO0 to GND</text>
    <text x="28" y="121">Raw code</text>
    <text x="820" y="83" text-anchor="end">12-bit · 0–2.5 V</text>
    <rect x="80" y="142" width="740" height="196" fill="#0e1a1c"/>
${grid.join('\n')}
  </g>
${plots.join('\n')}
  <g fill="#cfdfdd" font-size="20">
    <text x="28" y="414">At 50%, the extra resistor lowers the code from <tspan fill="#80e9cb">${open[50]}</tspan> to <tspan fill="#ffbf6e">${loaded[50]}</tspan>.</text>
    <text x="28" y="446">At 100%, both voltages exceed 2.5 V. Both codes stop at 4095.</text>
  </g>
</svg>
`,
)
