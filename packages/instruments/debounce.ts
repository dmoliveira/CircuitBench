import type { Level } from '../electrical'
import type { Sample } from '../runtime'

export const holdTimes = [0, 0.5, 1, 2, 5, 10, 19, 19.5, 20, 30, 50]
const ticksPerMs = 16000
export type ContactEdge = {
  cycle: number
  input: 0 | 1
  until: number
  boundary: 'next' | 'end' | 'gap'
  decision: 'changed' | 'unchanged' | 'short' | 'waiting' | 'unknown'
  ideal?: number
  edges: number
  observed: 'none' | 'paired' | 'opposite' | 'multiple' | 'coincident' | 'unknown'
  response?: number
}

// A passive counterfactual: apply a continuous stability requirement to
// the measured D2 levels. Only the third lane is synthetic. Neither the
// sketch nor the recorded events are changed by moving the hold control.
export function debounce(trace: Sample[], end: number, holdMs: number) {
  const hold = Math.round(holdMs * ticksPerMs)
  let start = trace.length - 1
  while (start > 0 && !trace[start].rewired) start--
  const samples = start > 0 ? trace.slice(start) : trace
  const intervals: ContactEdge[] = []
  const model: Sample[] = []
  let stable: Level = 'Z'
  let prior: Sample['bits'] | undefined
  let open: ContactEdge | undefined
  let actual = 0,
    predicted = 0,
    gaps = 0
  function set(cycle: number, value: Level) {
    if (stable === value) return
    stable = value
    model.push({ cycle, bits: { ideal: value }, values: {} })
  }
  // Treat a completed interval of exactly N ticks as stable for N ticks.
  // Output changes at an input boundary have no measurable relative order.
  function finish(until: number, boundary: ContactEdge['boundary']) {
    if (!open) return
    open.until = until
    open.boundary = boundary
    const target = open.input ? 0 : 1
    if (target === stable) open.decision = 'unchanged'
    else if (until - open.cycle >= hold) {
      open.decision = 'changed'
      open.ideal = open.cycle + hold
      set(open.ideal, target)
      predicted++
    } else open.decision = boundary === 'next' ? 'short' : boundary === 'gap' ? 'unknown' : 'waiting'
    open = undefined
  }
  for (let i = 0; i < samples.length; i++) {
    const { bits, cycle } = samples[i]
    if (cycle > end) break
    if (samples[i + 1]?.cycle === cycle) continue
    const d2 = bits.D2,
      d8 = bits.D8
    const beforeInput = prior?.D2,
      beforeOutput = prior?.D8
    const wasInput = typeof beforeInput === 'number'
    const wasOutput = typeof beforeOutput === 'number'
    const inputEdge = wasInput && typeof d2 === 'number' && d2 !== beforeInput
    const outputEdge = wasOutput && typeof d8 === 'number' && d8 !== beforeOutput
    if ((wasInput && typeof d2 !== 'number') || (wasOutput && typeof d8 !== 'number')) gaps++
    if (typeof d2 !== 'number') {
      finish(cycle, 'gap')
      set(cycle, 'Z')
    } else if (!wasInput) {
      // The first valid level after startup or a break is a baseline.
      set(cycle, d2 ? 0 : 1)
    } else if (inputEdge) {
      finish(cycle, 'next')
      open = {
        cycle,
        input: d2,
        until: end,
        boundary: 'end',
        decision: 'waiting',
        edges: 0,
        observed: 'none',
      }
      intervals.push(open)
    }
    if (outputEdge) actual++
    if (open) {
      if (outputEdge) open.edges++
      if (!wasOutput || typeof d8 !== 'number') open.observed = 'unknown'
      else if (outputEdge && open.observed !== 'unknown') {
        if (inputEdge) open.observed = 'coincident'
        else if (open.edges > 1) open.observed = 'multiple'
        else if (d8 === open.input) open.observed = 'opposite'
        else {
          open.observed = 'paired'
          open.response = cycle
        }
      }
      if (open.observed !== 'paired') delete open.response
    }
    prior = bits
  }
  finish(end, 'end')
  return { samples, model, intervals, hold, predicted, actual, gaps, edited: !!samples[0]?.rewired }
}

export type ContactCapture = ReturnType<typeof debounce>
export function contactSummary(r: ContactCapture) {
  return `Changes · D2 ${r.intervals.length} · D8 ${r.actual} · Ideal ${r.predicted} at ${r.hold / ticksPerMs} ms`
}
export function contactNote(r: ContactCapture, e: ContactEdge, clipped: boolean) {
  const applied = e.cycle
  const measured =
    e.response == null ? e.observed : `tick ${e.response} (+${(e.response - applied) / 16} µs)`
  return [
    contactSummary(r),
    `[tick ${applied}] D2 ${e.input} · ${(e.until - applied) / ticksPerMs} ms until ${e.boundary} · D8 ${measured} · ideal ${e.ideal == null ? e.decision : `tick ${e.ideal}`}`,
    clipped && 'Retained trace only',
    r.edited && 'Since last wiring edit',
    r.gaps && `${r.gaps} signal gaps`,
  ]
    .filter(Boolean)
    .join('\n')
}
export function contactCsv(r: ContactCapture, clipped: boolean) {
  return (
    [
      'input_tick,d2,until_tick,boundary,hold_ticks,decision,ideal_tick,d8_edges,observation,d8_tick,delay_ticks,clipped,rewired,gaps',
      ...r.intervals.map((e) =>
        [
          e.cycle,
          e.input,
          e.until,
          e.boundary,
          r.hold,
          e.decision,
          e.ideal,
          e.edges,
          e.observed,
          e.response,
          e.response == null ? '' : e.response - e.cycle,
          +clipped,
          +r.edited,
          r.gaps,
        ].join(','),
      ),
    ].join('\n') + '\n'
  )
}
