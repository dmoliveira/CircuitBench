import type { Board, Part, Topology } from '../topology'
import { supplyFault, type Inputs, type Level, type Reading } from '.'

export type ThermometerStatus = {
  address?: number
  pointer: number
  output: 0 | 'Z'
  temperature?: number
  sampleTick?: number
  fault?: string
  faultPin?: string
}
type Phase = 'idle' | 'address' | 'pointer' | 'send' | 'wait'
const conversionTicks = 160000 // 10 ms at 16 MHz

// CB-T: an original register thermometer, never an active high driver.
// Register 0 holds signed whole °C (80 hex while waiting); 1 is the ID.
// SDA changes on falling SCL; both receivers sample on rising SCL.
export class CBT {
  readonly status: ThermometerStatus = { pointer: 0, output: 'Z' }
  readonly bus: string
  private readonly power?: string
  private ambient: number
  private next: number
  private clock: Level = 'Z'
  private data: Level = 'Z'
  private phase: Phase = 'idle'
  private afterAck: Phase = 'wait'
  private bits = 0
  private byte = 0
  private selectedAddress?: number

  constructor(
    readonly part: Part,
    t: Topology,
    board: Board,
    at: number,
  ) {
    this.power = supplyFault(part, t, board)
    this.bus = `${t.net(part.pins[4])}:${t.net(part.pins[5])}`
    this.ambient = part.setting ?? 25
    this.next = at + conversionTicks
  }

  // Conversions do not drive the bus. Catch up arithmetically before a
  // change, read or frame, so displaying a frame never changes sample timing.
  convert(at: number) {
    if (this.power || at < this.next) return
    const tick = at - ((at - this.next) % conversionTicks)
    this.status.temperature = this.ambient
    this.status.sampleTick = tick
    this.next = tick + conversionTicks
  }

  private begin(phase: Phase) {
    this.phase = phase
    this.bits = 0
    this.byte = 0
    this.status.output = 'Z'
    if (phase === 'send') {
      // Snapshot before the first data bit. An intervening conversion
      // cannot change the low bits of a byte already on the wire.
      this.byte = this.status.pointer === 1 ? 0xcb : (this.status.temperature ?? 0x80) & 255
      this.present()
    }
  }

  private present() {
    this.status.output = this.byte & (0x80 >> this.bits) ? 'Z' : 0
  }

  update({ logic }: Reading, at: number, inputs: Inputs) {
    this.convert(at)
    this.ambient = inputs[this.part.id] ?? this.part.setting ?? 25
    const [strap, , , , scl, sda] = this.part.pins
    const oldClock = this.clock,
      oldData = this.data
    const clock = (this.clock = logic[scl])
    const data = (this.data = logic[sda])
    const s = this.status
    const add = logic[strap]
    s.address = this.power || typeof add !== 'number' ? undefined : this.part.value + (1 - add)
    const abort = (message: string, pin?: string) => {
      s.fault = message
      s.faultPin = pin
      this.begin('idle')
    }
    if (this.power) return abort(this.power)
    if (typeof clock !== 'number')
      return abort('SCL is floating or indeterminate. Check its pull-up.', scl)
    if (typeof data !== 'number')
      return abort('SDA is floating or indeterminate. Check its pull-up.', sda)
    if (s.address == null) return abort('Bias /ADD to select a stable address.', strap)
    s.fault = s.faultPin = undefined
    if (oldClock === 1 && clock === 1 && oldData !== data && typeof oldData === 'number') {
      // A repeated START resets the shift logic, but preserves the pointer.
      this.selectedAddress = s.address
      this.begin(data === 0 ? 'address' : 'idle')
      return
    }
    if (this.phase === 'idle' || this.phase === 'wait' || oldClock === clock) return
    if (clock === 1) {
      this.bits++
      if (this.phase !== 'send' && this.bits <= 8) this.byte = (this.byte << 1) | data
      if (this.phase === 'send' && this.bits === 9) this.afterAck = data === 1 ? 'wait' : 'send'
      return
    }
    if (this.bits === 9) return this.begin(this.afterAck)
    if (this.phase === 'send') {
      if (this.bits === 8)
        s.output = 'Z' // controller owns the ninth bit
      else this.present()
      return
    }
    if (this.bits !== 8) return
    if (this.phase === 'address') {
      if (this.byte >> 1 !== this.selectedAddress) return this.begin('wait')
      this.afterAck = this.byte & 1 ? 'send' : 'pointer'
    } else {
      if (this.byte > 1) return this.begin('wait')
      s.pointer = this.byte
      this.afterAck = 'wait'
    }
    s.output = 0
  }
}
