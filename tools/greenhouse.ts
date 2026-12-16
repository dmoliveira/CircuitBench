// Lab 29. Use separate DC decks for the dividers and the display. Drive
// stock simavr with those divider solutions, never the browser's ADC log.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import manifest from '../fixtures/firmware/manifest.json'
import { parseHex } from '../packages/board-uno/hex'
import { greenhouse } from '../packages/instruments/greenhouse'
import { greenhouseClass } from '../packages/lessons/classroom'
import { Lab, type Stimulus } from '../packages/runtime'

const base = 'fixtures/firmware/Greenhouse'
const hex = readFileSync(base + '.hex', 'utf8')
const image = parseHex(hex)
const flash = image.bytes.subarray(0, image.size)
const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
assert.equal(sha(readFileSync(`${base}/Greenhouse.ino`)), manifest.Greenhouse.source)
for (const ext of ['hex', 'elf'] as const)
  assert.equal(sha(readFileSync(`${base}.${ext}`)), manifest.Greenhouse[ext])
const ngspice = execFileSync('ngspice', ['--version'], { encoding: 'utf8', timeout: 4000 }).match(
  /ngspice-\d+/,
)?.[0]
assert.ok(ngspice)

function solve(deck: string[], probes: string[]) {
  const input = [
    'Greenhouse DC operating points',
    'Vrail rail 0 5',
    ...deck,
    '.control',
    'set numdgt=16',
    'op',
    ...probes.map((p) => `print ${p}`),
    'quit',
    '.endc',
    '.end',
    '',
  ].join('\n')
  const output = execFileSync('ngspice', ['-n', '-b'], { input, encoding: 'utf8', timeout: 5000 })
  const values = [...output.matchAll(/^(\S+) = (\S+)$/gm)]
  assert.deepEqual(
    values.map((m) => m[1]),
    probes,
  )
  return values.map((m) => Number(m[2]))
}

function dividers(events: Stimulus[]) {
  const deck: string[] = [],
    probes: string[] = []
  const settings: Record<string, number> = { LDR1: 10, NTC1: 25, DS1: 3 }
  const rows = [undefined, ...events].map((event, i) => {
    if (event) settings[event.id] = event.value
    const { LDR1, NTC1, DS1 } = settings
    const sensors = [`10000*pow(${LDR1}/10,-0.7)`, `10000*exp(3950*(1/(${NTC1}+273.15)-1/298.15))`]
    sensors.forEach((law, j) => {
      const k = 2 * i + j
      deck.push(`Rs${k} rail n${k} {${law}}`, `Rref${k} n${k} bottom${k} 10000`)
      if (DS1 & (1 << j)) deck.push(`Rswitch${k} bottom${k} 0 0.1`)
      probes.push(`v(n${k})`, `@rs${k}[i]`)
    })
    return { tick: event?.cycle ?? 0, LDR1, NTC1, DS1 }
  })
  const dc = solve(deck, probes)
  return rows.map((row, i) => ({
    ...row,
    volts: [dc[4 * i], dc[4 * i + 2]],
    amps: [dc[4 * i + 1], dc[4 * i + 3]],
  }))
}

// Each row drives a separate, unloaded 25 Ω GPIO model. The missing W7
// disconnects the driver; no artificial leakage path across the open leg.
function display(masks: number[], missing: boolean) {
  const deck: string[] = [],
    probes: string[] = []
  masks.forEach((mask, i) => {
    for (let j = 0; j < 8; j++) {
      const k = i * 8 + j
      const src = mask & (1 << j) ? 'rail' : '0'
      deck.push(`Rd${k} ${src} p${k} 25`)
      probes.push(`v(p${k})`, `@rd${k}[i]`)
      if (missing && j === 6) continue
      deck.push(`R${k} p${k} led${k} 1000`, `B${k} led${k} 0 i=max(0,(v(led${k})-2)/10)`)
    }
  })
  const dc = solve(deck, probes)
  return masks.map((_, i) => dc.slice(i * 16, i * 16 + 16))
}

const adc = (v: number) => Math.max(0, Math.min(1023, Math.floor((1024 * v) / 5)))
function native(stimuli: ReturnType<typeof dividers>, end: number, matchCodes: boolean) {
  // The second run deliberately changes voltages to the lowest integer
  // millivolt in each corresponding 1023-scale bin. Deadlines stay fixed.
  const mv = (v: number) => (matchCodes ? Math.ceil((adc(v) * 5000) / 1023) : Math.round(1000 * v))
  const inputs = stimuli.map((s) => [s.tick, ...s.volts.map(mv)])
  const log = execFileSync('build/greenhouse-ref', [base + '.elf'], {
    input: [end, ...inputs.map((row) => row.join(' '))].join('\n') + '\n',
    timeout: 12000,
    encoding: 'utf8',
  })
  assert.ok(readFileSync('build/greenhouse.flash').equals(flash))
  function rows(key: string) {
    return [...log.matchAll(new RegExp(`^(\\d+) ${key} (\\d+)(?: (\\d+))?$`, 'gm'))].map((m) =>
      m
        .slice(1)
        .filter((s) => s !== undefined)
        .map(Number),
    )
  }
  const applied = rows('INPUT'),
    channel = rows('ADC'),
    done = rows('DONE')
  assert.equal(applied.length, inputs.length)
  applied.forEach(([tick, ...v], i) => {
    assert.deepEqual(v, inputs[i].slice(1))
    assert.ok(tick >= inputs[i][0] && tick <= inputs[i][0] + 4)
  })
  assert.equal(channel.length, done.length)
  const samples = channel.map(([tick, pin], i) => {
    assert.equal(pin, 4 + (i % 2))
    const input = applied.filter(([t]) => t < tick).at(-1)!
    const [ready, code] = done[i]
    // Preserve the pinned engine's same-tick completion as an observation.
    assert.equal(ready, tick)
    assert.equal(code, Math.floor((input[pin - 3] * 1023) / 5000))
    return [tick, ready, code]
  })
  return { applied, samples, markers: rows('D8'), uart: rows('UART') }
}

function verify({ samples, markers, uart }: Omit<ReturnType<typeof native>, 'applied'>) {
  assert.deepEqual(markers[0].slice(1), [0, 0])
  assert.equal(samples.length, 2 * (markers.length - 1))
  const lines = String.fromCharCode(...uart.map(([, b]) => b)).split('\r\n')
  assert.equal(lines.pop(), '')
  assert.equal(lines.length, markers.length - 1)
  let valid = 0,
    hot = false
  const patterns = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111]
  return lines.map((line, i) => {
    const [a, b] = samples.slice(i * 2, i * 2 + 2)
    const [tick, level, mask] = markers[i + 1]
    assert.ok(markers[i][0] < a[0] && a[0] <= a[1] && a[1] < b[0] && b[0] <= b[1] && b[1] < tick)
    assert.equal(level, 1 - (i % 2))
    const light = a[2],
      heat = b[2]
    const faults = [light, heat].flatMap((code, j) => (code < 16 || code >= 1008 ? [` A${4 + j}`] : []))
    valid = faults.length ? 0 : valid + 1
    if (valid && (heat >= 620 || heat <= 567)) hot = heat >= 620
    const band = [250, 390, 512, 633, 773, 853, 911, 961, 984].filter((n) => n <= light).length
    const digit = valid === 0 ? 'E' : valid === 1 ? 'C' : String(band) + (hot ? '.' : '')
    assert.equal(mask, valid === 0 ? 121 : valid === 1 ? 57 : patterns[band] + (hot ? 128 : 0))
    assert.equal(line, `A4=${light} A5=${heat} ${digit}${faults.join('')}`)
    return mask
  })
}

const pins = ['D3', 'D2', 'A2', 'A1', 'A0', 'D4', 'D5', 'A3']
const segments = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP']
function numeric(x: number | null) {
  assert.ok(x !== null && Number.isFinite(x))
  return x
}
let maxV = 0,
  maxA = 0,
  branches = 0,
  inputs = 0,
  scans = 0,
  rawCodeDiff = 0,
  rawMaskDiff = 0,
  pairedBytes = 0
const runs = []
const cases = greenhouseClass.experiments
for (const [index, experiment] of [...cases, cases[5]].entries()) {
  const { circuit, events, end } = experiment.build()
  const control = index === cases.length
  const name = control ? '06 control · both open at 80.150 ms' : experiment.name
  if (control) events[2].cycle -= 640
  const solutions = dividers(events)
  const raw = native(solutions, end, false)
  const matched = native(solutions, end, true)
  const lab = new Lab(circuit, hex)
  lab.events = events.slice()
  lab.advance(end)
  const f = lab.frame()
  assert.equal(f.cycle, end)
  assert.deepEqual(
    f.log.map(({ id, value }) => [id, value]),
    events.map(({ id, value }) => [id, value]),
  )
  const result = greenhouse(f)
  assert.equal(result.skipped, 0)
  const stimulus = solutions.map(({ tick, LDR1, NTC1, DS1, volts, amps }, i) => {
    const applied = i ? f.log[i - 1].cycle : 0
    assert.ok(applied >= tick && applied <= tick + 4)
    // Only the final state at a shared input tick can persist until a hold.
    if (f.log[i]?.cycle !== applied) {
      const { values: v } = f.trace.filter((r) => r.cycle <= applied).at(-1)!
      for (const j of [0, 1]) {
        maxV = Math.max(maxV, Math.abs(numeric(v[`A${j + 4}`]) - volts[j]))
        // DS1.1 runs from the grounded e row to f26; DS1.2 has the opposite sign.
        for (const current of j ? [v.NTC1, v.R10, v.DS1B] : [v.LDR1, v.R9, -numeric(v.DS1)])
          maxA = Math.max(maxA, Math.abs(numeric(current) - amps[j]))
        inputs++
      }
    }
    return [tick, applied, LDR1, NTC1, DS1, ...volts, ...amps]
  })
  const start = f.trace.find((s) => s.bits.D8 === 0)!
  assert.ok(pins.every((pin) => start.bits[pin] === 0))
  const avr8js = {
    samples: f.adc.map((s, i) => {
      assert.equal(s.pin, `A${4 + (i % 2)}`)
      const nominal = stimulus.filter((row) => row[1] < s.cycle).at(-1)![5 + (i % 2)]
      maxV = Math.max(maxV, Math.abs(nominal - numeric(s.voltage)))
      assert.equal(s.code, adc(nominal))
      return [s.cycle, s.ready, s.code]
    }),
    markers: [
      [start.cycle, 0, 0],
      ...result.scans.map((s) => [
        s.tick,
        Number(f.trace.find((r) => r.cycle === s.tick)!.bits.D8),
        s.high!,
      ]),
    ],
    uart: f.serial.map(({ cycle, byte }) => [cycle, byte]),
  }
  const masks = verify(avr8js),
    observed = verify(raw),
    translated = verify(matched)
  const differences = (a: number[], b: number[]) => a.flatMap((n, i) => (n === b[i] ? [] : [i + 1]))
  const codes = (s: typeof avr8js) => s.samples.map((r) => r[2])
  const bytes = (s: typeof avr8js) => s.uart.map((r) => r[1])
  const codeDiff = differences(codes(avr8js), codes(raw)),
    maskDiff = differences(masks, observed)
  const matchedDiff = differences(masks, translated)
  assert.deepEqual(differences(codes(avr8js), codes(matched)), index === 5 ? [8] : [])
  assert.deepEqual(matchedDiff, index === 5 ? [4, 5] : [])
  if (index !== 5) {
    assert.deepEqual(bytes(avr8js), bytes(matched))
    if (!control) pairedBytes += avr8js.uart.length
  }
  if (!control) {
    scans += masks.length
    rawCodeDiff += codeDiff.length
    rawMaskDiff += maskDiff.length
  }
  const spice = display(masks, index === 6)
  const electrical = result.scans.map((s, i) => {
    const { values: v } = f.trace.find((r) => r.cycle === s.tick)!
    let lit = 0
    const actual = pins.flatMap((pin, j) => {
      const voltage = numeric(v[pin]),
        amps = numeric(v['DIS1' + segments[j]])
      maxV = Math.max(maxV, Math.abs(spice[i][j * 2] - voltage))
      maxA = Math.max(maxA, Math.abs(spice[i][j * 2 + 1] - amps))
      if (spice[i][j * 2 + 1] > 1e-9) lit |= 1 << j
      branches++
      return [voltage, amps]
    })
    assert.equal(lit, s.lit)
    return { tick: s.tick, lit, actual, ngspice: spice[i] }
  })
  console.log(
    name,
    'raw code / mask differences',
    codeDiff.length,
    maskDiff.length,
    'matched-code mask differences',
    matchedDiff.length,
  )
  runs.push({ name, end, stimulus, avr8js, raw, matched, codeDiff, maskDiff, matchedDiff, electrical })
}
assert.ok(maxV < 1e-9 && maxA < 1e-12)
const summary = {
  scans,
  rawCodeDiff,
  rawMaskDiff,
  pairedBytes,
  includingControl: { inputs, branches, maxV, maxA },
}
console.log(summary)
const evidence = {
  version: { ngspice, avr8js: '0.21.1', simavr: 'v1.7' },
  clockHz: 16000000,
  firmware: { ...manifest.Greenhouse, flash: sha(flash) },
  summary,
  columns: {
    stimulus: 'request tick, lab tick, lx, °C, DIP mask, ngspice A4 V, A5 V, light A, heat A',
    raw: 'simavr nearest mV',
    matched: 'simavr mV shifted to equivalent code bins; same deadlines',
    applied: 'simavr tick, A4 mV, A5 mV',
    samples: 'hold/trigger tick, ready tick, code; alternating A4, A5',
    markers: 'tick, D8, high mask including initial low',
    uart: 'tick, byte',
    differences: 'one-based conversion (codeDiff) or scan (maskDiff, matchedDiff)',
    electrical: 'alternating GPIO V, LED A in a..g,dp order',
  },
  runs,
}
writeFileSync(
  'evidence/greenhouse.json',
  JSON.stringify(evidence, null, 2).replace(
    /\[\s*(-?\d[\d.e+-]*(?:,\s+-?\d[\d.e+-]*)*)\s*\]/g,
    (_, values: string) => '[' + values.replace(/\s+/g, ' ') + ']',
  ) + '\n',
)
