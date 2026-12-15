// Labs 08/09: feed the same reset-relative deadlines independently to
// AVR8js and simavr. Never use the measured D8 edges as stimulus.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Uno } from '../packages/board-uno'
import { parseHex } from '../packages/board-uno/hex'
import { debounce } from '../packages/instruments/debounce'
import { contactClass } from '../packages/lessons/classroom'
import { Lab, type Sample } from '../packages/runtime'
import manifest from '../fixtures/firmware/manifest.json'

type SamplePair = [number, number]
function levels(trace: Sample[], signal: string) {
  const edges: SamplePair[] = []
  for (const { cycle, bits } of trace) {
    const level = bits[signal]
    if (typeof level === 'number' && level !== edges.at(-1)?.[1]) edges.push([cycle, level])
  }
  return edges
}
type Signals = { D2: SamplePair[]; D8: SamplePair[] }

function delays({ D2, D8 }: Signals) {
  const pairs: SamplePair[] = []
  let i = 0
  for (const [at, value] of D8.slice(1)) {
    while (D2[i + 1]?.[0] < at) i++
    assert.ok(i > 0 && D2[i][1] !== value && D2[i + 1]?.[0] !== at)
    assert.notEqual(pairs.at(-1)?.[0], i)
    pairs.push([i, at - D2[i][0]])
  }
  return pairs
}

// For the phase experiment alone, step the same HEX a second time and
// inspect the sketch's SRAM variables using the corresponding ELF symbols.
// This extra observation must reproduce the ordinary run's edge and UART log.
function phase(hex: string, expected: Lab) {
  const symbols = execFileSync(
    join(process.env.AVR_BIN ?? '', 'avr-nm'),
    ['-Cn', '--defined-only', 'fixtures/firmware/Debounce.elf'],
    { encoding: 'utf8', timeout: 5000 },
  )
  function address(name: string) {
    const row = symbols.split('\n').find((s) => s.endsWith(' ' + name))
    assert.ok(row, name)
    const addr = parseInt(row, 16) - 0x800000
    assert.ok(addr >= 0x100 && addr < 0x900)
    return addr
  }
  const changed = address('loop::changed'),
    stable = address('loop::stable'),
    clock = address('timer0_millis')
  const { circuit, events, end } = contactClass.experiments[4].build()
  const stepping = new Lab(circuit, hex)
  stepping.events = events
  assert.ok(stepping.cpu instanceof Uno)
  const data = new DataView(stepping.cpu.cpu.data.buffer)
  let since = 0,
    state = 0
  const observations = []
  while (stepping.cpu.cycles < end) {
    stepping.advance(stepping.cpu.cycles + 1)
    const now = data.getUint32(changed, true)
    const next = data.getUint8(stable)
    if (now === since && next === state) continue
    observations.push({
      tick: stepping.cpu.cycles,
      write: now !== since ? 'changed' : 'stable',
      D2: stepping.reading.logic.D2,
      changed: now,
      stable: next,
      millis: data.getUint32(clock, true),
    })
    since = now
    state = next
  }
  assert.deepEqual(stepping.trace, expected.trace)
  assert.deepEqual(stepping.serial, expected.serial)
  assert.deepEqual(stepping.log, expected.log)
  assert.deepEqual(
    observations.filter((o) => o.write === 'changed').map((o) => o.changed),
    [28, 48, 89, 108],
  )
  assert.deepEqual(
    observations.filter((o) => o.write === 'stable').map((o) => o.millis),
    [48, 68],
  )
  return { addresses: { changed, stable, clock }, observations }
}

const runs = []
let contacts = 0,
  bytes = 0,
  outputs = 0,
  worst = 0,
  maxInputSlip = 0
for (const program of ['ButtonLamp', 'Debounce'] as const) {
  const base = `fixtures/firmware/${program}`
  const hex = readFileSync(base + '.hex', 'utf8')
  const image = parseHex(hex)
  for (const format of ['hex', 'elf'] as const)
    assert.equal(
      createHash('sha256')
        .update(readFileSync(`${base}.${format}`))
        .digest('hex'),
      manifest[program][format],
    )
  for (const [index, experiment] of contactClass.experiments.entries()) {
    const { events, circuit, end } = experiment.build()
    const lab = new Lab(circuit, hex)
    lab.events = events.slice()
    lab.advance(end)
    const nominal = events.map(({ cycle, value }): SamplePair => [cycle, 1 - value])
    const log = execFileSync('build/contact-ref', [base + '.elf', '--contacts'], {
      input: [end, ...nominal.map((row) => row.join(' '))].join('\n') + '\n',
      encoding: 'utf8',
      timeout: 10000,
    })
    assert.ok(readFileSync('build/native.flash').equals(image.bytes.subarray(0, image.size)))
    const rows = (key: string): SamplePair[] =>
      [...log.matchAll(new RegExp(`^(\\d+) ${key} (\\d+)`, 'gm'))].map((m) => [+m[1], +m[2]])
    const avr8js = {
      D2: levels(lab.trace, 'D2'),
      D8: levels(lab.trace, 'D8'),
      uart: lab.serial.map(({ cycle, byte }): SamplePair => [cycle, byte]),
    }
    const simavr = { D2: rows('D2'), D8: rows('D8'), uart: rows('UART') }
    const values = (rows: SamplePair[]) => rows.map((row) => row[1])
    assert.deepEqual(
      values(rows('stimulus')),
      nominal.map((row) => row[0]),
    )
    for (const data of [avr8js, simavr]) {
      assert.deepEqual(values(data.D2), [1, ...values(nominal)])
      data.D2.slice(1).forEach(([tick], i) => {
        const slip = tick - nominal[i][0]
        assert.ok(slip >= 0 && slip <= 4)
        maxInputSlip = Math.max(maxInputSlip, slip)
      })
    }
    assert.deepEqual(values(avr8js.uart), values(simavr.uart))
    assert.deepEqual(values(avr8js.D8), values(simavr.D8))
    const js = delays(avr8js),
      native = delays(simavr)
    assert.deepEqual(
      js.map((row) => row[0]),
      native.map((row) => row[0]),
    )
    // Independently re-pair transitions from the stored intervals.
    const study = debounce(lab.trace, lab.cpu.cycles, 20)
    assert.deepEqual(
      study.intervals.flatMap((e, i) => (e.response == null ? [] : [[i + 1, e.response - e.cycle]])),
      js,
    )
    assert.equal(study.actual, js.length)
    const error = Math.max(0, ...js.map((row, i) => Math.abs(row[1] - native[i][1])))
    worst = Math.max(worst, error)
    contacts += events.length
    bytes += avr8js.uart.length
    outputs += js.length
    const memory = program === 'Debounce' && index === 4 ? phase(hex, lab) : undefined
    runs.push({
      program,
      name: experiment.name,
      nominal,
      end,
      avr8js,
      simavr,
      delays: { avr8js: js, simavr: native },
      ideal20: study.predicted,
      memory,
    })
    console.log(
      program,
      experiment.name,
      events.length,
      'D2',
      js.length,
      'D8',
      avr8js.uart.length,
      'bytes',
      error,
      'ticks max delay difference',
    )
  }
}
const summary = { boots: runs.length, contacts, outputs, bytes, maxInputSlip, maxDelayDifference: worst }
console.log(summary)
const evidence = {
  clockHz: 16000000,
  version: { avr8js: '0.21.1', simavr: 'v1.7' },
  firmware: { ButtonLamp: manifest.ButtonLamp, Debounce: manifest.Debounce },
  summary,
  columns: {
    nominal: 'requested tick, D2 level',
    signals: 'applied tick, level or byte (includes initial pin levels)',
    delays: 'one-based D2 edge number, ticks to observed D8 edge',
    memory: 'AVR8js only; instruction-boundary SRAM changes from ELF symbols',
  },
  runs,
}
writeFileSync(
  'evidence/contacts.json',
  JSON.stringify(evidence, null, 2).replace(/\[\s+(\d+),\s+(\d+)\s+\]/g, '[$1, $2]') + '\n',
)
