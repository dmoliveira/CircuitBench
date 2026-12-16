import type { Scan } from '../instruments/greenhouse'
import type { Stimulus } from '../runtime/frame'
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
