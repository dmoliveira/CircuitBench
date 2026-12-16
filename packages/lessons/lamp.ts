import type { Frame } from '../runtime'
import type { Circuit, Topology } from '../topology'

export const paths = {
  closed: 'Forward current',
  open: 'Open return',
  reverse: 'Reversed LED',
  bypass: 'Bypassed LED',
}
export type LampTrial = { name: string; end: number; choice?: keyof typeof paths }
export type Repair =
  { kind: 'return'; pins: [string, string] } | { kind: 'reverse'; pins: [string, string] }
export type CheckSummary = { passed: number; total: number; issue?: string; repair?: Repair }

export function checkStatus(summary: CheckSummary) {
  const { passed, total } = summary
  return `${passed === total ? 'Passed' : 'Needs repair'} · ${passed}/${total} patterns`
}

// A case name, a HIGH on D8 or the TX line alone can never pass the check.
// Only evaluate the paused experiment and demand matching electrical evidence.
export function lampResult(c: Circuit, t: Topology, f: Frame, trial: LampTrial) {
  const led = c.parts.find((p) => p.kind === 'led')
  const resistor = c.parts.find((p) => p.kind === 'resistor')
  const { volts, logic, amps } = f.reading
  if (!f.paused || f.cycle !== trial.end || !led || !resistor || logic.D8 !== 1) return
  const [a, k] = led.pins
  const anode = volts[a],
    cathode = volts[k]
  const i = amps[led.id],
    load = amps[resistor.id]
  if (anode == null || i == null || load == null) return
  if (i > 1e-6 && cathode != null && anode > cathode && Math.abs(load - i) < 1e-9)
    return { path: 'closed', reason: 'R1 and the LED carry the same forward current.' } as const
  if (Math.abs(i) > 1e-9) return
  if (anode > led.value && cathode === null)
    return {
      path: 'open',
      reason: 'The anode is high but the cathode floats. There is no return path.',
    } as const
  if (cathode != null && anode < cathode - 0.2)
    return {
      path: 'reverse',
      reason: 'The cathode is above the anode. The LED is reverse biased.',
    } as const
  if (t.net(a) === t.net(k) && load > 1e-6)
    return {
      path: 'bypass',
      reason: 'Both leads share one conductor. Current through R1 goes around the LED.',
    } as const
}
