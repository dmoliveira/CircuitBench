import type { Frame } from '../../packages/runtime/frame'
import type { Part } from '../../packages/topology'
import { current, mix } from './branches'
import { condition } from './conditions'

// Switches describe the input, not which dies conduct. In particular a high
// output with a disconnected cathode draws no LED current.
export function rgbReading(part: Part, parts: Part[], f: Frame) {
  const { channels, sum, name } = mix(part, f.reading)
  const source = `${part.id} · Total current`
  const ready = !!f.cycle && !f.error && channels.every((ch) => Number.isFinite(f.reading.amps[ch.id]))
  const switches = parts.filter((p) => p.kind === 'toggle' || p.kind === 'dip')
  const reason = !ready
    ? 'Run to measure the LED currents.'
    : f.inputTick === f.cycle
      ? 'Step or Run to read the new inputs.'
      : undefined
  const floating = ready && f.reading.volts[part.pins[1]] === null
  const values = [
    ...channels.map((ch) => `${ch.label} ${current(f.reading.amps[ch.id])}`),
    ...(floating ? [`${part.pins[1]} floating`] : []),
  ]
  // The usual two controls fit in the result sheet. Custom benches can
  // contain many more; keep complete labels and the bounded draft readable.
  const all = [...values, ...switches.map((p) => condition(p, f))].join(' · ')
  const detail = all.length <= 160 ? all : [...values, 'Switch settings omitted'].join(' · ')
  const reading = reason ? undefined : { source, value: current(sum), detail, tick: f.cycle }
  return { channels, sum, name, floating, ready, all, option: { source, reading, reason } }
}
