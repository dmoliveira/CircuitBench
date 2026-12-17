// The UI reads worker messages without loading either CPU implementation.
import type { Uno } from '../board-uno'
import type { Conversion } from '../board-uno/adc'
import type { TeachingSample } from '../board-c3/adc'
import type { LedcStatus } from '../board-c3/ledc'
import type { c3Print } from '../board-c3/print'
import type { SpiStatus } from '../board-c3/spi'
import { blank, type Driver, type Inputs, type Reading } from '../electrical'
import type { ShiftStatus } from '../electrical/cb8'
import type { ThermometerStatus } from '../electrical/cbt'
import type { Part } from '../topology'
import type { ReplayIssue } from './replay'

// Uno ticks between scheduled capacitor solves (10 µs at 16 MHz). ADC
// observations can add trace points, but do not advance this grid.
export const capacitorStep = 160

export type Sample = {
  cycle: number
  values: Record<string, number | null>
  bits: Record<string, 0 | 1 | 'X' | 'Z'>
  // A circuit edit can move a lead without advancing the clock. A timestamp
  // alone cannot identify which side of that boundary a reading came from.
  rewired?: true
}
export type Byte = { cycle: number; byte: number }
export type AdcSample = Conversion | TeachingSample
// The first event number is one-based, matching the UI and CSV. Runs of
// identically configured bytes share one entry in the worker message.
export type SerialFormat = { firstEvent: number; format: string; frameCycles: number }
export type Stimulus = { cycle: number; id: string; value: number }
export type Trigger = { pin: string; edge: 'rising' | 'falling' }
export type Frame = {
  cycle: number
  // Last applied control or wiring change, even after trace/log eviction.
  changeTick: number
  // A switch can change while paused. An edit at that same tick can also
  // change a load immediately, without waiting for another CPU instruction.
  inputTick?: number
  reading: Reading
  serial: Byte[]
  serialDropped: number
  serialFormats: SerialFormat[]
  serialPort?: Uno['serialPort']
  printModel?: typeof c3Print.model
  adc: AdcSample[]
  adcDropped: number
  ledc?: LedcStatus
  spi?: SpiStatus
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
  replayIssue?: ReplayIssue
}
export const emptyFrame: Frame = {
  cycle: 0,
  changeTick: 0,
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
