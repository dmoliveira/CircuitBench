import type { DividerReading } from '../../packages/lessons/divider'
import { format } from './multimeter'

export function dividerResult({ volts, top, bottom, load, path, tick }: DividerReading) {
  const branch = (part: typeof path.top, amps: number) =>
    `${part.part.id} (${part.part.value} Ω) ${format(amps, 'A')}`
  const terms = [branch(path.top, top), branch(path.bottom, bottom)]
  if (path.load && load != null) terms.push(branch(path.load, load))
  return {
    source: `A0 · ${path.load ? 'With R3' : 'Without R3'}`,
    value: format(volts, 'V'),
    detail: terms.join(' · '),
    tick,
  }
}

export function dividerNote(reading: DividerReading) {
  const { source, value, detail, tick } = dividerResult(reading)
  return `${source} · ${value} · ${detail} · tick ${tick}`
}

export function loadEffect(bare: DividerReading, loaded: DividerReading) {
  const delta = (change: number, unit: 'V' | 'A') =>
    (change < 0 ? '−' : change > 0 ? '+' : '') + format(Math.abs(change), unit).replace(' ', '\u00a0')
  return `With R3: A0 ${delta(loaded.volts - bare.volts, 'V')} · R1 ${delta(loaded.top - bare.top, 'A')}`
}
