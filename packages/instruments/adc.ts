import type { AdcSample, Frame } from '../runtime/frame'
import { profiles } from '../topology'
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

export function adcScale(s: AdcSample) {
  const uno = 'reference' in s
  const bits = (uno ? profiles.uno : profiles.c3).adc.bits
  const span = uno ? s.reference : profiles.c3.adc.fullScale
  const levels = 2 ** bits
  const clipped = s.voltage !== null && (s.voltage < 0 || s.voltage > span)
  return { bits, span, max: levels - 1, step: span / levels, clipped }
}

export function adcNote(s: AdcSample) {
  const { max, span, clipped } = adcScale(s)
  const reading =
    s.voltage === null
      ? `floating · fallback code ${s.code}`
      : `${s.voltage.toFixed(6)} V → ${s.code} / ${max}`
  if (!('reference' in s))
    return `[Teaching tick ${s.cycle}] C3 ADC ${s.pin} · ${reading} · raw 12-bit · 0–${span} V${clipped ? ' · saturated' : ''}`
  return `[${s.cycle / 16000} ms] ADC ${s.pin} · ${reading} · Vref ${s.reference} V · ready at ${s.ready / 16000} ms`
}

// The ADC holds before a scheduled or paused input on the same tick.
// The scope intentionally shows the last electrical state of that tick.
export function holdTrace(f: Frame, s: AdcSample) {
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

export function adcMarker(f: Frame, s: AdcSample, scale: number, anchored = false) {
  if (!f.paused) return
  const ready = 'ready' in s ? s.ready : s.cycle
  const event = locateEvent(f.trace, f.cycle, anchored ? ready : s.cycle, scale, anchored)
  if (!event || holdTrace(f, s) !== 'match') return
  const { start } = windowAt(f.cycle, event.scale * 160000, anchored)
  return { scale: event.scale, hold: s.cycle - start, ready: ready - start }
}

export function adcCsv(f: Frame) {
  const first = f.adc[0]
  const teaching = first && !('reference' in first)
  const rows = f.adc.map((s, i) => {
    const event = f.adcDropped + i + 1
    if (!('reference' in s)) {
      const { bits, span, clipped } = adcScale(s)
      return [
        event,
        s.pin,
        s.cycle,
        bits,
        profiles.c3.adc.attenuation,
        span,
        s.voltage ?? '',
        s.code,
        Number(s.voltage === null),
        s.voltage === null ? '' : Number(clipped),
      ].join(',')
    }
    return [
      event,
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
    ].join(',')
  })
  return [
    teaching
      ? 'event,pin,teaching_tick,bits,attenuation,full_scale_V,input_V,raw_code,fallback,saturated'
      : 'event,pin,request_tick,start_tick,hold_tick,ready_tick,prescaler,first,reference_V,input_V,code,fallback',
    ...rows,
    '',
  ].join('\r\n')
}
