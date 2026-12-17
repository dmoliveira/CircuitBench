import type { LedcReading } from '../../packages/lessons/ledc'
import { current, voltage } from './branches'

export function ledcResult(r: LedcReading) {
  const fraction = (100 * r.high) / (r.end - r.start)
  const timing = r.hz ? `${Number(r.hz.toFixed(2))} Hz` : `steady ${r.high ? 'high' : 'low'}`
  const interval = r.hz ? `high ${r.high}/${r.end - r.start} ticks` : `held for ${r.end - r.start} ticks`
  return {
    source: `IO4 · LEDC ${r.bits}-bit · code ${r.code}`,
    value: `${Number(fraction.toFixed(3))}% · ${timing}`,
    detail: `Mean ${voltage(r.mean)} · peak ${voltage(r.peak)}${r.meanAmps === undefined ? '' : ` · LED1 mean ${current(r.meanAmps)}`} · ${interval}`,
    tick: r.end,
  }
}
