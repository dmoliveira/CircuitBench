import { freshConversion } from '../../packages/instruments/adc'
import type { ButtonSteps } from '../../packages/lessons/button'
import type { Frame } from '../../packages/runtime/frame'
import { validateCircuit } from '../../packages/schema/project'
import { profiles, type Board, type Circuit, type Topology } from '../../packages/topology'
import { current, voltage } from './branches'
import { ranges, setting } from './LiveControl'
import { readMeter, type MeterState, type meterPaths } from './multimeter'

export type Bench = {
  c: Circuit
  t: Topology
  f: Frame
  meter: MeterState
  paths: ReturnType<typeof meterPaths>
  press?: ButtonSteps['light']
}

// The same wiring can be measured at different input positions. Layout,
// colours, live controls and instrument settings aren't wiring revisions.
export function circuitIdentity({ board, parts, wires }: Circuit) {
  return JSON.stringify([
    board,
    parts.map(({ id, kind, value, pins }) => [id, kind, value, pins]),
    wires.map(({ id, pins }) => [id, pins]),
  ])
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

export function measurements({ c, t, f, press, meter, paths }: Bench) {
  const options: { source: string; reading?: Reading; reason?: string }[] = []
  const { input, output } = profiles[c.board]
  if (press && f.cycle) {
    const source = `Last press · ${press.id}`
    options.push({
      source,
      reading: {
        source,
        value: current(press.amps),
        detail: `${input} ${voltage(press.input)} · ${output} ${voltage(press.output)}`,
        tick: press.tick,
      },
    })
  }
  const controls = c.parts.filter((p) => ranges[p.kind] || p.kind === 'dip' || p.kind === 'toggle')
  const control = controls.length === 1 ? controls[0] : undefined
  const condition = control
    ? ` · ${control.id} ${setting(control, f)}${ranges[control.kind]?.unit ?? ' (switch mask)'}`
    : ''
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
          detail: `10-bit · Vref ${s.reference} V${condition}`,
          tick: s.cycle,
        },
      })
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
      reading: { source, value: m.display, detail: detail + condition, tick: f.cycle },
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
          r.circuit.board === board &&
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
