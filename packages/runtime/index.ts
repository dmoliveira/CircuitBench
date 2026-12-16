import { Uno } from '../board-uno'
import type { Conversion } from '../board-uno/adc'
import { TeachingC3 } from '../board-c3'
import { CB8, type ShiftStatus } from '../electrical/cb8'
import { CBT, type ThermometerStatus } from '../electrical/cbt'
import { type Circuit, type Part, compile, profiles, switchSetting } from '../topology'
import { brush, chatterUs, phaseTicks, positions } from '../topology/encoder'
import { bounceUs } from '../topology/button'
import { displayPaths, isDigit } from '../topology/digit'
import {
  blank,
  diagnosed,
  solve,
  commitCapacitors,
  type Diagnostic,
  type Driver,
  type Inputs,
  type Reading,
  type Level,
} from '../electrical'

export type Sample = {
  cycle: number
  values: Record<string, number | null>
  bits: Record<string, 0 | 1 | 'X' | 'Z'>
  // A circuit edit can move a lead without advancing the clock. A timestamp
  // alone cannot identify which side of that boundary a reading came from.
  rewired?: true
}
export type Byte = { cycle: number; byte: number }
// The first event number is one-based, matching the UI and CSV. Runs of
// identically configured bytes share one entry in the worker message.
export type SerialFormat = { firstEvent: number; format: string; frameCycles: number }
export type Stimulus = { cycle: number; id: string; value: number }
export type Trigger = { pin: string; edge: 'rising' | 'falling' }
export function crossed(edge: Trigger['edge'], before: Level, after: Level) {
  return edge === 'rising' ? before === 0 && after === 1 : before === 1 && after === 0
}
export type Frame = {
  cycle: number
  reading: Reading
  serial: Byte[]
  serialDropped: number
  serialFormats: SerialFormat[]
  serialPort?: Uno['serialPort']
  adc: Conversion[]
  adcDropped: number
  trace: Sample[]
  drive: Record<string, Driver>
  registers?: Record<string, ShiftStatus>
  thermometers?: Record<string, ThermometerStatus>
  inputs: Inputs
  brightness: Inputs
  baud: number
  pc: number
  rate: number
  gap: boolean
  error?: string
  paused?: boolean
  triggered?: Trigger
  samples: Inputs
  log: Stimulus[]
  replayable: boolean
}
export const emptyFrame: Frame = {
  cycle: 0,
  reading: blank,
  serial: [],
  serialDropped: 0,
  serialFormats: [],
  adc: [],
  adcDropped: 0,
  trace: [],
  drive: {},
  inputs: {},
  brightness: {},
  baud: 0,
  pc: 0,
  rate: 0,
  gap: false,
  samples: {},
  log: [],
  replayable: true,
}
export const ps = (cycle: number) => String(BigInt(cycle) * 62500n)
// During replay the recovered draft can already contain a control's final
// setting. Only the worker knows its position at the displayed instant.
export const inputSetting = (p: Part, f: Frame) => (f.cycle ? f.inputs[p.id] : p.setting)
const intensity = (amps: number) => Math.sqrt(Math.max(0, Math.min(1, amps / 0.003)))
export class Lab {
  cpu: Uno | TeachingC3
  c: Circuit
  topology: ReturnType<typeof compile>
  reading = blank
  drive: Record<string, Driver> = {}
  private chips: (CB8 | CBT)[] = []
  private sensors: CBT[] = []
  private outputs: Record<string, Driver> = {}
  history: Inputs = {}
  inputs: Inputs = {}
  trace: Sample[] = []
  serial: Byte[] = []
  serialDropped = 0
  serialFormats: SerialFormat[] = []
  events: Stimulus[] = []
  private turns = new Map<string, Stimulus>()
  log: Stimulus[] = []
  replayable = true
  gap = false
  cap = false
  deadline = Infinity
  private chargeAt = 0
  time = 0
  energy: Inputs = {}
  lastFrame = 0
  constructor(c: Circuit, firmware: string) {
    this.c = c
    this.topology = compile(c)
    const tx = (cycle: number, byte: number) => {
      this.serial.push({ cycle, byte })
      const formats = this.serialFormats
      if (this.cpu instanceof Uno) {
        const { format, frameCycles } = this.cpu.serialPort
        const last = formats.at(-1)
        if (last?.format !== format || last.frameCycles !== frameCycles)
          formats.push({ firstEvent: this.serialDropped + this.serial.length, format, frameCycles })
      }
      if (this.serial.length > 4096) {
        this.serial.splice(0, 1024)
        this.serialDropped += 1024
        // Retain the setting in effect at the first surviving byte.
        let obsolete = 0
        while (formats[obsolete + 1]?.firstEvent <= this.serialDropped + 1) obsolete++
        if (obsolete) formats.splice(0, obsolete)
      }
    }
    this.cpu = c.board === 'uno' ? new Uno(firmware, tx) : new TeachingC3(firmware, tx)
    this.edit(c)
  }
  send(text: string) {
    if (!(this.cpu instanceof Uno)) return 'C3 teaching serial is output only'
    const reason = this.cpu.send(text)
    if (reason) return reason
    this.replayable = false
  }
  edit(c: Circuit) {
    if (this.cpu.cycles) this.replayable = false
    const previous = this.c
    this.c = c
    this.topology = compile(c)
    this.cap = c.parts.some((p) => p.kind === 'capacitor')
    this.sensors = c.parts
      .filter((p) => p.kind === 'cbt')
      .map((p) => new CBT(p, this.topology, c.board, this.cpu.cycles))
    this.chips = [
      ...c.parts.filter((p) => p.kind === 'cb8').map((p) => new CB8(p, this.topology, c.board)),
      ...this.sensors,
    ]
    this.outputs = {}
    this.deadline = this.cap ? this.cpu.cycles + 160 : Infinity
    // A topology change discharges stored energy; editing never rewinds the CPU.
    this.history = {}
    // Moving a dial or a latched switch does not change its physical setting.
    // Momentary contacts release when lifted and removed devices lose their state.
    const inputs: Inputs = {}
    for (const p of c.parts) {
      const prior = previous.parts.find((x) => x.id === p.id && x.kind === p.kind)
      if (p.kind !== 'button' && prior && prior.setting === p.setting && this.inputs[p.id] !== undefined)
        inputs[p.id] = this.inputs[p.id]
      else if (p.setting !== undefined) inputs[p.id] = p.setting
    }
    this.inputs = inputs
    this.events = []
    this.turns.clear()
    this.energy = {}
    this.lastFrame = this.time = this.chargeAt = this.cpu.cycles
    // Record a boundary even when the only change is a removed branch.
    this.resolve(this.cpu.cycles, true)
  }
  integrate(to: number) {
    for (const [id, i] of Object.entries(this.reading.amps))
      if (i > 0) this.energy[id] = (this.energy[id] ?? 0) + i * (to - this.time)
    this.time = to
  }
  private electrical(dt: number) {
    return solve(this.c, this.topology, this.drive, this.inputs, this.history, dt || 1e-12, this.outputs)
  }
  private resolve(at = this.cpu.cycles, edited = false, probe = false) {
    this.integrate(at)
    if (this.cpu.dirty) this.drive = this.cpu.drivers()
    const dt = this.cap ? (at - this.chargeAt) / 16e6 : 0
    let r = this.electrical(dt)
    if (this.chips.length && !probe) {
      // Clock all chips from one solved state before any of their new
      // outputs load the bus. Only the settled state reaches GPIO or the
      // trace. Re-solving this instant must not integrate a capacitor twice.
      for (let pass = 0; ; pass++) {
        let changed = false
        for (const chip of this.chips) {
          chip.update(r, at, this.inputs)
          const id = chip.part.id
          if ((this.outputs[id] ?? 'Z') !== chip.status.output) changed = true
          this.outputs[id] = chip.status.output
        }
        if (!changed) break
        if (pass >= 8) throw Error('IC outputs did not settle. Check for clock or select feedback.')
        r = this.electrical(dt)
      }
    }
    const issues: Diagnostic[] = []
    for (const { part, status } of this.chips)
      if (status.fault)
        issues.push({
          code: 'IC_STATE',
          message: `${part.id} · ${status.fault}`,
          pins: status.faultPin ? [status.faultPin, 'GND'] : [part.pins[2], part.pins[3]],
        })
    if (this.sensors.length > 1) {
      const addresses = new Map<string, Part>()
      for (const {
        part,
        bus,
        status: { address },
      } of this.sensors) {
        if (address == null) continue
        const key = `${bus}:${address}`
        const previous = addresses.get(key)
        if (previous)
          issues.push({
            code: 'DUPLICATE_ADDRESS',
            message: `${previous.id} and ${part.id} · Duplicate I²C address 0x${address.toString(16)}. Their SDA outputs share one bus.`,
            pins: [previous.pins[0], part.pins[0]],
          })
        else addresses.set(key, part)
      }
    }
    if (issues.length) r = diagnosed(r, [...r.diagnostics, ...issues])
    // An ADC observation between integration ticks must not move the grid
    // or change subsequent voltages by subdividing a backward-Euler step.
    if (dt && !probe) {
      commitCapacitors(this.c, r, this.history)
      this.chargeAt = at
    }
    this.reading = r
    this.cpu.sample(r)
    const values = { ...r.volts }
    for (const id in r.amps) values[id in r.volts ? `I:part:${id}` : id] = r.amps[id]
    for (const pin in this.drive) values[`I:${pin}`] ??= 0
    const last = this.trace.at(-1)
    if (
      edited ||
      !last ||
      Object.keys(values).some((k) => {
        const x = values[k],
          prior = last.values[k]
        return (
          r.logic[k] !== last.bits[k] ||
          (typeof x === 'number' && typeof prior === 'number' ? Math.abs(x - prior) > 1e-9 : x !== prior)
        )
      })
    ) {
      const sample: Sample = { cycle: this.time, values, bits: r.logic }
      if (edited && this.trace.length) sample.rewired = true
      this.trace.push(sample)
      if (this.trace.length > 8192) {
        this.trace.splice(0, 2048)
        this.gap = true
      }
    }
  }
  set(id: string, value: number, bounce = false) {
    this.events = this.events.filter((e) => e.id !== id)
    this.turns.delete(id)
    if (this.cap && this.cpu.cycles > this.chargeAt) this.resolve()
    this.apply(id, value)
    if (bounce)
      for (const [i, us] of bounceUs.entries())
        this.events.push({ id, value: i % 2 ? value : 1 - value, cycle: this.cpu.cycles + us * 16 })
    this.events.sort((a, b) => a.cycle - b.cycle)
    this.resolve()
  }
  // Queue relative motion against the last requested brush step. Pointer
  // updates can be much faster than a frame, particularly in slow motion.
  // Log only the transitions actually reached, including contact chatter.
  turn(id: string, quarters: number, bounce = false) {
    if (
      !Number.isInteger(quarters) ||
      !quarters ||
      Math.abs(quarters) > positions ||
      !this.c.parts.some((p) => p.id === id && p.kind === 'encoder')
    )
      return
    const now = this.cpu.cycles
    const tail = this.turns.get(id)
    let cycle = Math.max(now, tail?.cycle ?? 0)
    let value = tail?.value ?? this.inputs[id] ?? 0
    if (cycle + Math.abs(quarters) * phaseTicks > now + positions * phaseTicks) return
    // Taking over a recording supersedes that device's future replay events.
    if (!tail) this.events = this.events.filter((e) => e.id !== id)
    for (let n = 0; n < Math.abs(quarters); n++) {
      const before = value
      value = brush(before + Math.sign(quarters))
      cycle += phaseTicks
      this.events.push({ id, cycle, value })
      if (bounce)
        chatterUs.forEach((us, i) => {
          this.events.push({ id, cycle: cycle + us * 16, value: i % 2 ? value : before })
        })
    }
    this.turns.set(id, { id, cycle, value })
    this.events.sort((a, b) => a.cycle - b.cycle)
    return cycle + phaseTicks
  }
  // Different DIP sliders can arrive before the next display frame. Apply
  // each operation against the worker's actual bits, then log the full mask.
  contact(id: string, bit: number, closed?: boolean) {
    const value = this.inputs[id] ?? 0
    const next = switchSetting(value, bit, closed)
    if (value !== next) this.set(id, next)
  }
  private apply(id: string, value: number) {
    this.inputs[id] = value
    if (this.log.length < 4096) this.log.push({ cycle: this.cpu.cycles, id, value })
    else this.replayable = false
  }
  advance(until: number, trigger?: Trigger) {
    let changes = 0
    const cpu = this.cpu
    const adc = cpu instanceof Uno ? cpu.adc : undefined
    while (cpu.cycles < until) {
      const edge = this.events[0]?.cycle ?? Infinity
      cpu.advance(Math.min(until, edge, this.deadline))
      const at = cpu.cycles
      const adcBoundary = adc && at >= adc.boundary
      if (cpu.dirty || at >= this.deadline || at >= edge || adcBoundary) {
        const before = this.reading.logic
        if (this.cap && at > this.chargeAt) {
          // Integrate with the previous drives before applying the new edge.
          const dirty = cpu.dirty
          cpu.dirty = false
          if (at >= this.deadline) {
            this.resolve(this.deadline)
            this.deadline += 160
          }
          if ((dirty || at >= edge) && at > this.chargeAt) this.resolve()
          cpu.dirty = dirty
        }
        if (cpu.dirty) this.resolve()
        if (adcBoundary) {
          if (this.cap && at > this.time) this.resolve(at, false, true)
          adc.settled()
        }
        // Paused changes follow the CPU boundary (including a sample already
        // held there). Keep their individual electrical states in log order,
        // even if several switches were flipped at the very same tick.
        while (this.events.length && this.events[0].cycle <= at) {
          const e = this.events.shift()!
          this.apply(e.id, e.value)
          this.resolve()
        }
        if (trigger && crossed(trigger.edge, before[trigger.pin], this.reading.logic[trigger.pin]))
          return true
        if (++changes > 50000)
          throw Error('Too many electrical events in this time slice. Reduce speed.')
      }
    }
    return false
  }
  beginExposure() {
    this.energy = {}
    this.lastFrame = this.cpu.cycles
    // Start a fresh display integral without altering the capacitor clock.
    for (const [id, i] of Object.entries(this.reading.amps))
      if (i > 0) this.energy[id] = -i * (this.lastFrame - this.time)
  }
  frame(paused?: boolean): Frame {
    const cycle = this.cpu.cycles
    for (const sensor of this.sensors) sensor.convert(cycle)
    const adc = this.cpu instanceof Uno ? this.cpu.adc : undefined
    const warnings = adc?.warnings ?? []
    const brightness: Inputs = {}
    for (const id in this.reading.amps) {
      const avg =
        cycle > this.lastFrame
          ? ((this.energy[id] ?? 0) + this.reading.amps[id] * (cycle - this.time)) /
            (cycle - this.lastFrame)
          : this.reading.amps[id]
      brightness[id] = intensity(avg)
    }
    // A frozen exposure spanning two glyphs can spell a third, unrelated
    // number. Stop the display on the actual conducting paths at this tick.
    if (paused)
      for (const p of this.c.parts)
        if (isDigit(p.kind))
          for (const { id } of displayPaths(p)) brightness[id] = intensity(this.reading.amps[id])
    this.beginExposure()
    return {
      cycle,
      paused,
      brightness,
      drive: this.drive,
      registers:
        this.chips.length > this.sensors.length
          ? Object.fromEntries(
              this.chips
                .filter((chip) => chip instanceof CB8)
                .map(({ part, status }) => [part.id, { ...status }]),
            )
          : undefined,
      thermometers: this.sensors.length
        ? Object.fromEntries(this.sensors.map(({ part, status }) => [part.id, { ...status }]))
        : undefined,
      reading: warnings.length
        ? diagnosed(this.reading, [...warnings, ...this.reading.diagnostics])
        : this.reading,
      adc: adc?.conversions ?? [],
      adcDropped: adc?.dropped ?? 0,
      inputs: this.inputs,
      pc: this.cpu.pc,
      baud: this.cpu.baud,
      serial: this.serial,
      serialDropped: this.serialDropped,
      serialFormats: this.serialFormats,
      serialPort: this.cpu instanceof Uno ? this.cpu.serialPort : undefined,
      trace: this.trace,
      rate: 0,
      gap: this.gap,
      samples: this.cpu.samples,
      log: this.log,
      replayable: this.replayable,
    }
  }
  get output() {
    return profiles[this.c.board].output
  }
}
