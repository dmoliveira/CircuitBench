import type { Board, Part, Topology } from '../topology'
import { supplyFault, type Level, type Reading } from '.'

export type ShiftStatus = {
  selected: boolean
  mode?: number
  output: 0 | 1 | 'Z'
  bits: number
  register: number
  fault?: string
  faultPin?: string
}

// CircuitBench CB8, a teaching part. Each /CS assertion preloads the register.
// The physical register always shifts left, irrespective of the controller's
// interpretation of a word. The decoder is a separate, passive observer.
export class CB8 {
  readonly status: ShiftStatus
  private readonly power?: string
  private lastSelect: Level = 'Z'
  private lastClock: Level = 'Z'

  constructor(
    readonly part: Part,
    t: Topology,
    board: Board,
  ) {
    this.status = { selected: false, output: 'Z', bits: 0, register: part.value }
    this.power = supplyFault(part, t, board)
  }

  update({ logic }: Reading) {
    const [phase, polarity, , , clock, , data, select] = this.part.pins
    const s = this.status
    const cs = logic[select],
      ck = logic[clock]
    const before = this.lastSelect,
      previous = this.lastClock
    this.lastSelect = cs
    this.lastClock = ck
    const abort = (message: string, pin?: string) => {
      s.selected = false
      s.output = 'Z'
      s.fault = message
      s.faultPin = pin
    }
    if (this.power) return abort(this.power)
    if (cs === 1) {
      // Reset-time floating /CS stops being a fault once the port starts
      // driving it. Keep a failed transaction visible until the next one.
      if (typeof before !== 'number') s.fault = s.faultPin = undefined
      s.selected = false
      s.output = 'Z'
      return
    }
    if (cs !== 0) return abort('No definite /CS level. MISO released.', select)
    if (typeof ck !== 'number') return abort('Clock is floating or indeterminate. MISO released.', clock)
    if (before === 1) {
      // Strap levels are latched until deselection. A grounded strap sets its bit.
      const ph = logic[phase],
        pol = logic[polarity]
      if (typeof ph !== 'number' || typeof pol !== 'number')
        return abort(
          'Bias both /PHA and /POL before selecting the register.',
          typeof ph !== 'number' ? phase : polarity,
        )
      if (ck === pol || ck !== previous)
        return abort('Set SCK to the idle level before asserting /CS.', clock)
      s.mode = 2 * (1 - pol) + (1 - ph)
      s.selected = true
      s.fault = s.faultPin = undefined
      s.bits = 0
      s.register = this.part.value
      s.output = ph ? (s.register & 128 ? 1 : 0) : 'Z'
      return
    }
    if (!s.selected || s.mode === undefined) {
      if (!s.fault) abort('Release /CS before starting a new transfer.', select)
      return
    }
    if (ck === previous) return
    const leading = ck !== s.mode >> 1
    const sample = leading !== Boolean(s.mode & 1)
    if (sample) {
      const input = logic[data]
      if (typeof input !== 'number')
        return abort('MOSI was not driven at the sample edge. MISO released.', data)
      s.register = ((s.register << 1) | input) & 255
      s.bits++
    } else {
      s.output = s.register & 128 ? 1 : 0
    }
  }
}
