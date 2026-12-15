// Compare the lab 28 captures to simavr v1.7. Pass the actual measured
// A/B levels to the second engine; it runs the sketch from its own reset.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseHex } from '../packages/board-uno/hex'
import { Uno } from '../packages/board-uno'
import { interruptTiming } from '../packages/instruments/interrupts'
import { busyClass } from '../packages/lessons/classroom'
import { Lab } from '../packages/runtime'

const image = readFileSync('fixtures/firmware/BusyTurns.hex', 'utf8')
const { size, bytes } = parseHex(image)
const application = Buffer.from(bytes.subarray(0, size))
const flash = createHash('sha256').update(application).digest('hex')
const pins = ['D8', 'D9', 'D10', 'D11', 'D12']
const counts: Record<string, number> = {}
const worst: Record<string, number> = {}
const compare = (id: string, bench: number[][], other: number[][]) => {
  assert.equal(bench.length, other.length, id)
  counts[id] = (counts[id] ?? 0) + bench.length
  bench.forEach(([cycle, ...values], i) => {
    const [stamp, ...read] = other[i]
    assert.deepEqual(read, values, `${id} at ${cycle}`)
    const dt = stamp - cycle
    if (id === 'levels') assert.ok(dt >= 0 && dt <= 3)
    worst[id] = Math.max(worst[id] ?? 0, Math.abs(dt))
  })
}

// First row = baseline. With these schedules every subsequent phase has
// exactly one ISR marker. Use the actual input tick in EACH emulator.
function delays(levels: number[][], markers: number[][]) {
  assert.equal(levels.length, markers.length)
  return levels.slice(1).map(([tick], i) => {
    const marker = markers[i + 1][0]
    assert.ok(marker > tick && marker < (levels[i + 2]?.[0] ?? Infinity))
    return marker - tick
  })
}
const records = busyClass.experiments.map(({ name, build }) => {
  const { circuit, events, end } = build()
  const dip = circuit.parts.find((p) => p.id === 'DS1')!.setting!
  const lab = new Lab(circuit, image)
  lab.events = events.slice()
  lab.advance(end)
  const { trace, cycle, serial, reading } = lab.frame()
  // Stop a second instance at each input to inspect the interrupt mask
  // without adding any instruction hooks to the measured execution.
  const stepped = new Lab(circuit, image)
  assert.ok(stepped.cpu instanceof Uno)
  const cpu = stepped.cpu.cpu
  stepped.events = events.slice()
  const state = events.map((e) => {
    stepped.advance(e.cycle)
    return [cpu.cycles, stepped.cpu.pc, cpu.SREG, cpu.nextInterrupt]
  })
  stepped.advance(end)
  assert.deepEqual(stepped.trace, trace)
  assert.deepEqual(stepped.serial, serial)
  const levels = [[16000, 1, 1]]
  const pinsAtStart = trace.filter((s) => s.cycle <= 16000).at(-1)!.bits
  assert.deepEqual([pinsAtStart.D2, pinsAtStart.D3], [1, 1])
  assert.equal(3 - Number(pinsAtStart.D4) - 2 * Number(pinsAtStart.D5), dip)
  const signals: Record<string, number[][]> = Object.fromEntries(pins.map((pin) => [pin, []]))
  for (const { cycle: tick, bits } of trace) {
    for (const pin of pins) {
      const value = bits[pin]
      if (typeof value === 'number' && signals[pin].at(-1)?.[1] !== value)
        signals[pin].push([tick, value])
    }
    if (tick <= 16000) continue
    const { D2: a, D3: b } = bits
    assert.ok(typeof a === 'number' && typeof b === 'number')
    const last = levels.at(-1)!
    if (a !== last[1] || b !== last[2]) levels.push([tick, a, b])
  }
  assert.deepEqual(
    levels.slice(1).map(([t]) => t),
    lab.log.map((e) => e.cycle),
  )
  const uart = serial.map((e) => [e.cycle, e.byte])
  const out = execFileSync('build/encoder-ref', ['fixtures/firmware/BusyTurns.elf', String(dip)], {
    input: [cycle, ...levels.map((row) => row.join(' '))].join('\n') + '\n',
    encoding: 'utf8',
    timeout: 8000,
  })
  assert.deepEqual(readFileSync('build/busy-simavr.flash'), application)
  const data = out
    .trim()
    .split('\n')
    .map((row) => row.split(' '))
  const rows = (id: string) =>
    data.filter(([, kind]) => kind === id).map(([t, , ...values]) => [+t, ...values.map(Number)])
  const simavr = {
    levels: rows('AB'),
    uart: rows('UART'),
    vectors: rows('VECTOR'),
    signals: Object.fromEntries(pins.map((pin) => [pin, rows(pin)])),
  }
  compare('levels', levels, simavr.levels)
  compare('uart', uart, simavr.uart)
  for (const pin of pins) compare(pin, signals[pin], simavr.signals[pin])
  const latency = delays(levels, signals.D11)
  const nativeLatency = delays(simavr.levels, simavr.signals.D11)
  const external = simavr.vectors.filter(([, n]) => n === 1 || n === 2)
  assert.equal(external.length, latency.length)
  external.forEach(([t, n], i) => {
    const [at, a] = simavr.levels[i + 1]
    assert.equal(n, a !== simavr.levels[i][1] ? 1 : 2)
    assert.ok(at <= t && t < simavr.signals.D11[i + 1][0])
  })
  const measured = interruptTiming(trace, cycle)
  assert.deepEqual(
    measured.intervals.map((e) => e.isr.tick! - e.cycle),
    latency,
  )
  assert.equal(measured.poll, signals.D10.length - 1)
  assert.equal(measured.polls.length, signals.D12.length - 1)
  const text = String.fromCharCode(...serial.map((e) => e.byte))
  const { LED1, LED2 } = reading.amps
  console.log(name, measured.poll, measured.isr, text.trim().split('\n').at(-1))
  return {
    name,
    dip,
    flash,
    clockHz: 16000000,
    requested: events.map((e) => e.cycle),
    end: cycle,
    levels,
    state,
    signals,
    uart,
    text,
    LED1,
    LED2,
    latency,
    simavr: { ...simavr, latency: nativeLatency },
  }
})
const [busy, fast, , , , open] = records
assert.deepEqual(busy.requested, fast.requested)
assert.deepEqual(fast.signals, open.signals)
assert.deepEqual(fast.uart, open.uart)
assert.ok(fast.LED2 > 0 && open.LED2 === 0)
const range = (a: number[]) => [Math.min(...a), Math.max(...a)]
console.log(size, flash)
console.log({
  counts,
  worst,
  latency: range(records.flatMap((r) => r.latency)),
  nativeLatency: range(records.flatMap((r) => r.simavr.latency)),
})
writeFileSync('evidence/interrupts.jsonl', records.map((r) => JSON.stringify(r)).join('\n') + '\n')
