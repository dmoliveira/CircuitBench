import type { Conversion } from '../board-uno/adc'
import type { Frame } from '../runtime'
import { locateEvent, windowAt } from './measurement'

// Keep an absolute one-based selection. An evicted entry must never turn
// into a different conversion under the same cursor.
export function conversion(f: Frame, selected?: number) {
  return selected === undefined ? f.adc.at(-1) : f.adc[selected - f.adcDropped - 1]
}

// A conversion can finish after a new knob position even though it sampled
// the old one. A hold on the change tick precedes that input, too.
export function freshConversion(f: Frame, pin?: string) {
  for (let i = f.adc.length - 1; i >= 0; i--) {
    const sample = f.adc[i]
    if (sample.cycle <= f.changeTick) return
    if (!pin || sample.pin === pin) return sample
  }
}

export function adcNote(s: Conversion) {
  const reading =
    s.voltage === null
      ? `floating · fallback code ${s.code}`
      : `${s.voltage.toFixed(6)} V → ${s.code} / 1023`
  return `[${s.cycle / 16000} ms] ADC ${s.pin} · ${reading} · Vref ${s.reference} V · ready at ${s.ready / 16000} ms`
}

// The ADC holds before a scheduled or paused input on the same tick.
// The scope intentionally shows the last electrical state of that tick.
export function holdTrace(f: Frame, s: Conversion) {
  let i = f.trace.length - 1
  while (i >= 0 && f.trace[i].cycle > s.cycle) i--
  const sample = f.trace[i]
  if (!sample) return 'unavailable'
  const value = sample.values[s.pin]
  if (value === undefined) return 'unavailable'
  if (value === s.voltage || (value != null && s.voltage != null && Math.abs(value - s.voltage) <= 1e-9))
    return 'match'
  return sample.cycle === s.cycle ? 'changed' : 'unavailable'
}

export function adcMarker(f: Frame, s: Conversion, scale: number, anchored = false) {
  if (!f.paused) return
  const event = locateEvent(f.trace, f.cycle, anchored ? s.ready : s.cycle, scale, anchored)
  if (!event || holdTrace(f, s) !== 'match') return
  const { start } = windowAt(f.cycle, event.scale * 160000, anchored)
  return { scale: event.scale, hold: s.cycle - start, ready: s.ready - start }
}

export function adcCsv(f: Frame) {
  const rows = f.adc.map((s, i) =>
    [
      f.adcDropped + i + 1,
      s.pin,
      s.request,
      s.start,
      s.cycle,
      s.ready,
      s.prescaler,
      Number(s.first),
      s.reference,
      s.voltage ?? '',
      s.code,
      Number(s.voltage === null),
    ].join(','),
  )
  return [
    'event,pin,request_tick,start_tick,hold_tick,ready_tick,prescaler,first,reference_V,input_V,code,fallback',
    ...rows,
    '',
  ].join('\r\n')
}
