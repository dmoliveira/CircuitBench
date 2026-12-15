import type { Sample } from '../runtime'

export type RotationEdge = {
  cycle: number
  before: string
  after: string
  delta: number
  total: number
  gaps: number
}
export type PhaseProbes = { a: string; b: string }
export const unoPhases: PhaseProbes = { a: 'D2', b: 'D3' }
const order = ['11', '01', '00', '10']

// Passive decoder. Use only the last pair of levels at each recorded tick.
// A hold filter keeps the physical edge time, not the later confirmation
// time or the software polling time. Never infer motion across X/Z or a gap.
export function quadrature(trace: Sample[], end: number, { a, b }: PhaseProbes, hold = 0) {
  const edges: RotationEdge[] = []
  if (a === b)
    return { edges, total: 0, gaps: 0, skips: 0, pending: false, fault: 'Choose two different probes.' }
  let stable = -1,
    raw = -1,
    since = 0,
    total = 0,
    gaps = 0,
    skips = 0
  function finish(until: number) {
    if (raw < 0 || raw === stable || until - since < hold) return
    if (stable >= 0) {
      const diff = (raw + 4 - stable) % 4
      const delta = diff === 2 ? 0 : diff === 1 ? 1 : -1
      if (!delta) skips++
      total += delta
      edges.push({ cycle: since, before: order[stable], after: order[raw], delta, total, gaps })
    }
    stable = raw
  }
  for (let i = 0; i < trace.length; i++) {
    const { bits, cycle } = trace[i]
    if (cycle > end) break
    if (trace[i + 1]?.cycle === cycle) continue
    const next = order.indexOf(`${bits[a]}${bits[b]}`)
    if (next === raw) continue
    finish(cycle)
    if (next < 0) {
      if (stable >= 0) gaps++
      stable = -1
    }
    raw = next
    since = cycle
  }
  finish(end)
  const fault =
    raw < 0 && trace.length
      ? 'A or B is floating or indeterminate. Check the pull-ups and probe connections.'
      : undefined
  return { edges, total, gaps, skips, pending: raw !== stable, fault }
}

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
export function phaseNote(pins: PhaseProbes, edge: RotationEdge, hold: number, clipped: boolean) {
  const direction = edge.delta === 0 ? 'ambiguous' : edge.delta > 0 ? 'CW' : 'CCW'
  return `[${edge.cycle / 16000} ms] A:${pins.a} B:${pins.b} · ${edge.before} → ${edge.after} · ${direction} · ${signed(edge.total)} net quarter-steps${clipped ? ' (retained)' : ''}${edge.gaps ? ` · ${edge.gaps} signal gaps` : ''} · ${hold ? '1 ms stable' : 'raw'}`
}

export function phaseCsv(pins: PhaseProbes, edges: RotationEdge[], hold: number, clipped: boolean) {
  return (
    [
      'tick,probe_a,probe_b,hold_ticks,from_a,from_b,to_a,to_b,delta,net_quarters,clipped,gaps_before',
      ...edges.map((e) =>
        [
          e.cycle,
          pins.a,
          pins.b,
          hold,
          ...e.before,
          ...e.after,
          e.delta || 'SKIP',
          e.total,
          +clipped,
          e.gaps,
        ].join(','),
      ),
    ].join('\n') + '\n'
  )
}
