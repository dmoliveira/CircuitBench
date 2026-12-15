import { AVRADC, adcConfig, type CPU } from 'avr8js'
import type { Diagnostic } from '../electrical'

export type Conversion = {
  pin: string
  request: number
  start: number
  cycle: number
  ready: number
  prescaler: number
  first: boolean
  reference: number
  voltage: number | null
  code: number
}

const { ADCSRA, ADMUX, adcInterrupt } = adcConfig
const ADEN = 0x80,
  ADSC = 0x40,
  ADATE = 0x20,
  ADIF = 0x10
const interrupt = {
  address: adcInterrupt,
  flagRegister: ADCSRA,
  flagMask: ADIF,
  enableRegister: ADCSRA,
  enableMask: 0x08,
}

// AVR8js's default callback quantises immediately at ADSC. For the six Uno
// header inputs, stop the instruction loop at sample-and-hold so the lab can
// settle the circuit first. AVR8js still formats ADCL/H and signals completion.
// ATmega328P DS40002061B §24.4, Table 24-1, §§24.7 and 24.9.2.
export class UnoADC extends AVRADC {
  boundary = Infinity
  private hold?: () => void
  conversions: Conversion[] = []
  dropped = 0
  private lastCode: (number | undefined)[] = []
  private floating = new Map<number, Diagnostic>()
  get warnings() {
    return [...this.floating.values()]
  }

  // The lab also takes a passive circuit reading at completion, so a
  // scope comparison need not use the preceding capacitor grid voltage.
  settled() {
    this.boundary = Infinity
    this.hold?.()
  }

  constructor(cpu: CPU) {
    super(cpu, adcConfig)
    let enabledAt = 0
    let finish: (() => void) | undefined
    const write = cpu.writeHooks[ADCSRA]
    cpu.writeHooks[ADCSRA] = (value, old, addr, mask) => {
      if (value & ADEN && !(old & ADEN)) enabledAt = cpu.cycles
      // ADIF is cleared by writing one. A zero leaves the pending flag alone.
      if (value & ADIF) cpu.clearInterrupt(interrupt)
      value = (value & ~ADIF) | (old & ~value & ADIF)
      if (!(value & ADEN)) {
        if (finish) cpu.clearClockEvent(finish)
        this.boundary = Infinity
        this.hold = finish = undefined
        value &= ~ADSC
      }
      const channel = cpu.data[ADMUX] & 0xf
      const busy = this.hold || finish
      if (!busy && (!(value & ADSC) || value & ADATE || channel > 5 || old & ADSC)) {
        write(value, old, addr, mask)
        return true // Do not let CPU.writeData restore the unmasked flags.
      }

      // Pass through enable, prescaler and interrupt changes without starting
      // AVR8js's immediate acquisition. ADSC stays set until ready or disabled.
      write(value & ~ADSC, old, addr, mask)
      cpu.data[ADCSRA] |= ADSC
      if (busy) return true
      const request = cpu.cycles
      const prescaler = this.prescaler
      const start = request + prescaler - ((request - enabledAt) % prescaler)
      const duration = this.sampleCycles
      const first = duration === 25 * prescaler
      const reference = this.referenceVoltage
      const pin = `A${channel}`
      this.boundary = start + (first ? 13.5 : 1.5) * prescaler
      this.hold = () => {
        this.hold = undefined
        const cycle = cpu.cycles
        const voltage: number | null = this.channelValues[channel] ?? null
        const code =
          voltage === null
            ? (this.lastCode[channel] ?? 0)
            : Math.max(0, Math.min(1023, Math.floor((voltage / reference) * 1024)))
        const sample = { pin, request, start, cycle, prescaler, first, reference, voltage, code }
        finish = cpu.addClockEvent(
          () => {
            finish = undefined
            this.completeADCRead(code)
            this.boundary = cpu.cycles
            this.record(channel, { ...sample, ready: cpu.cycles })
          },
          start + duration - cycle,
        )
      }
      return true
    }
  }
  private record(channel: number, sample: Conversion) {
    if (sample.voltage === null) {
      const fallback =
        this.lastCode[channel] === undefined ? 'initial code 0' : `held code ${sample.code}`
      this.floating.set(channel, {
        code: 'ADC_FLOATING',
        message: `${sample.pin} · Floating at ADC sample. Firmware received ${fallback}. Connect a voltage source and sample again.`,
        pins: [sample.pin, 'GND'],
        sampleTick: sample.cycle,
      })
    } else {
      this.lastCode[channel] = sample.code
      this.floating.delete(channel)
    }
    this.conversions.push(sample)
    if (this.conversions.length > 512) {
      this.conversions.splice(0, 128)
      this.dropped += 128
    }
  }
}
