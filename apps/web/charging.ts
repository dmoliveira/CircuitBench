import type { ChargePath, ChargePoint } from '../../packages/lessons/charging'
import { format } from './multimeter'

export function duration(ticks: number) {
  const n = ticks / 16
  if (n < 1) return `${Number((n * 1000).toPrecision(5))} ns`
  if (n < 1000) return `${Number(n.toPrecision(6))} µs`
  if (n >= 1e6) return `${Number((n / 1e6).toPrecision(6))} s`
  return `${(n / 1000).toFixed(3)} ms`
}

export function gap(volts: number) {
  return format(volts, 'V').replace('-', '−')
}

export function chargeResult(path: ChargePath, point: ChargePoint) {
  const { offset, exact, r, cap } = path
  const { tick, volts, amps, ideal, error } = point
  const at = exact ? 'at τ' : 'after τ'
  return {
    source: `RC · A0 ${at} · ${duration(offset)}`,
    value: `${volts.toFixed(6)} V`,
    detail: `R1 ${r.value} Ω · C1 ${cap.value} µF · R1 → A0 ${format(amps, 'A')} · Continuous ${ideal.toFixed(6)} V · Difference ${gap(error)}`,
    tick,
  }
}
