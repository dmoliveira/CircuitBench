import type { BridgeReading } from '../../packages/lessons/bridge'
import { format } from './multimeter'

export function bridgeResult({ a, b, delta, amps, load, closed, tick }: BridgeReading) {
  const branch = amps == null ? 'R5 lifted · No branch' : `R5 ${load} Ω · A0 → A1 ${format(amps, 'A')}`
  return {
    source: 'Bridge · A0 − A1',
    value: format(delta, 'V'),
    detail: `S1 ${closed ? 'closed' : 'open'} · A0 ${format(a, 'V')} · A1 ${format(b, 'V')} · ${branch}`,
    tick,
  }
}
