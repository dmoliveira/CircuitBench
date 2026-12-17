import type { LedcReading } from '../../packages/lessons/ledc'
import { ticksPerSecond } from '../../packages/runtime/clock'
import { current, voltage } from './branches'

// Each measured edge lands on a whole teaching tick (0.0625 µs). Keep
// the short low interval visible even when duty rounds to almost 100%.
export function pulseTimes(r: LedcReading) {
  const us = (ticks: number) => (ticks * 1e6) / ticksPerSecond
  return `High ${us(r.high)} µs · Low ${us(r.end - r.start - r.high)} µs`
}

export function ledcResult(r: LedcReading) {
  const fraction = (100 * r.high) / (r.end - r.start)
  const timing = r.hz ? `${Number(r.hz.toFixed(2))} Hz` : `steady ${r.high ? 'high' : 'low'}`
  const interval = r.hz
    ? `${pulseTimes(r)} · high ${r.high}/${r.end - r.start} ticks`
    : `held for ${r.end - r.start} ticks`
  return {
    source: `IO4 · LEDC ${r.bits}-bit · code ${r.code}`,
    value: `${Number(fraction.toFixed(3))}% · ${timing}`,
    detail: `Mean ${voltage(r.mean)} · peak ${voltage(r.peak)}${r.meanAmps === undefined ? '' : ` · LED1 mean ${current(r.meanAmps)}`} · ${interval}`,
    tick: r.end,
  }
}
