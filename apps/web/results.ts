import { adcScale, freshConversion } from '../../packages/instruments/adc'
import type { ScopePairs } from '../../packages/instruments/setup'
import { bridgePath, bridgeReading } from '../../packages/lessons/bridge'
import { lampPath, type ButtonSteps, type LampReference } from '../../packages/lessons/button'
import { dividerPair, dividerReading, type DividerState } from '../../packages/lessons/divider'
import { chargePath, chargePoint } from '../../packages/lessons/charging'
import { filterExperiment, filterPath } from '../../packages/lessons/filter'
import { ledcExperiment } from '../../packages/lessons/ledc'
import { compareLines, printLines, printResult } from '../../packages/lessons/print'
import { spiComparison } from '../../packages/lessons/spi'
import {
  latencyPath,
  latencyReading,
  latencyTable,
  type LatencyHistory,
} from '../../packages/lessons/latency'
import type { Frame } from '../../packages/runtime/frame'
import { validateCircuit } from '../../packages/schema/project'
import { profiles, type Board, type Circuit, type Topology } from '../../packages/topology'
import { current, voltage } from './branches'
import { bridgeResult } from './bridge'
import { chargeResult } from './charging'
import { condition } from './conditions'
import { dividerResult, loadEffect } from './divider'
import { driverExperiment } from './driver'
import { filterCircuit, filterDifference, filterResult } from './filter'
import { latencyCircuit, latencyResult } from './latency'
import { ledcResult } from './ledc'
import { ranges } from './LiveControl'
import { format, readMeter, type MeterState, type meterPaths } from './multimeter'
import { rgbReading } from './rgb'

export type Bench = {
  c: Circuit
  t: Topology
  f: Frame
  meter: MeterState
  paths: ReturnType<typeof meterPaths>
  press?: ButtonSteps['light']
  earlier: boolean
  reference?: LampReference
  divider?: DividerState
  charging?: boolean
  driver?: ScopePairs
  bridge?: boolean
  filter?: { before?: Frame }
  latency?: LatencyHistory
  printing?: boolean
  shifting?: boolean
}

type Reading = { source: string; value: string; detail: string; tick: number }
export type Observation = Reading & {
  circuit: Circuit
  revision: string
  firmware: string
  imageHash: string
  engine: string
  build: string
}

export function observe(
  reading: Reading,
  circuit: Circuit,
  revision: string,
  { firmware, imageHash }: Pick<Observation, 'firmware' | 'imageHash'>,
  build: string,
): Observation {
  const { engine, version } = profiles[circuit.board]
  return { ...reading, circuit, revision, imageHash, firmware, engine: `${engine} · v${version}`, build }
}

function pressReading(c: Circuit, press: LampReference['light'], earlier: boolean): Reading {
  const { input, output } = profiles[c.board]
  const led = c.parts.find((p) => p.id === press.id)
  const resistors = c.parts.filter((p) => p.kind === 'resistor')
  const [r] = resistors
  const load = led && resistors.length === 1 ? ` · ${r.id} ${r.value} Ω · ${led.value} V knee` : ''
  return {
    source: `${earlier ? 'Earlier' : 'Last'} press · ${press.id}`,
    value: current(press.amps),
    detail: `${input} ${voltage(press.input)} · ${output} ${voltage(press.output)}${load}`,
    tick: press.tick,
  }
}

// Pair only measured states on the lesson paths. Examples and calculated
// predictions are never data sources for a result sheet.
export function pairedReadings({
  c,
  t,
  f,
  press,
  reference,
  earlier,
  divider,
  filter,
  latency,
  printing,
  shifting,
}: Bench) {
  if (shifting) {
    const { pair } = spiComparison(c, t, f)
    if (!pair) return
    return {
      action: 'Capture both orders',
      title: 'SPI · same wire samples, two bit orders',
      detail: pair.readings.map((r) => r.value).join(' → '),
      items: pair.readings.map((reading) => ({ reading, circuit: c })),
    }
  }
  if (printing) {
    const rows = printLines(f)
    const title = compareLines(rows)
    if (!title) return
    return {
      action: 'Capture both lines',
      title,
      detail: rows.map((r) => printResult(r).value).join(' → '),
      items: rows.map((r) => ({ reading: printResult(r), circuit: c })),
    }
  }
  if (latency && latencyPath(c, t)) {
    const { reading } = latencyReading(f)
    if (!reading?.ms) return
    const rows = latencyTable(latency, reading)
    const first = rows[1]
    const last = rows[12]
    if (!first || !last) return
    return {
      action: 'Capture both delays',
      title: 'D8 ↑ → D · S1 at 1 ms and 12 ms',
      detail: `${latencyResult(first).value} → ${latencyResult(last).value} · 1 ms closure`,
      items: [first, last].map((r) => ({ reading: latencyResult(r), circuit: latencyCircuit(c, r) })),
    }
  }
  if (filter?.before) {
    const path = filterPath(c, t)
    if (!path) return
    const { closed, open } = filterExperiment(path, f, filter.before)
    if (!closed || !open) return
    return {
      action: 'Capture both filters',
      title: `A1 ripple · S1 closed → open · RV1 ${closed.wiper}%`,
      detail: filterDifference(closed, open),
      items: [closed, open].map((r) => ({ reading: filterResult(r), circuit: filterCircuit(c, r) })),
    }
  }
  if (divider?.before) {
    const now = dividerReading({ c, t, f })
    const pair = now && dividerPair(now, divider.before)
    if (!pair) return
    const { bare, loaded } = pair
    // Keep A and B in the same order as the comparison table, even when
    // the student began in Lab 06 and lifted R3 to take the second reading.
    return {
      action: 'Capture both loads',
      title: `No R3 ${format(bare.volts, 'V')} · With R3 ${format(loaded.volts, 'V')}`,
      detail: loadEffect(bare, loaded),
      items: [bare, loaded].map((r) => ({ reading: dividerResult(r), circuit: r.circuit })),
    }
  }
  if (!reference || !press || c.board !== 'c3') return
  const path = lampPath(c, t)
  if (!path || path.led.id !== press.id) return
  const uno = pressReading(reference.circuit, reference.light, reference.earlier)
  const c3 = pressReading(c, press, earlier)
  const matched = reference.ohms === path.resistor.value && reference.knee === path.led.value
  return {
    action: 'Capture both presses',
    title: `Uno ${uno.value} · C3 ${c3.value}`,
    detail: matched ? 'Same resistance and LED knee.' : 'The resistor or LED knee also differs.',
    items: [
      { reading: uno, circuit: reference.circuit },
      { reading: c3, circuit: c },
    ],
  }
}

export function measurements({
  c,
  t,
  f,
  press,
  earlier,
  meter,
  paths,
  divider,
  charging,
  driver,
  bridge,
  filter,
  latency,
  printing,
  shifting,
}: Bench) {
  const options: { source: string; reading?: Reading; reason?: string; circuit?: Circuit }[] = []
  if (shifting) {
    const { pair, reason } = spiComparison(c, t, f)
    if (pair) {
      for (const reading of pair.readings) options.push({ source: reading.source, reading })
    } else options.push({ source: 'SPI · bit order', reason })
  }
  if (printing) {
    const rows = printLines(f)
    for (const row of rows) {
      const reading = printResult(row)
      options.push({ source: reading.source, reading })
    }
    if (!rows.length)
      options.push({
        source: 'Serial bytes',
        reason: 'Step or pause after a full Print-1 line ending in LF.',
      })
  }
  if (f.ledc) {
    const { reading, reason } = ledcExperiment(c, f)
    if (reading) {
      const item = ledcResult(reading)
      options.push({ source: item.source, reading: item })
    } else options.push({ source: 'IO4 · LEDC', reason })
  }
  if (latency && latencyPath(c, t)) {
    const { reading: r, reason } = latencyReading(f)
    if (r) {
      const reading = latencyResult(r)
      options.push({ source: reading.source, reading, circuit: latencyCircuit(c, r) })
    } else options.push({ source: 'D8 ↑ → D · Serial delay', reason })
  }
  if (filter) {
    const path = filterPath(c, t)
    if (path) {
      const { reading: r, reason } = filterExperiment(path, f)
      if (r) {
        const reading = filterResult(r)
        options.push({ source: reading.source, reading, circuit: filterCircuit(c, r) })
      } else
        options.push({
          source: 'A1 · settled ripple',
          reason: f.cycle ? reason : 'Run the filter first.',
        })
    }
  }
  if (driver && f.cycle) options.push(driverExperiment(c, t, f, driver).option)
  if (bridge && f.cycle) {
    const path = bridgePath(c, t)
    const now = path && bridgeReading(path, f)
    if (now) {
      const reading = bridgeResult(now)
      options.push({ source: reading.source, reading })
    }
  }
  const path = charging && chargePath(c, t)
  if (path) {
    const point = chargePoint(path, f)
    if (point) {
      const reading = chargeResult(path, point)
      options.push({ source: reading.source, reading })
    }
  }
  const sample = divider && dividerReading({ c, t, f })
  if (sample) {
    const reading = dividerResult(sample)
    options.push({ source: reading.source, reading })
  }
  if (press && f.cycle) {
    const reading = pressReading(c, press, earlier)
    options.push({ source: reading.source, reading })
  }
  const controls = c.parts.filter((p) => ranges[p.kind] || p.kind === 'dip' || p.kind === 'toggle')
  const input = controls.length === 1 ? ` · ${condition(controls[0], f)}` : ''
  for (const pin of [...new Set(f.adc.map((s) => s.pin))].sort()) {
    const source = `Latest ADC · ${pin}`
    const s = freshConversion(f, pin)
    if (!s) options.push({ source, reason: `Run until ${pin} samples the new setting or wiring.` })
    else if (s.voltage === null)
      options.push({ source, reason: `${pin} is floating. Its fallback code is not a measurement.` })
    else
      options.push({
        source,
        reading: {
          source,
          value: `${s.voltage.toFixed(6)} V → ${s.code}`,
          detail:
            'reference' in s
              ? `10-bit · Vref ${s.reference} V${input}`
              : `12-bit raw · 0–${profiles.c3.adc.fullScale} V${adcScale(s).clipped ? ' · saturated' : ''}${input}`,
          tick: s.cycle,
        },
      })
  }
  if (f.cycle) {
    for (const part of c.parts) {
      if (part.kind === 'rgb') options.push(rgbReading(part, c.parts, f).option)
    }
  }
  const m = readMeter(c, t, f, meter, paths)
  const source = `Meter · ${m.mode}`
  const detail = m.branch
    ? `${m.branch.name} · ${m.detail}`
    : f.cycle
      ? m.detail
      : `${meter.positive} ↔ ${meter.negative} · ${m.detail}`
  if (['Removed', '—', 'Power off'].includes(m.display))
    options.push({
      source,
      reason: m.display === 'Power off' ? 'Power on to measure current.' : 'Choose a connected probe.',
    })
  else
    options.push({
      source,
      reading: { source, value: m.display, detail: detail + input, tick: f.cycle },
    })
  return options
}

export type Result = { prediction: string; readings: Observation[]; explanation: string }
export const blankResult: Result = { prediction: '', readings: [], explanation: '' }
export const limits = { prediction: 180, explanation: 360 }
const key = (num: number) => `cb-result-1-${num}`
const memory = new Map<number, Result>()

// A draft belongs to the lesson in this tab, never the shared project library.
// Restore only bounded text and validated wiring for the thumbnail.
export function openResult(num: number, board: Board) {
  const pending = memory.get(num)
  if (pending) return { draft: pending, temporary: true }
  try {
    const saved = sessionStorage.getItem(key(num))
    if (!saved) return { draft: blankResult, temporary: false }
    const draft: Result = JSON.parse(saved)
    const text = (s: string, max: number) => typeof s === 'string' && s.length <= max
    const digest = (s: string) => text(s, 64) && /^[a-f0-9]{64}$/.test(s)
    if (
      text(draft.prediction, limits.prediction) &&
      text(draft.explanation, limits.explanation) &&
      Array.isArray(draft.readings) &&
      draft.readings.length <= 2 &&
      draft.readings.every(
        (r) =>
          (r.circuit.board === board || (board === 'c3' && r.circuit.board === 'uno')) &&
          validateCircuit(r.circuit) &&
          digest(r.revision) &&
          digest(r.imageHash) &&
          Number.isSafeInteger(r.tick) &&
          r.tick >= 0 &&
          [r.source, r.value, r.detail, r.firmware, r.engine, r.build].every((s) => text(s, 160)),
      )
    )
      return { draft, temporary: false }
  } catch {
    // Blocked storage and unreadable drafts must not prevent measurement.
  }
  return { draft: blankResult, temporary: true }
}

export function saveResult(num: number, draft: Result) {
  try {
    if (draft === blankResult) sessionStorage.removeItem(key(num))
    else sessionStorage.setItem(key(num), JSON.stringify(draft))
    memory.delete(num)
    return { draft, temporary: false }
  } catch {
    memory.set(num, draft)
    return { draft, temporary: true }
  }
}
