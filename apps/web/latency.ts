import type { LatencyReading } from '../../packages/lessons/latency'
import type { Circuit } from '../../packages/topology'
import { current, voltage } from './branches'
import { elapsed } from './Scope'

export function latencyResult(r: LatencyReading) {
  return {
    source: `D8 ↑ → D · S1 at ${elapsed(r.close)}`,
    value: elapsed(r.write - r.rise),
    detail: `D8 ↑ ${r.rise} · TX #${r.index + 1} at ${r.write} · D8 ${voltage(r.volts)} · LED1 ${current(r.amps)}`,
    tick: r.write,
  }
}

export function latencyCircuit(c: Circuit, r: LatencyReading) {
  return {
    ...c,
    parts: c.parts.map((p) => (p.id === 'S1' ? { ...p, setting: Number(r.write < r.open) } : p)),
  }
}
