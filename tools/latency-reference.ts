// Compare *writes* in both emulators. Never supply a measured D8 edge or
// UART time to the other engine. See fixtures/references/uno.c --contacts.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import manifest from '../fixtures/firmware/manifest.json'
import { parseHex } from '../packages/board-uno/hex'
import { latencyClass } from '../packages/lessons/classroom'
import { latencyReading } from '../packages/lessons/latency'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const path = 'fixtures/firmware/ButtonLamp'
for (const ext of ['elf', 'hex'] as const)
  assert.equal(
    createHash('sha256')
      .update(readFileSync(`${path}.${ext}`))
      .digest('hex'),
    manifest.ButtonLamp[ext],
  )
const hex = readFileSync(path + '.hex', 'utf8')
const image = parseHex(hex)
const flash = Buffer.from(image.bytes.subarray(0, image.size))
const startup = 'READY\r\nUP\r\n'
const expected = Buffer.from(startup + 'DOWN\r\nUP\r\n')
const csv = [
  'steps,engine,close,open,rise,fall,startupLF,downD,delayTicks,delayUs,D8atD,unwrittenAtRise',
]
let bytes = 0
let maxSlip = 0
for (const [i, steps] of [1, 11, 12, 14].entries()) {
  // The fourth trial is a control for the longer simavr frame spacing.
  const manual = new Lab(example('latency'), hex)
  for (let j = 0; j < steps; j++) manual.advance(manual.cpu.cycles + 16000)
  manual.contact('S1', 1, true)
  manual.advance(manual.cpu.cycles + 16000)
  manual.contact('S1', 1, false)
  manual.advance(400000)
  const { events, circuit, end } = latencyClass.experiments[i]?.build() ?? {
    events: manual.log,
    circuit: manual.c,
    end: 400000,
  }
  assert.deepEqual(events, manual.log)
  const lab = new Lab(circuit, hex)
  lab.events = events.slice()
  lab.advance(end)
  assert.deepEqual(lab.trace, manual.trace)
  assert.deepEqual(lab.serial, manual.serial)
  const r = latencyReading(lab.frame(true)).reading
  assert.ok(r)
  const deadlines = events.map((e) => e.cycle)
  const log = execFileSync('build/contact-ref', [path + '.elf', '--contacts'], {
    input: [end, ...events.map((e) => `${e.cycle} ${1 - e.value}`)].join('\n') + '\n',
    encoding: 'utf8',
    timeout: 8000,
  })
  assert.ok(readFileSync('build/native.flash').equals(flash))
  const rows = (key: string) =>
    [...log.matchAll(new RegExp(`^(\\d+) ${key} (\\d+)`, 'gm'))].map((m) => [+m[1], +m[2]])
  const native = rows('UART')
  const values = (a: number[][]) => a.map(([, value]) => value)
  assert.deepEqual(values(rows('stimulus')), deadlines)
  assert.deepEqual(values(rows('D2')), [1, 0, 1])
  assert.deepEqual(values(rows('D8')), [0, 1, 0])
  assert.deepEqual(values(native), [...expected])
  assert.deepEqual(
    lab.serial.map((b) => b.byte),
    [...expected],
  )
  bytes += native.length
  const [close, open] = rows('D2')
    .slice(1)
    .map(([tick]) => tick)
  const [rise, fall] = rows('D8')
    .slice(1)
    .map(([tick]) => tick)
  for (const [n, t] of [close, open].entries()) {
    const slip = t - deadlines[n]
    assert.ok(slip >= 0 && slip <= 4)
    maxSlip = Math.max(slip, maxSlip)
  }
  const write = native[startup.length][0]
  assert.ok(close < rise && rise < open && open < fall && rise < write)
  const lastLF = native[startup.length - 1][0]
  const unwritten = native.slice(0, startup.length).filter(([tick]) => tick > rise).length
  // Do not require agreement at 11 ms: the write straddles D8 falling.
  const js = r.write - r.rise
  const sim = write - rise
  const level = Number(write < fall)
  assert.equal(Number(r.volts > 3), Number(r.write < r.fall))
  assert.equal(level, Number(steps >= 12))
  assert.equal(Number(r.volts > 3), Number(steps >= 11))
  if (steps === 14) assert.ok(Math.abs(js - sim) <= 4)
  csv.push(
    [
      steps,
      'AVR8js',
      r.close,
      r.open,
      r.rise,
      r.fall,
      r.lastLF,
      r.write,
      js,
      js / 16,
      Number(r.volts > 3),
      r.unwritten,
    ].join(','),
    [steps, 'simavr', close, open, rise, fall, lastLF, write, sim, sim / 16, level, unwritten].join(','),
  )
}
writeFileSync('evidence/latency.csv', csv.join('\n') + '\n')
console.log(csv.join('\n'))
console.log(
  `Matched ${bytes} bytes; maximum input slip ${maxSlip} ticks. Identical flash: ${flash.length} bytes.`,
)
