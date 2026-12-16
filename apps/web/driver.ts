import type { ScopePairs } from '../../packages/instruments/setup'
import { driverReading } from '../../packages/lessons/driver'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Topology } from '../../packages/topology'
import { voltage } from './branches'
import { format } from './multimeter'

// Show the precision of the scope cursor alongside the estimate made
// before rounding. Keep the actual polarity in both notes and results.
export function driverExperiment(c: Circuit, t: Topology, f: Frame, pairs: ScopePairs) {
  const data = driverReading(c, t, f, pairs)
  const { resistor, estimate, reason, drops } = data
  const source = 'D8 · Output resistance'
  const labels = drops.map((v) => (v == null && f.cycle ? 'No signal' : voltage(v)))
  const rounded = estimate?.rounded == null ? 'Unresolved' : `${estimate.rounded.toFixed(2)} Ω`
  const reading = estimate &&
    resistor && {
      source,
      value: `${estimate.ohms.toFixed(2)} Ω`,
      detail: [
        `R1 ${resistor.value} Ω`,
        ...pairs.map(([pin, ref], i) => `${pin}−${ref} ${labels[i]}`),
        `D8 supplies ${format(estimate.current, 'A')}`,
        `Rounded: ${rounded}`,
      ].join(' · '),
      tick: f.cycle,
    }
  return { ...data, labels, rounded, option: { source, reason, reading } }
}
