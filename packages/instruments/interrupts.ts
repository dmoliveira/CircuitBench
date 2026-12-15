import type { Sample } from '../runtime'
import { quadrature, unoPhases, type RotationEdge } from './quadrature'

// BusyTurns toggles D10/D11 on a changed read, D12 on every foreground
// read. These are observed pin transitions, not CPU interrupt timestamps.
export const methods = ['poll', 'isr'] as const
export type Method = (typeof methods)[number]
export const markers = { poll: 'D10', isr: 'D11' }
export const methodNames = { poll: 'Poll', isr: 'ISR' }
export const workMs = [18, 1, 8, 12]

export function workSetting({ D4, D5 }: Sample['bits']) {
  if (typeof D4 === 'number' && typeof D5 === 'number') return workMs[3 - D4 - 2 * D5]
}

type Response = {
  status: 'observed' | 'none' | 'multiple' | 'coincident' | 'gap'
  tick?: number
}
export type Interval = RotationEdge & {
  until: number
  boundary: 'change' | 'end' | 'gap'
  poll: Response
  isr: Response
  reads: number
  firstRead?: number
  readGap: boolean
}

// A response can only be paired within one uninterrupted input state.
// Do not assign the next marker to every edge that came before it. An
// output that changes on an input boundary has no known relative order.
export function interruptTiming(trace: Sample[], end: number) {
  const { edges, gaps, fault } = quadrature(trace, end, unoPhases)
  const intervals: Interval[] = []
  let previous: Sample['bits'] | undefined
  let open: Interval | undefined
  const polls: number[] = []
  let readsInterrupted = false
  for (let i = 0; i < trace.length; i++) {
    const { bits, cycle } = trace[i]
    if (cycle > end) break
    if (trace[i + 1]?.cycle === cycle) continue
    const edge = edges[intervals.length]
    const change = edge?.cycle === cycle
    const unknown = typeof bits.D2 !== 'number' || typeof bits.D3 !== 'number'
    if (open && (change || unknown)) {
      open.until = cycle
      open.boundary = unknown ? 'gap' : 'change'
      open = undefined
    }
    if (change) {
      open = {
        ...edge,
        until: end,
        boundary: 'end',
        poll: { status: 'none' },
        isr: { status: 'none' },
        reads: 0,
        readGap: false,
      }
      intervals.push(open)
    }
    if (typeof bits.D12 !== 'number' || typeof previous?.D12 !== 'number') {
      if (polls.length) readsInterrupted = true
      if (open) open.readGap = true
    } else if (previous.D12 !== bits.D12) {
      polls.push(cycle)
      if (open) {
        if (change) open.readGap = true
        else {
          open.firstRead ??= cycle
          open.reads++
        }
      }
    }
    if (open) {
      for (const method of methods) {
        const pin = markers[method]
        const before = previous?.[pin]
        if (typeof bits[pin] !== 'number' || typeof before !== 'number') {
          open[method] = { status: 'gap' }
        } else if (before !== bits[pin]) {
          const status = open[method].status
          if (change) open[method] = { status: 'coincident' }
          else if (status === 'none') open[method] = { status: 'observed', tick: cycle }
          else if (status === 'observed') open[method] = { status: 'multiple' }
        }
      }
    }
    previous = bits
  }
  const count = (method: Method) => intervals.filter((e) => e[method].tick !== undefined).length
  return { intervals, polls, readsInterrupted, poll: count('poll'), isr: count('isr'), gaps, fault }
}

export function responseDelay(e: Interval, method: Method) {
  const { tick, status } = e[method]
  if (tick === undefined) return status === 'none' ? 'No marker' : status
  return `${(tick - e.cycle) / 16} µs`
}

export function interruptNote(
  result: ReturnType<typeof interruptTiming>,
  e: Interval,
  clipped: boolean,
) {
  const n = result.intervals.length
  const details = methods.map(
    (m) => `${methodNames[m]} ${markers[m]} ${result[m]}/${n} · ${responseDelay(e, m)}`,
  )
  return `[${e.cycle / 16000} ms] D2:D3 ${e.before} → ${e.after} · ${details.join(' · ')} · D12 reads in interval: ${e.readGap ? 'uncertain' : e.reads} · until ${e.until / 16000} ms (${e.boundary})${clipped ? ' · retained only' : ''}${result.gaps ? ` · ${result.gaps} signal gaps` : ''}`
}

export function interruptCsv(intervals: Interval[], clipped: boolean) {
  return (
    [
      'edge_tick,from_a,from_b,to_a,to_b,wire_step,poll_status,poll_tick,poll_delay_ticks,isr_status,isr_tick,isr_delay_ticks,reads,first_read_tick,until_tick,boundary,clipped,gaps_before',
      ...intervals.map((e) =>
        [
          e.cycle,
          ...e.before,
          ...e.after,
          e.delta || 'SKIP',
          ...methods.flatMap((m) => {
            const { tick, status } = e[m]
            return [status, tick, tick === undefined ? '' : tick - e.cycle]
          }),
          e.readGap ? '' : e.reads,
          e.readGap ? '' : e.firstRead,
          e.until,
          e.boundary,
          +clipped,
          e.gaps,
        ].join(','),
      ),
    ].join('\n') + '\n'
  )
}
