import type { Level } from '../electrical'
import type { Sample } from '../runtime'

// An omitted reference is a logic probe. A voltage probe has two terminals,
// even when the negative terminal is the board ground.
export type Probe = { pin: string; reference?: string }
export type Point = { cycle: number; value: number | 'X' | 'Z'; bit: Level }
export type Window = { start: number; span: number; end: number }
export const timeDivisions = [
  0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000,
]

export function windowAt(cycle: number, span: number, anchored = false): Window {
  const start = anchored ? 0 : Math.max(0, cycle - span)
  return { start, span, end: Math.min(cycle, start + span) }
}

// Fit the smallest standard timebase with a little context on each side.
// All offsets stay in integer CPU ticks even if the midpoint is a half tick.
export function cursorWindow(base: Window, marks: number[], first: number) {
  if (marks.length !== 2) return
  const left = base.start + Math.min(...marks),
    right = base.start + Math.max(...marks)
  if (left < Math.max(base.start, first) || right > base.end || right === left) return
  for (const ms of timeDivisions) {
    const span = ms * 160000
    if (span >= base.span) break
    if (10 * span < 11 * (right - left)) continue
    const start = Math.max(base.start, Math.min(base.end - span, Math.floor((left + right - span) / 2)))
    return { start, span, end: Math.min(start + span, base.end) }
  }
}

// Keep the current timebase if possible. A wider window may reveal a
// retained event, but cannot recover a clipped part of the trace.
export function locateEvent(
  trace: Sample[],
  end: number,
  cycle: number,
  scale: number,
  anchored = false,
) {
  if (!trace.length || cycle < trace[0].cycle || cycle > end) return
  for (const ms of timeDivisions) {
    if (ms < scale) continue
    const w = windowAt(end, ms * 160000, anchored)
    if (cycle >= w.start && cycle <= w.end) return { scale: ms, offset: cycle - w.start }
  }
}

// Keep one predecessor for a held level at the left edge. Skip observations
// on other nets, and resolve simultaneous events to the last state of a tick.
export function series(trace: Sample[], w: Window, { pin, reference }: Probe) {
  const points: Point[] = []
  for (let i = 0; i < trace.length; i++) {
    const { cycle, values, bits } = trace[i]
    if (cycle > w.end) break
    const next = trace[i + 1]
    if (next && (next.cycle < w.start || next.cycle === cycle)) continue
    const bit = !reference || reference === 'GND' ? (bits[pin] ?? 'Z') : 'X'
    const positive = values[pin]
    const negative = reference && values[reference]
    const value = !reference
      ? bit
      : positive == null || typeof negative !== 'number'
        ? 'Z'
        : positive - negative
    const prev = points.at(-1)
    if (prev?.value !== value || prev.bit !== bit) points.push({ cycle, value, bit })
  }
  return points
}

export function readAt(points: Point[], w: Window, cycle: number) {
  if (cycle < w.start || cycle > w.end) return
  for (let i = points.length - 1; i >= 0; i--) if (points[i].cycle <= cycle) return points[i].value
}

// Integrate the actually recorded, piecewise-constant waveform. The right
// edge starts the next interval: it can change ΔV without contributing any
// time, energy or peaks to this one. Cursor order only matters for ΔV.
export function intervalStats(points: Pick<Point, 'cycle' | 'value'>[], w: Window, cursors: number[]) {
  if (cursors.length !== 2) return
  const start = w.start + Math.min(...cursors)
  const end = w.start + Math.max(...cursors)
  if (start < w.start || end > w.end || start === end || !points.length || points[0].cycle > start)
    return
  let low = Infinity,
    high = -Infinity,
    area = 0,
    squares = 0
  for (let i = 0; i < points.length; i++) {
    const { cycle, value } = points[i]
    if (cycle >= end) break
    const dt = Math.min(end, points[i + 1]?.cycle ?? end) - Math.max(start, cycle)
    if (dt <= 0) continue
    if (typeof value !== 'number') return
    low = Math.min(low, value)
    high = Math.max(high, value)
    area += value * dt
    squares += value * value * dt
  }
  return {
    low,
    high,
    peakToPeak: high - low,
    mean: area / (end - start),
    rms: Math.sqrt(squares / (end - start)),
  }
}

// A cursor can refer to a serial callback between electrical events. Find
// preceding transitions in the same known interval, never through X or Z.
export function precedingEdges(points: Point[], w: Window, cycle: number) {
  const found: { rising?: number; falling?: number } = {}
  if (cycle < w.start || cycle > w.end) return found
  for (let i = points.length - 1; i > 0; i--) {
    const { cycle: tick, bit } = points[i]
    if (tick > cycle) continue
    const before = points[i - 1].bit
    if (tick < w.start || typeof bit !== 'number' || typeof before !== 'number') break
    if (tick !== cycle && bit !== before) found[bit ? 'rising' : 'falling'] ??= tick
    if (found.rising != null && found.falling != null) break
  }
  return found
}

export function signal(points: Point[], w: Window, zero: number, gain: number) {
  const x = (cycle: number) => Math.max(0, ((cycle - w.start) * 1000) / w.span).toFixed(3)
  let active = false,
    path = ''
  for (const { cycle, value } of points) {
    if (active) path += `H${x(cycle)}`
    if (typeof value === 'number') {
      const y = (zero - gain * value).toFixed(3)
      path += active ? `V${y}` : `M${x(cycle)} ${y}`
    }
    active = typeof value === 'number'
  }
  return path + (active ? `H${x(w.end)}` : '')
}

export type Pulse = { rise: number; fall: number; next: number }

// Pulse timing comes from observed 0→1→0→1 transitions, never from the
// firmware settings or a guessed threshold on a differential waveform.
export function measure(points: Point[], w: Window) {
  let low = Infinity,
    high = -Infinity,
    area = 0,
    covered = 0,
    edges = 0
  let rise: number | undefined, fall: number | undefined, pulse: Pulse | undefined
  let firstEdge: number | undefined,
    lastEdge: number | undefined,
    irregular = false
  for (let i = 0; i < points.length; i++) {
    const { cycle, value, bit } = points[i]
    const duration = (points[i + 1]?.cycle ?? w.end) - Math.max(w.start, cycle)
    if (typeof value === 'number' && (duration > 0 || cycle === w.end)) {
      low = Math.min(low, value)
      high = Math.max(high, value)
      area += value * duration
      covered += duration
    }
    const was = points[i - 1]?.bit
    if (typeof bit !== 'number') {
      rise = fall = pulse = undefined
      irregular = false
    } else if (typeof was === 'number' && was !== bit && cycle >= w.start) {
      edges++
      firstEdge ??= cycle
      lastEdge = cycle
      if (bit === 1) {
        if (rise !== undefined && fall !== undefined) {
          // A bouncing contact contains pulses, but is not a clock. Don't
          // present its last two rising edges as a persistent frequency.
          const period = cycle - rise
          if (pulse && Math.abs(period - (pulse.next - pulse.rise)) > Math.max(6, period * 0.01))
            irregular = true
          pulse = { rise, fall, next: cycle }
        }
        rise = cycle
        fall = undefined
      } else if (rise !== undefined) fall = cycle
    }
  }
  if (pulse && w.end - pulse.next > (pulse.next - pulse.rise) * 1.05) irregular = true
  return {
    range: low <= high ? { low, high } : undefined,
    mean: covered > 0 && covered === w.end - w.start ? area / covered : undefined,
    edges,
    edgeSpan:
      firstEdge !== undefined && lastEdge !== undefined && edges > 1 ? [firstEdge, lastEdge] : undefined,
    pulse: irregular ? undefined : pulse,
  }
}
