// Lab 27. Compare the passive decoder against sigrok and the compiled Uno
// application against simavr, each receiving the same measured D2:D3 levels.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseHex } from '../packages/board-uno/hex'
import { quadrature, unoPhases } from '../packages/instruments/quadrature'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/CountTurns.hex', 'utf8')
const { bytes, size } = parseHex(hex)
const application = bytes.subarray(0, size)
const flash = createHash('sha256').update(application).digest('hex')
const records = []
let inputLag = 0,
  lampDifference = 0,
  byteDifference = 0
for (const [name, motion, bounce, wiring, net, lines] of [
  ['clockwise', [4], false, '', 4, ['CW 1']],
  ['counterclockwise', [-4], false, '', -4, ['CCW -1']],
  ['bounce', [4], true, '', 4, ['CW 1']],
  ['reverse bounce', [-4], true, '', -4, ['CCW -1']],
  ['backtrack', [2, -1, -5, 8, -2], true, '', 2, ['CCW -1', 'CW 0', 'CW 1']],
  ['full turn', [96], false, '', 96, Array.from({ length: 24 }, (_, i) => `CW ${i + 1}`)],
  ['replugged', [4], false, 'swap', -4, ['CCW -1']],
  ['replugged bounce', [4], true, 'swap', -4, ['CCW -1']],
  ['open A', [4], false, 'W1', 0, []],
  ['open B', [4], false, 'W2', 0, []],
  ['open COM', [4], false, 'W3', 0, []],
  ['short', [4], false, 'short', 0, ['SKIP', 'SKIP']],
  ['short bounce', [4], true, 'short', 0, ['SKIP', 'SKIP']],
] as const) {
  const c = example('turns')
  if (wiring === 'swap') {
    c.wires[0].pins[0] = 'D3'
    c.wires[1].pins[0] = 'D2'
  } else if (wiring === 'short') {
    c.wires.push({ id: 'W7', pins: ['b8', 'b12'], colour: '#ed5636' })
  } else c.wires = c.wires.filter((w) => w.id !== wiring)
  const lab = new Lab(c, hex)
  lab.advance(16000)
  const levels = [[lab.cpu.cycles, Number(lab.reading.logic.D2), Number(lab.reading.logic.D3)]]
  assert.deepEqual(levels[0], [16000, 1, 1])
  let until = 0
  for (const steps of motion) until = lab.turn('ENC1', steps, bounce)!
  lab.advance(until)
  const { trace, cycle: end, reading, serial } = lab.frame()
  const d8: number[][] = []
  for (const { cycle, bits } of trace) {
    if (typeof bits.D8 === 'number' && bits.D8 !== d8.at(-1)?.[1]) d8.push([cycle, bits.D8])
    if (cycle <= 16000) continue
    const { D2: a, D3: b } = bits
    assert.ok(typeof a === 'number' && typeof b === 'number')
    const last = levels.at(-1)!
    if (a !== last[1] || b !== last[2]) levels.push([cycle, a, b])
  }
  const uart = serial.map((e) => [e.cycle, e.byte])
  const text = String.fromCharCode(...serial.map((e) => e.byte))
  assert.equal(text, ['READY 0', ...lines].map((s) => s + '\r\n').join(''), name)
  const decode = (hold: number) => {
    const q = quadrature(trace, end, unoPhases, hold)
    assert.equal(q.total, net, name)
    assert.equal(q.gaps, 0)
    assert.equal(q.pending, false)
    // The upstream decoder reports ±π as 2, then excludes it from count.
    return q.edges.map((e) => [e.cycle, e.delta || 2, e.total])
  }
  const observed = { raw: decode(0), stable: decode(16000) }
  assert.equal(observed.raw.length, levels.length - 1)
  const native = execFileSync('build/encoder-ref', ['fixtures/firmware/CountTurns.elf'], {
    input: [end, ...levels.map((row) => row.join(' '))].join('\n') + '\n',
    encoding: 'utf8',
    timeout: 7000,
  })
  assert.deepEqual(readFileSync('build/turns-simavr.flash'), Buffer.from(application))
  const rows = (label: string) =>
    native
      .split('\n')
      .filter((line) => line.split(' ')[1] === label)
      .map((line) => line.replace(` ${label} `, ' ').split(' ').map(Number))
  const simavr = { levels: rows('AB'), d8: rows('D8'), uart: rows('UART') }
  const compare = (actual: number[][], reference: number[][], inputs = false) => {
    assert.equal(actual.length, reference.length, name)
    let difference = 0
    actual.forEach(([tick, ...values], i) => {
      const [other, ...expected] = reference[i]
      assert.deepEqual(values, expected, `${name} at ${tick}`)
      if (inputs) assert.ok(other >= tick && other - tick <= 3, `input ${tick} → ${other}`)
      difference = Math.max(difference, Math.abs(other - tick))
    })
    return difference
  }
  inputLag = Math.max(inputLag, compare(levels, simavr.levels, true))
  lampDifference = Math.max(lampDifference, compare(d8, simavr.d8))
  byteDifference = Math.max(byteDifference, compare(uart, simavr.uart))
  records.push({
    name,
    motion,
    bounce,
    wiring,
    clockHz: 16000000,
    flash,
    end,
    net,
    text,
    levels,
    d8,
    uart,
    amps: reading.amps.LED1,
    observed,
    simavr,
  })
}
const reference = JSON.parse(
  execFileSync('python3', ['tools/sigrok-encoder.py'], {
    input: JSON.stringify(records.map((r) => [r.end, r.levels])),
    encoding: 'utf8',
    timeout: 9000,
  }),
)
assert.deepEqual(
  reference,
  records.map((r) => r.observed),
)
writeFileSync(
  'evidence/encoder.jsonl',
  records.map((r, i) => JSON.stringify({ ...r, sigrok: reference[i] })).join('\n') + '\n',
)
console.log(size, flash)
console.table(
  records.map(({ name, net, observed, uart, d8 }) => ({
    name,
    net,
    raw: observed.raw.length,
    stable: observed.stable.length,
    uart: uart.length,
    d8: d8.length,
  })),
)
console.log({
  raw: records.flatMap((r) => r.observed.raw).length,
  stable: records.flatMap((r) => r.observed.stable).length,
  uart: records.flatMap((r) => r.uart).length,
  lamp: records.flatMap((r) => r.d8).length,
  inputLag,
  lampDifference,
  byteDifference,
})
