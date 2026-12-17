import type { Diagnostic } from '../electrical'

// A fixed teaching transfer function, not a calibrated silicon reference.
// ADC_ATTEN_DB_11 is the Arduino-ESP32 name for this C3 input range.
export const c3Adc = {
  pins: ['IO0'],
  channel: 'ADC1_CH0',
  bits: 12,
  attenuation: 'ADC_ATTEN_DB_11',
  fullScale: 2.5,
}

export type TeachingSample = {
  pin: 'IO0'
  cycle: number
  voltage: number | null
  code: number
}

export function rawCode(voltage: number) {
  const levels = 2 ** c3Adc.bits
  return Math.max(0, Math.min(levels - 1, Math.floor((voltage / c3Adc.fullScale) * levels)))
}

export class TeachingADC {
  boundary = Infinity
  voltage: number | null = null
  conversions: TeachingSample[] = []
  dropped = 0
  warnings: Diagnostic[] = []
  private last?: number
  private print?: (text: string) => void

  sampleAt(tick: number, print?: (text: string) => void) {
    this.boundary = tick
    this.print = print
  }

  // Lab settles the electrical network at the end of this statement, before
  // inputs queued for that same tick. There is no separate AVR-style clock.
  settled() {
    const { boundary: cycle, voltage } = this
    this.boundary = Infinity
    const code = voltage === null ? (this.last ?? 0) : rawCode(voltage)
    if (voltage === null) {
      const fallback = this.last === undefined ? 'initial code 0' : `held code ${code}`
      this.warnings = [
        {
          code: 'ADC_FLOATING',
          message: `IO0 · Floating at ADC sample. Sketch received ${fallback}. Connect a voltage source and sample again.`,
          pins: ['IO0', 'GND'],
          sampleTick: cycle,
        },
      ]
    } else {
      this.last = code
      this.warnings = []
    }
    this.conversions.push({ pin: 'IO0', cycle, voltage, code })
    if (this.conversions.length > 512) {
      this.conversions.splice(0, 128)
      this.dropped += 128
    }
    this.print?.(String(code))
    this.print = undefined
  }
}
