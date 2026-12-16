// Run after sampling-replays.mjs and simavr-order.py. Browser measurements
// come from offline imports; native inputs use only the requested deadlines.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import manifest from '../fixtures/firmware/manifest.json'
import type { Conversion } from '../packages/board-uno/adc'
import { pulses, pulseOrigin, type Trial } from '../packages/lessons/sampling'
import type { Byte, Sample, Stimulus } from '../packages/runtime'
import { observe, program, sha, verify } from './greenhouse-native'

const original = program('Greenhouse'),
  delayed = program('GreenhouseGap')
assert.equal(delayed.source.replace(/^  delayMicroseconds\(160\);.*\n/m, ''), original.source)
const builds = [original, delayed]
const pins = ['D3', 'D2', 'A2', 'A1', 'A0', 'D4', 'D5', 'A3']
type Trace = {
  signals: ({ tPs: string } & Pick<Sample, 'bits' | 'values'>)[]
  hash: string
  endPs: string
  gap: boolean
  serial: Byte[]
  adc: Conversion[]
}
type Report = { requested: Stimulus[]; trials: (Trial & { program: string; hexSha256: string })[] }
function browser(trial: Report['trials'][number], path: string) {
  const trace: Trace = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(trace.hash, trial.hexSha256)
  assert.equal(trace.gap, false)
  assert.equal(BigInt(trace.endPs), BigInt(trial.end) * 62500n)
  const markers: number[][] = []
  for (const { tPs, bits, values } of trace.signals) {
    if (typeof bits.D8 !== 'number' || markers.at(-1)?.[1] === bits.D8) continue
    let mask = 0
    for (const [bit, pin] of pins.entries()) {
      const high = bits[pin]
      assert.ok(high === 0 || high === 1)
      mask |= high << bit
      const segment = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'][bit]
      const reading = values['DIS1' + segment]
      assert.ok(reading != null && Math.abs(reading - (high * 3) / 1035) < 1e-12)
    }
    markers.push([Number(tPs) / 62500, bits.D8, mask])
  }
  assert.deepEqual(
    markers.slice(1).map(([t, , mask]) => [t, mask, mask]),
    trial.scans.map((s) => [s.tick, s.high, s.lit]),
  )
  assert.deepEqual(
    trace.adc,
    trial.scans.flatMap((s) => [s.light, s.heat]),
  )
  const applied = trial.applied.map((e) => e.cycle)
  const samples = trace.adc.map(({ cycle, ready, code, voltage }) => {
    // Model the closed divider independently; a hold uses the state just
    // before a switch change with the same timestamp.
    const open = applied[0] < cycle && applied[1] >= cycle
    const expected = open ? 5 : (5 * 10000.1) / 20000.1
    assert.ok(voltage != null && Math.abs(voltage - expected) < 1e-9)
    assert.equal(code, open ? 1023 : 512)
    return [cycle, ready, code]
  })
  const record = { applied, samples, markers, uart: trace.serial.map((b) => [b.cycle, b.byte]) }
  verify(record)
  return record
}

type Native = ReturnType<typeof observe>
function summary({ signals, serial, interrupts, udre }: Native) {
  verify(signals, serial.queued)
  // Include the collision window in all runs, not just the stalled ones.
  const window = ([tick]: number[]) => tick >= 1294500 && tick < 1297500
  return { ...signals, ...serial, interrupts: interrupts.filter(window), udre: udre.filter(window) }
}

const bytes = (n: { uart: number[][] }) => n.uart.map((r) => r[1])
const codes = (n: { samples: number[][] }) => n.samples.map((r) => r[2])
const masks = (n: { markers: number[][] }) => n.markers.slice(1).map((r) => r[2])
const gap = (n: { samples: number[][] }) => n.samples[7][0] - n.samples[6][0]
const differences = (a: number[], b: number[]) => {
  assert.equal(a.length, b.length)
  return a.flatMap((v, i) => (v === b[i] ? [] : [i + 1]))
}
const records = []
let queued = 0,
  callbackBytes = 0,
  agreedBytes = 0
for (const { label, offset, width } of pulses) {
  const dir = `build/timing-data/${label}/`
  const report: Report = JSON.parse(readFileSync(dir + 'sampling.json', 'utf8'))
  const start = pulseOrigin + offset,
    stop = start + width
  const stimuli = (mv: number) => [
    [0, mv, mv],
    [start, 5000, 5000],
    [stop, mv, mv],
  ]
  assert.deepEqual(
    report.requested.map((s) => [s.cycle, s.value]),
    [
      [start, 0],
      [stop, 3],
    ],
  )
  for (const [i, build] of builds.entries()) {
    const trial = report.trials[i]
    assert.equal(trial.program, build.name)
    assert.equal(trial.hexSha256, manifest[build.name].hex)
    const avr8js = browser(trial, dir + build.name + '.json')
    const end = 130 * 16000
    // 5 V × 10000.1 / 20000.1 = 2500.0125 mV; the lowest millivolt
    // in simavr's code-512 bin is 2503. Same inputs for both ELFs.
    const stock = observe(build, stimuli(2500), end)
    assert.deepEqual(observe(build, stimuli(2500), end, 'stock'), stock)
    const raw = summary(stock)
    const matched = summary(observe(build, stimuli(2503), end))
    const ordered = summary(observe(build, stimuli(2500), end, 'ordered'))
    assert.equal(ordered.queued.length, 0)
    assert.deepEqual(codes(ordered), codes(raw))
    assert.deepEqual(masks(ordered), masks(raw))
    assert.deepEqual(bytes(ordered), [...bytes(raw), ...raw.queued])
    if (!raw.queued.length) assert.deepEqual(raw, ordered)
    else {
      assert.deepEqual(raw.pending.slice(1), [1, 0])
      assert.deepEqual(raw.status.slice(1), [0x62, 0xb8])
      assert.deepEqual(ordered.uart.slice(0, raw.uart.length), raw.uart)
    }
    assert.equal(matched.queued.length, 0)
    const codeDiff = differences(codes(avr8js), codes(matched))
    const maskDiff = differences(masks(avr8js), masks(matched))
    if (!codeDiff.length) {
      assert.deepEqual(maskDiff, [])
      assert.deepEqual(bytes(avr8js), bytes(matched))
      agreedBytes += avr8js.uart.length
    }
    callbackBytes += raw.uart.length
    queued += raw.queued.length
    console.log(
      label,
      build.name,
      'gap',
      gap(avr8js),
      gap(raw),
      gap(matched),
      'matched-bin differences',
      codeDiff,
      maskDiff,
      'queued',
      raw.queued.length,
    )
    records.push({
      label,
      program: build.name,
      flash: sha(build.flash),
      requested: [start, stop],
      avr8js,
      raw,
      matched,
      ordered,
      codeDiff,
      maskDiff,
    })
  }
}
console.log({ callbackBytes, queued, agreedBytes })
writeFileSync('evidence/sampling.jsonl', records.map((r) => JSON.stringify(r)).join('\n') + '\n')
