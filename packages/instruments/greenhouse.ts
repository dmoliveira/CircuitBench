import type { Conversion } from '../board-uno/adc'
import { glyphName } from '../electrical/display'
import type { Frame, Sample } from '../runtime'
import { segments7 } from '../topology/digit'

// Lab 29 pin convention. A high pin and a conducting segment are separate
// measurements. The display can spell a different, equally valid number.
const pins = ['D3', 'D2', 'A2', 'A1', 'A0', 'D4', 'D5', 'A3']
const branches = segments7.map((label) => `DIS1${label.toUpperCase()}`)
export type Scan = {
  tick: number
  event: number // one-based ADC event number of the A4 hold
  light: Conversion
  heat: Conversion
  high?: number
  lit?: number
  amps?: number
}
export function glyph(mask?: number) {
  return mask == null ? '—' : glyphName(segments7.filter((_, i) => mask & (1 << i)))
}

function outputs({ bits, values }: Sample) {
  let high = 0,
    lit = 0,
    amps = 0
  let definite = true,
    measured = true
  for (let i = 0; i < 8; i++) {
    const bit = bits[pins[i]]
    if (bit === 1) high |= 1 << i
    else if (bit !== 0) definite = false
    const current = values[branches[i]]
    if (current == null) measured = false
    else {
      amps += current
      if (current > 1e-9) lit |= 1 << i
    }
  }
  return { high: definite ? high : undefined, ...(measured ? { lit, amps } : {}) }
}

// Only pair an unambiguous A4 → A5 sequence with the next D8 change.
// Importing another sketch must never manufacture scans from a timer, the
// UART text or the current settings of the simulated sensors.
export function greenhouse(f: Frame) {
  const scans: Scan[] = []
  const { trace, adc, adcDropped } = f
  let boundary = trace.length - 1
  while (boundary >= 0 && !trace[boundary].rewired) boundary--
  let from = -1,
    next = 0,
    skipped = 0
  let level: number | undefined
  for (let i = Math.max(0, boundary); i < trace.length; i++) {
    const s = trace[i]
    const bit = s.bits.D8
    if (bit === level) continue
    const first = next
    while (next < adc.length) {
      const conversion = adc[next]
      if (!('ready' in conversion) || conversion.ready > s.cycle) break
      next++
    }
    if (level != null && typeof bit === 'number') {
      const a = adc[first],
        b = adc[first + 1]
      // A paused control can change other nets on the marker tick. Keep
      // the state at the edge unless D8 itself changes again that tick.
      let j = i + 1
      while (trace[j]?.cycle === s.cycle && trace[j].bits.D8 === bit) j++
      if (
        next - first === 2 &&
        a.pin === 'A4' &&
        a.request > from &&
        b.pin === 'A5' &&
        b.request > a.ready &&
        b.ready < s.cycle &&
        !(adcDropped && first === 0) &&
        trace[j]?.cycle !== s.cycle
      ) {
        scans.push({
          tick: s.cycle,
          event: adcDropped + first + 1,
          light: a,
          heat: b,
          ...outputs(s),
        })
      } else skipped++
    }
    from = s.cycle
    level = typeof bit === 'number' ? bit : undefined
  }
  return { scans, skipped, rewired: boundary >= 0, clipped: f.gap || adcDropped > 0 }
}

// Inverse of the nominal high-side divider, including the closed contact.
// Report the bin, not a falsely precise point estimate or the slider value.
export function nominalBin(s: Conversion) {
  if (s.voltage == null || s.reference !== 5 || s.code < 16 || s.code >= 1008) return
  const estimate = (n: number) => {
    const r = 10000.1 * (1024 / n - 1)
    return s.pin === 'A4'
      ? 10 * (r / 10000) ** (-1 / 0.7)
      : 1 / (1 / 298.15 + Math.log(r / 10000) / 3950) - 273.15
  }
  return [estimate(s.code), estimate(s.code + 1)]
}

export function scanNote(s: Scan) {
  const held = (v: Conversion) =>
    `${v.pin} @${v.cycle}: ${v.voltage == null ? 'floating · fallback' : `${v.voltage.toFixed(6)} V`} → ${v.code}`
  const current = s.amps == null ? '' : ` · ${(s.amps * 1000).toFixed(3)} mA`
  return `[${s.tick / 16000} ms] D8 scan · ${held(s.light)} · ${held(s.heat)} · Δt ${(s.heat.cycle - s.light.cycle) / 16} µs · GPIO ${glyph(s.high)} · DIS1 ${glyph(s.lit)}${current}`
}

export function scanCsv(result: ReturnType<typeof greenhouse>) {
  const held = (s: Conversion) => [s.cycle, s.voltage ?? '', s.code, Number(s.voltage == null)]
  return [
    'd8_tick,a4_event,a4_tick,a4_V,a4_code,a4_fallback,a5_tick,a5_V,a5_code,a5_fallback,high_mask,lit_mask,display_A,clipped,rewired,skipped',
    ...result.scans.map((s) =>
      [
        s.tick,
        s.event,
        ...held(s.light),
        ...held(s.heat),
        s.high,
        s.lit,
        s.amps,
        Number(result.clipped),
        Number(result.rewired),
        result.skipped,
      ].join(','),
    ),
    '',
  ].join('\r\n')
}
