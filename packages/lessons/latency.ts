import type { Frame } from '../runtime/frame'
import type { Circuit, Topology } from '../topology'
import { lampPath } from './button'
import { latencyStarts } from './classroom'

type Start = (typeof latencyStarts)[number]['ms']
export type LatencyReading = {
  ms?: Start
  close: number
  open: number
  rise: number
  fall: number
  index: number
  write: number
  volts: number
  amps: number
  unwritten: number
  lastLF: number
  frameCycles: number
}
export type LatencyHistory = Partial<Record<Start, LatencyReading>>

export function latencyPath(c: Circuit, t: Topology) {
  const path = lampPath(c, t, 'toggle')
  if (c.board === 'uno' && path?.sw.id === 'S1' && path.led.id === 'LED1') return path
}

const prefix = 'READY\r\nUP\r\n'
const expected = prefix + 'DOWN\r\nUP\r\n'

// Correlate a single observed pulse with a complete, unambiguous print.
// The first D in the byte stream belongs to READY, not DOWN.
export function latencyReading(f: Frame): { reason?: string; reading?: LatencyReading } {
  if (f.error || !f.cycle) return { reason: 'Choose a start time. Try 1 ms, then 12 ms.' }
  if (!f.paused) return { reason: 'Pause after the final UP to read the delay.' }
  if (f.gap || f.serialDropped || f.trace.some((s) => s.rewired))
    return { reason: 'Need an unbroken trace from startup. Restart a trial.' }
  const [press, release] = f.log
  if (!press) return { reason: 'Close S1 for one step, or restart with a time above.' }
  if (f.log.length > 2 || press.id !== 'S1' || !press.value || release?.value)
    return { reason: 'Use one closure from an open switch. Restart a trial.' }
  if (!release)
    return {
      reason:
        f.cycle > press.cycle
          ? 'Reopen S1, then run to finish printing.'
          : 'Step once with S1 closed, then reopen it.',
    }
  const close = press.cycle
  const open = release.cycle
  const serial = f.serial
  const text = String.fromCharCode(...serial.map((b) => b.byte))
  if (text !== expected && expected.startsWith(text))
    return { reason: 'Run until DOWN and the final UP finish, then pause.' }
  const format = f.serialFormats[0]
  if (
    text !== expected ||
    release.id !== 'S1' ||
    !f.serialPort?.tx ||
    f.serialFormats.length !== 1 ||
    format.firstEvent !== 1 ||
    format.format !== '8N1' ||
    format.frameCycles !== 16640 ||
    serial.some((s, i) => s.cycle > f.cycle || (i > 0 && s.cycle <= serial[i - 1].cycle))
  )
    return { reason: 'Expected READY, UP, DOWN, UP from the ButtonLamp sketch.' }

  // Final solve at a tick wins, as on the scope. A callback between two
  // solves sees the held voltage and LED current, not the final state.
  const index = prefix.length
  const write = serial[index].cycle
  const states = [...new Map(f.trace.map((s) => [s.cycle, s])).values()]
  const edges = (pin: string) =>
    states.filter((s, i) => i === 0 || s.bits[pin] !== states[i - 1].bits[pin])
  const input = edges('D2')
  const output = edges('D8')
  const atWrite = states.filter((s) => s.cycle <= write).at(-1)
  const volts = atWrite?.values.D8
  const amps = atWrite?.values.LED1
  if (
    input.map((s) => s.bits.D2).join('') !== 'Z101' ||
    output.map((s) => s.bits.D8).join('') !== 'Z010' ||
    input[2].cycle !== close ||
    input[3].cycle !== open ||
    output[2].cycle <= close ||
    output[2].cycle >= Math.min(write, open) ||
    output[3].cycle <= open ||
    volts == null ||
    amps == null
  )
    return { reason: 'Need one complete D2 pulse and D8 response. Restart a trial.' }
  const rise = output[2].cycle
  return {
    reading: {
      ms: open - close === 16000 ? latencyStarts.find((s) => s.cycle === close)?.ms : undefined,
      close,
      open,
      rise,
      fall: output[3].cycle,
      index,
      write,
      volts,
      amps,
      unwritten: serial.slice(0, index).filter((b) => b.cycle > rise).length,
      lastLF: serial[index - 1].cycle,
      frameCycles: format.frameCycles,
    },
  }
}

export function latencyTable(before: LatencyHistory, reading?: LatencyReading): LatencyHistory {
  return reading?.ms ? { ...before, [reading.ms]: reading } : before
}
