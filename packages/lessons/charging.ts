import { capacitorStep, type Frame } from '../runtime/frame'
import type { Circuit, Topology } from '../topology'
import { midpoint } from './midpoint'

export const atTau = -5 * Math.expm1(-1)

// Round up to a real scheduled solve. A fractional τ can lie between two
// trace entries; the displayed error must use the actual observation time.
function grid(ticks: number) {
  const steps = ticks / capacitorStep
  return Math.max(1, Math.ceil(steps - Number.EPSILON * steps)) * capacitorStep
}

export function chargePath(c: Circuit, t: Topology) {
  const branch = midpoint(c, t)
  if (!branch || c.parts.length !== 2) return
  const r = branch('R1', '5V', 'A0')
  const cap = branch('C1', 'A0', 'GND', 'capacitor')
  if (!r || !cap) return
  // Resistance in Ω × capacitance in µF gives microseconds.
  const tau = r.part.value * cap.part.value * 16
  const offset = grid(tau)
  const five = grid(5 * tau)
  return {
    r: r.part,
    cap: cap.part,
    reversed: r.reversed,
    tau,
    offset,
    five,
    exact: Math.abs(offset - tau) <= Number.EPSILON * tau,
    exactFive: Math.abs(five - 5 * tau) <= Number.EPSILON * 5 * tau,
  }
}
export type ChargePath = NonNullable<ReturnType<typeof chargePath>>

function observation(f: Frame, offset: number) {
  const tick = f.changeTick + offset
  if (f.cycle < tick) return
  // A stopped CPU may have finished an instruction after the solve. Do not
  // substitute that time, a prior ADC hold or a prediction for a lost sample.
  const point = f.trace.find((s) => s.cycle === tick)
  if (!point || point.values['I:A0'] !== 0) return
  const { A0: volts, R1: current } = point.values
  if (volts == null || current == null || !Number.isFinite(volts) || !Number.isFinite(current)) return
  return { tick, volts, current }
}

export function chargePoint(path: ChargePath, f: Frame) {
  if (f.error || f.drive.A0 !== 'Z') return
  const { offset, tau, reversed, five } = path
  const point = observation(f, offset)
  if (!point) return
  const { tick, volts, current } = point
  const ideal = -5 * Math.expm1(-offset / tau)
  const amps = reversed ? -current : current
  // Require both sides of an observed crossing, and ignore charge cycles
  // from the circuit before the last edit, even at a shared tick.
  const first = f.trace.find((s, i, trace) => {
    const prev = trace[i - 1]
    return (
      s.cycle > f.changeTick &&
      prev?.cycle >= f.changeTick &&
      prev.values.A0 != null &&
      prev.values.A0 < atTau &&
      s.values.A0 != null &&
      s.values.A0 >= atTau
    )
  })
  const crossing = first && first.cycle - f.changeTick
  const later = five > offset ? observation(f, five) : undefined
  return { tick, volts, amps, ideal, error: volts - ideal, crossing, later }
}
export type ChargePoint = NonNullable<ReturnType<typeof chargePoint>>

// Closed-form prediction for a fixed backward-Euler step, plus any shorter
// final interval. This is a worksheet calculation, never a bench reading.
export function predictedCharge({ offset, tau }: ChargePath, step: number) {
  const steps = Math.floor(offset / step)
  return -5 * Math.expm1(-steps * Math.log1p(step / tau) - Math.log1p((offset % step) / tau))
}

// Bound one synchronous worker request to 20 ms. Longer experiments can
// still run normally. Never jump past the measurement and evict it.
export function chargeTarget(path: ChargePath, f: Frame, point?: ChargePoint) {
  if (f.cycle && !f.paused) return
  const tick = f.changeTick + path.offset
  const end = f.changeTick + path.five
  const limit = 2000 * capacitorStep
  if (tick > f.cycle) {
    if (tick - f.cycle <= limit) return { until: tick, label: 'Step to τ' }
  } else if (point) {
    if (point.volts < atTau && !point.crossing && f.cycle < tick + capacitorStep)
      return { until: tick + capacitorStep, label: `+${capacitorStep / 16} µs` }
    if (end > f.cycle && end - tick <= limit)
      return { until: end, label: path.exactFive ? 'Step to 5τ' : 'Step past 5τ' }
  }
}
