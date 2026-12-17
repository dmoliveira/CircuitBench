import { intervalStats, measure, series } from '../instruments/measurement'
import { ticksPerSecond } from '../runtime/clock'
import type { Frame } from '../runtime/frame'
import type { Circuit } from '../topology'

export type LedcReading = {
  code: number
  bits: number
  start: number
  end: number
  high: number
  hz?: number
  mean: number
  peak: number
  meanAmps?: number
}

// Choose the next scheduled phase boundary. A sketch can change duty at
// rollover, so always read back the solved voltage rather than predicting it.
export function nextPwmEdge({ ledc, cycle, paused }: Frame) {
  if (!paused || !ledc || !ledc.highTicks || ledc.highTicks === ledc.periodTicks) return
  const { startTick, periodTicks, highTicks } = ledc
  const phase = (cycle - startTick) % periodTicks
  return cycle - phase + (phase < highTicks ? highTicks : periodTicks)
}

// Use timer state to reject an earlier setting and to choose an observation
// window. Only the solved IO4 transitions can supply frequency and high time.
export function ledcExperiment(c: Circuit, f: Frame): { reading?: LedcReading; reason?: string } {
  if (!f.cycle) return { reason: 'Step 8 ms to measure IO4.' }
  if (!f.paused) return { reason: 'Pause to measure a complete interval.' }
  if (!f.ledc) return { reason: 'Waiting for ledcAttach on IO4. Check the applied sketch.' }
  const { activeSinceTick, duty, pin, periodTicks, resolutionBits } = f.ledc
  if (activeSinceTick === undefined)
    return {
      reason: f.ledc.pending ? 'Waiting for the first rollover.' : 'Write a duty code with ledcWrite.',
    }
  const end = f.cycle
  const start = Math.max(activeSinceTick, f.changeTick + 1, end - 3 * periodTicks)
  const w = { start, span: end - start, end }
  const steady = duty === 0 || duty === 2 ** resolutionBits - 1
  const wait = steady
    ? 'Step again to check the steady level.'
    : 'Step again. Need two IO4 rises with a fall between.'
  if (w.span < periodTicks || !f.trace.length) return { reason: wait }
  const points = series(f.trace, w, { pin, reference: 'GND' })
  const pulse = !steady && measure(points, w).pulse
  if (!steady && !pulse)
    return { reason: w.span < 2 * periodTicks ? wait : 'No complete pulse. Check IO4 and its load.' }
  const a = pulse ? pulse.rise : end - periodTicks
  const b = pulse ? pulse.next : end
  if (steady) {
    const expected = duty ? 1 : 0
    if (points.some((p, i) => (points[i + 1]?.cycle ?? Infinity) > a && p.bit !== expected))
      return { reason: 'IO4 did not hold the requested level. Check its load.' }
  }
  const interval = [a - start, b - start]
  const voltage = intervalStats(points, w, interval)
  if (!voltage) return { reason: 'Incomplete IO4 history. Step again.' }
  const led = c.parts.find((p) => p.id === 'LED1' && p.kind === 'led')
  let meanAmps: number | undefined
  if (led) {
    let first = f.trace.length - 1
    while (first > 0 && f.trace[first].cycle > a) first--
    const current = f.trace.slice(first).map(({ cycle, values }) => ({
      cycle,
      value: values.LED1 ?? ('Z' as const),
    }))
    meanAmps = intervalStats(current, w, interval)?.mean
  }
  return {
    reading: {
      code: duty,
      bits: resolutionBits,
      start: a,
      end: b,
      high: pulse ? pulse.fall - pulse.rise : duty ? b - a : 0,
      hz: pulse ? ticksPerSecond / (b - a) : undefined,
      mean: voltage.mean,
      peak: voltage.high,
      meanAmps,
    },
  }
}
