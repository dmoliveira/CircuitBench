import { greenhouse, type Scan } from '../instruments/greenhouse'
import { Lab, type Stimulus } from '../runtime'
import type { Circuit } from '../topology'
import { begin, withSettings } from '../topology/history'

// Compare the fourth scan from two independent resets. All quantities are
// integer Uno ticks. The two programs can reach different instruction edges.
export const pulseOrigin = 80 * 16000
export const pulseLimit = 500 * 16
export const pulses = [
  { label: 'Early', offset: 100 * 16, width: 100 * 16 },
  { label: 'Middle', offset: 190 * 16, width: 100 * 16 },
  { label: 'Late', offset: 300 * 16, width: 150 * 16 },
  { label: 'Wide', offset: 100 * 16, width: 350 * 16 },
  { label: 'Edge', offset: 2226, width: 1792 },
]
export type Pulse = { offset: number; width: number }
export type Trial = { applied: Stimulus[]; scans: Scan[]; end: number }
export type Comparison = { requested: Stimulus[]; trials: [Trial, Trial] } | { unavailable: string }

export function timingCircuit(c: Circuit, inputs: Record<string, number>) {
  return withSettings(begin(c), { ...inputs, DS1: 3 }).current
}

// Lab.advance settles the ADC before applying any control on the same tick.
// Use (open, close] for a hold, even if both edges landed on one boundary.
export function openAt(trial: Trial, tick: number) {
  return trial.applied[0].cycle < tick && tick <= trial.applied[1].cycle
}

export function compareSampling(circuit: Circuit, pulse: Pulse, images: [string, string]): Comparison {
  if (
    circuit.board !== 'uno' ||
    !circuit.parts.some((p) => p.id === 'DS1' && p.kind === 'dip' && p.setting === 3)
  )
    return { unavailable: 'Fit the two-pole DIP switch DS1 on the Uno bench to try this experiment.' }
  const { offset, width } = pulse
  if (
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > pulseLimit ||
    !Number.isInteger(width) ||
    width < 1 ||
    width > pulseLimit
  )
    return { unavailable: 'Choose an offset and a positive duration up to 500 µs.' }
  const requested = [
    { id: 'DS1', cycle: pulseOrigin + offset, value: 0 },
    { id: 'DS1', cycle: pulseOrigin + offset + width, value: 3 },
  ]
  function measure(image: string): Trial {
    const lab = new Lab(circuit, image)
    lab.events = requested.slice()
    lab.advance(130 * 16000)
    const frame = lab.frame(true)
    const { scans, skipped, clipped } = greenhouse(frame)
    if (skipped || clipped || scans.length !== 6 || scans.some((s, i) => s.event !== 2 * i + 1))
      throw Error('Could not pair all six A4 → A5 reads with D8. Check the scan pin and its wiring.')
    return { applied: frame.log, scans, end: frame.cycle }
  }
  return { requested, trials: [measure(images[0]), measure(images[1])] }
}
