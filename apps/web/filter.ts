import type { FilterReading } from '../../packages/lessons/filter'
import type { Circuit } from '../../packages/topology'
import { gap } from './charging'

export function filterResult(r: FilterReading) {
  const { rise, fall, next } = r.pulse
  return {
    source: `A1 · S1 ${r.closed ? 'closed' : 'open'} · RV1 ${r.wiper}%`,
    value: `${r.peakToPeak.toFixed(3)} Vpp`,
    detail: `Mean ${r.mean.toFixed(3)} V · RMS ${r.rms.toFixed(3)} V · D9 high ${fall - rise}/${next - rise} ticks · From ${rise}`,
    tick: next,
  }
}

export function filterCircuit(c: Circuit, r: FilterReading) {
  return {
    ...c,
    parts: c.parts.map((p) =>
      p.id === 'S1'
        ? { ...p, setting: Number(r.closed) }
        : p.id === 'RV1'
          ? { ...p, setting: r.wiper }
          : p,
    ),
  }
}

export function filterDifference(closed: FilterReading, open: FilterReading) {
  const change = open.mean - closed.mean
  const ratio = open.peakToPeak / closed.peakToPeak
  const ripple = !Number.isFinite(ratio)
    ? 'Check ripple'
    : `Ripple ${Math.abs(100 * (1 - ratio)).toFixed(1)}% ${ratio <= 1 ? 'lower' : 'higher'}`
  return `${ripple} · Δmean ${gap(change)}`
}
