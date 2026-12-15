import type { Diagnostic, Level } from '../electrical'
import type { Frame, Sample } from '../runtime'
import { profiles, type Circuit, type Topology } from '../topology'
import { busHex, type I2cConfig, type I2cTransfer } from './i2c'

export type MissingAck = Omit<Diagnostic, 'code'> & {
  code: 'BUS_NO_ACK'
  sampleTick: number
  volts: number | null
  start: number
  byte: number
}
export type Finding = Diagnostic | MissingAck

// The controller normally NACKs the last byte of a read. Only the target's
// turn to acknowledge can produce this observation. The wires cannot tell
// us whether the target was absent, unpowered or listening at another address.
export function missingAck(
  trace: Sample[],
  config: I2cConfig,
  transfer?: I2cTransfer,
): MissingAck | undefined {
  if (!transfer || transfer.fault) return
  const byte = transfer.words.findIndex((w) => !w.ack && (w.start != null || !w.read))
  if (byte < 0) return
  for (let i = trace.length - 1; i >= 0 && trace[i].cycle >= transfer.start; i--) {
    if (trace[i].rewired) return
  }
  const word = transfer.words[byte]
  const sample = word.samples[8]
  const phase = word.start != null ? 'address' : `data byte ${busHex(word.raw)}`
  return {
    code: 'BUS_NO_ACK',
    message: `I²C · No ACK for ${phase} at 0x${busHex(word.address)}. Check the address, power and pull-ups.`,
    sampleTick: sample.cycle,
    volts: sample.volts,
    pins: [config.sda, 'GND'],
    start: transfer.start,
    byte,
  }
}

export const findingKey = (d: Finding) => [d.code, ...d.pins, d.branch].join(':')

// A short can generate a current warning at each driver and X at every
// receiver. Keep those measurements with the conflict on that conductor.
export function groupFindings(t: Topology, findings: Finding[]) {
  const groups: { main: Finding; related: Finding[] }[] = []
  const conflicts = new Map<string, Finding[]>()
  const returns = new Map<string, Finding[]>()
  for (const d of findings) {
    const net = t.net(d.pins[0])
    const sink = t.net(d.pins[1])
    const prior =
      d.code === 'CURRENT_RANGE' || d.code === 'INDETERMINATE'
        ? conflicts.get(net)
        : d.code === 'OPEN_RETURN'
          ? returns.get(sink)
          : undefined
    if (prior) {
      prior.push(d)
      continue
    }
    const related: Finding[] = []
    groups.push({ main: d, related })
    if (d.code === 'DRIVE_CONFLICT') conflicts.set(net, related)
    if (d.code === 'OPEN_RETURN') returns.set(sink, related)
    if (d.code === 'OPEN_COMMON') returns.set(net, related)
  }
  return groups
}

type Observation = {
  tick: number
  contact: number
  lamp: number
  input: Level
  output: Level
}

// Keep actual measurements, including a zero contact current when there
// is no bias. It does not by itself establish the mechanical switch state.
export function buttonSequence(c: Circuit, f: Frame) {
  const switches = c.parts.filter((p) => p.kind === 'button' || p.kind === 'toggle')
  const lamps = c.parts.filter((p) => p.kind === 'led')
  if (switches.length !== 1 || lamps.length !== 1 || !f.cycle) return
  const contact = switches[0].id
  const lamp = lamps[0]
  const { input, output } = profiles[c.board]
  const rows: Observation[] = []
  // Work backwards from the present topology. Collapse simultaneous
  // changes to the same final state the logic cursor will display.
  for (let i = f.trace.length - 1; i >= 0;) {
    const { cycle, bits, values } = f.trace[i]
    const amps = (id: string) => values[id in bits ? `I:part:${id}` : id]
    const a = amps(contact),
      b = amps(lamp.id)
    if (a == null || b == null || bits[input] == null || bits[output] == null) break
    const row = { tick: cycle, contact: a, lamp: b, input: bits[input], output: bits[output] }
    const later = rows[0]
    if (
      later &&
      later.input === row.input &&
      later.output === row.output &&
      Math.abs(later.contact - a) < 1e-9 &&
      Math.abs(later.lamp - b) < 1e-9
    ) {
      rows[0] = row
    } else if (rows.length === 6) break
    else rows.unshift(row)
    while (i >= 0 && f.trace[i].cycle === cycle && !f.trace[i].rewired) i--
    if (f.trace[i]?.rewired && f.trace[i].cycle === cycle) break
  }
  if (!rows.length) return
  // Pair only observed, distinct edges in one uninterrupted low interval.
  // Even then, no instruction trace proves which input the sketch read.
  let fall: number | undefined
  let pair: [number, number] | undefined
  for (let i = 1; i < rows.length; i++) {
    const before = rows[i - 1],
      row = rows[i]
    if (row.input !== 0 || (row.output !== 0 && row.output !== 1)) fall = undefined
    if (before.input === 1 && row.input === 0 && before.output === 0 && row.output === 0) fall = row.tick
    if (fall != null && before.output === 0 && row.output === 1) {
      pair = [fall, row.tick]
      fall = undefined
    }
  }
  return { rows, contact, input, output, lamp, pair }
}
