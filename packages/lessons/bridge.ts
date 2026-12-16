import { inputSetting, type Frame } from '../runtime/frame'
import type { Circuit, Part, Topology } from '../topology'
import { between } from './midpoint'

// The model assumes two independent dividers and no other load on either
// midpoint. A missing jumper must not be mistaken for perfect balance.
export function bridgePath(c: Circuit, t: Topology) {
  if (c.board !== 'uno' || c.wires.length !== 7) return
  if (t.headers.some(({ id, strip }) => t.used.has(id) && !['5V', 'GND', 'A0', 'A1'].includes(strip)))
    return
  const toggle = c.parts.find((p) => p.id === 'S1' && p.kind === 'toggle')
  const junction = toggle?.pins.find((pin) => t.net(pin) !== t.net('A1'))
  if (!junction || new Set(['5V', 'A0', 'A1', 'GND', junction].map(t.net)).size !== 5) return
  const branch = between(c, t)
  const r1 = branch('R1', '5V', 'A0')
  const r2 = branch('R2', 'A0', 'GND')
  const r3 = branch('R3', '5V', 'A1')
  const r4 = branch('R4', 'A1', 'GND')
  const load = branch('R5', 'A0', 'A1')
  const r6 = branch('R6', junction, 'GND')
  const s1 = branch('S1', 'A1', junction, 'toggle')
  if (!r1 || !r2 || !r3 || !r4 || !r6 || !s1 || c.parts.length !== (load ? 7 : 6)) return
  return { r1, r2, r3, r4, load, r6, s1 }
}
export type BridgePath = NonNullable<ReturnType<typeof bridgePath>>

export function bridgeReading(path: BridgePath, f: Frame) {
  if (!f.cycle || f.error || f.drive.A0 !== 'Z' || f.drive.A1 !== 'Z') return
  const { A0: a, A1: b } = f.reading.volts
  if (a == null || b == null || !Number.isFinite(a - b)) return
  const { load, s1 } = path
  const amps = load && f.reading.amps.R5 * (load.reversed ? -1 : 1)
  if (load && !Number.isFinite(amps)) return
  // S1 is a physical shunt. Unlike a firmware output it responds before
  // another CPU tick or ADC conversion, including while paused.
  const closed = !!inputSetting(s1.part, f)
  return { a, b, delta: a - b, amps, closed, load: load?.part.value, tick: f.cycle }
}
export type BridgeReading = NonNullable<ReturnType<typeof bridgeReading>>

// A separate prediction for the explanation, never a substitute for a
// missing reading. Include the closed contact in series with R6.
export function bridgeModel({ r1, r2, r3, r4, r6, s1, load }: BridgePath, closed: boolean) {
  const parallel = (a: number, b: number) => (a * b) / (a + b)
  const tail = closed ? parallel(r4.part.value, s1.part.value + r6.part.value) : r4.part.value
  const open =
    (5 * r2.part.value) / (r1.part.value + r2.part.value) - (5 * tail) / (r3.part.value + tail)
  const series = parallel(r1.part.value, r2.part.value) + parallel(r3.part.value, tail)
  const amps = load && open / (series + load.part.value)
  return { open, series, amps }
}

// A refit uses the original transverse position. Leave occupied or rewired
// sockets alone; Undo can restore a part that was elsewhere on the board.
export function bridgeSeat(c: Circuit, t: Topology): Part | undefined {
  const pins = ['d15', 'g15']
  if (pins.some((pin, i) => t.used.has(pin) || t.net(pin) !== t.net(`A${i}`))) return
  if (c.wires.some((w) => w.id === 'R5')) return
  return { id: 'R5', kind: 'resistor', pins, value: 1000 }
}
