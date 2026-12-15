// Lab 04: one reset-relative input for two CPU emulators. Check the
// electrical load separately at each of the three observed logic states.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseHex } from '../packages/board-uno/hex'
import { buttonSequence } from '../packages/instruments/diagnostics'
import { lampClass } from '../packages/lessons/classroom'
import { lampResult, type LampTrial } from '../packages/lessons/lamp'
import { Lab } from '../packages/runtime'

const hex = readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8')
const { bytes, size } = parseHex(hex)
const native = execFileSync('build/lamp-ref', ['fixtures/firmware/ButtonLamp.elf', '--lamp'], {
  encoding: 'utf8',
  timeout: 10000,
  stdio: ['ignore', 'pipe', 'ignore'],
})
const flash = readFileSync('build/native.flash')
assert.ok(flash.equals(bytes.subarray(0, size)))
const rows = (pin: string) =>
  [...native.matchAll(new RegExp(`^(\\d+) ${pin} (\\d+)`, 'gm'))].map((m) => [+m[1], +m[2]])
const simavr = { D2: rows('D2'), D8: rows('D8'), uart: rows('UART') }
assert.equal(rows('stimulus')[0][1], 1600000)
const expected = ['closed', 'reverse', 'open', 'bypass'] as const
type Path = NonNullable<LampTrial['choice']>

// Hand-written DC networks, independent of the breadboard compiler. A
// dangling cathode has no unique voltage. Omit that branch entirely rather
// than ask SPICE to pick a solution for a floating node or inject leakage.
function spice(path: Path, pressed: boolean, high: boolean) {
  const short = path === 'bypass'
  const open = path === 'open'
  const load = short ? '0' : 'load'
  const reversed = path === 'reverse'
  const diode = reversed ? '0 load i=max(0,(-v(load)-2)/10)' : `${load} 0 i=max(0,(v(${load})-2)/10)`
  const deck = [
    'D2 pull-up and D8 LED path',
    'Vs plus 0 5',
    'Rpull plus d2 30000',
    ...(pressed ? ['Rsw d2 0 0.1'] : []),
    `Vout drive 0 ${high ? 5 : 0}`,
    'Rpad drive d8 25',
    `R1 d8 ${load} 1000`,
    ...(open ? [] : [`Bd ${diode}`]),
    '.control',
    'set numdgt=14',
    'op',
    'print v(d2) @rpull[i] v(d8) @r1[i]',
    ...(!short ? ['print v(load)'] : []),
    ...(!open ? ['print @bd[i]'] : []),
    'quit',
    '.endc',
    '.end',
    '',
  ]
  const output = execFileSync('ngspice', ['-n', '-b'], {
    input: deck.join('\n'),
    encoding: 'utf8',
    timeout: 4000,
  })
  const results = Object.fromEntries(
    [...output.matchAll(/^(v\(\w+\)|@\w+\[i\])\s*=\s*(\S+)/gim)].map((m) => [m[1], +m[2]]),
  )
  const node = short ? 0 : results['v(load)']
  return {
    D2: results['v(d2)'],
    SW1: results['@rpull[i]'],
    D8: results['v(d8)'],
    R1: results['@r1[i]'],
    LED1: open ? null : results['@bd[i]'],
    anode: reversed ? 0 : node,
    cathode: open ? null : reversed ? node : 0,
  }
}
let volts = 0,
  currents = 0,
  maxV = 0,
  maxI = 0
const cases = lampClass.experiments.map(({ name, build }, index) => {
  const { circuit, events, end } = build()
  const lab = new Lab(circuit, hex)
  lab.events = events.slice()
  lab.advance(end)
  const frame = { ...lab.frame(), paused: true }
  assert.equal(frame.cycle, 1920001)
  assert.deepEqual(frame.log, [{ cycle: 1600000, id: 'SW1', value: 1 }])
  const result = lampResult(circuit, lab.topology, frame, { name, end })
  const path = expected[index]
  assert.equal(result?.path, path)
  const transitions = (pin: string) =>
    frame.trace
      .filter(
        ({ bits }, i, trace) => typeof bits[pin] === 'number' && bits[pin] !== trace[i - 1]?.bits[pin],
      )
      .map(({ cycle, bits }) => [cycle, Number(bits[pin])])
  const avr8js = {
    D2: transitions('D2'),
    D8: transitions('D8'),
    uart: frame.serial.map(({ cycle, byte }) => [cycle, byte]),
  }
  for (const key of ['D2', 'D8', 'uart'] as const)
    assert.deepEqual(
      avr8js[key].map((e) => e[1]),
      simavr[key].map((e) => e[1]),
    )
  const sequence = buttonSequence(circuit, frame)!
  assert.deepEqual(sequence.pair, [1600000, 1600158])
  const [a, k] = sequence.lamp.pins
  const states = frame.trace.slice(-3).map(({ cycle, bits, values: v }, i) => {
    assert.deepEqual(
      [bits.D2, bits.D8],
      [
        [1, 0],
        [0, 0],
        [0, 1],
      ][i],
    )
    const bench = { D2: v.D2, SW1: v.SW1, D8: v.D8, R1: v.R1, LED1: v.LED1, anode: v[a], cathode: v[k] }
    const ngspice = spice(path, i > 0, i === 2)
    for (const key of Object.keys(bench) as (keyof typeof bench)[]) {
      const reference = ngspice[key]
      const value = bench[key]
      if (reference === null) {
        assert.equal(value, key === 'LED1' ? 0 : null)
        continue
      }
      assert.ok(value != null && Number.isFinite(value) && Number.isFinite(reference))
      const error = Math.abs(reference - value)
      if (['R1', 'LED1', 'SW1'].includes(key)) {
        currents++
        maxI = Math.max(error, maxI)
      } else {
        volts++
        maxV = Math.max(error, maxV)
      }
    }
    return { cycle, bench, ngspice }
  })
  return { name, path, leads: [a, k], end, states, avr8js }
})
assert.equal(cases.length, expected.length)
// The bypass pulls the initially high-impedance D8 pad low through R1
// before the sketch drives it. Keep that earlier *electrical* observation.
for (const { avr8js, path } of cases) {
  assert.deepEqual(avr8js.D2, cases[0].avr8js.D2)
  assert.deepEqual(avr8js.uart, cases[0].avr8js.uart)
  assert.deepEqual(avr8js.D8, [
    [path === 'bypass' ? 0 : 1578, 0],
    [1600158, 1],
  ])
}
assert.ok(maxI < 1e-12 && maxV < 1e-9)
const report = {
  sha256: createHash('sha256').update(flash).digest('hex'),
  clockHz: 16000000,
  requested: 1600000,
  simavr,
  cases,
}
writeFileSync('evidence/lamp.json', JSON.stringify(report, null, 2) + '\n')
const delay = (r: typeof simavr) => r.D8[1][0] - r.D2[1][0]
console.log({
  volts,
  currents,
  maxV,
  maxI,
  avr8js: delay(cases[0].avr8js),
  simavr: delay(simavr),
  bytes: simavr.uart.length,
})
