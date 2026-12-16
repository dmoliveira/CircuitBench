import type { Frame } from '../runtime/frame'
import { component, type Circuit, type Part, type Topology } from '../topology'
import { footprint } from '../topology/placement'

// Keep the electrical observation before a load change, not a second CPU
// or a copy of the trace. Two DC states can have the very same clock tick.
export type DividerSnapshot = {
  c: Circuit
  t: Topology
  f: Pick<Frame, 'cycle' | 'reading' | 'drive' | 'error'>
}
export type DividerState = { before?: DividerSnapshot; prediction?: string }

// The labels in this exercise refer to three specific branches. Equivalent
// clips and either lead order work. An extra path could take some current.
export function dividerPath(c: Circuit, t: Topology) {
  if (c.board !== 'uno' || c.wires.length !== 3 || ![2, 3].includes(c.parts.length)) return
  if (new Set(['5V', 'A0', 'GND'].map(t.net)).size !== 3) return
  function branch(id: string, from: string, to: string) {
    const part = c.parts.find((p) => p.id === id && p.kind === 'resistor')
    if (!part) return
    const [a, b] = part.pins.map(t.net)
    if (a === t.net(from) && b === t.net(to)) return { part, reversed: false }
    if (b === t.net(from) && a === t.net(to)) return { part, reversed: true }
  }
  const top = branch('R1', '5V', 'A0')
  const bottom = branch('R2', 'A0', 'GND')
  const load = branch('R3', 'A0', 'GND')
  if (top && bottom && (load || c.parts.length === 2)) return { top, bottom, load }
}

export function dividerReading({ c, t, f }: DividerSnapshot) {
  if (!f.cycle || f.error || f.drive.A0 !== 'Z') return
  const path = dividerPath(c, t)
  const volts = f.reading.volts.A0
  if (!path || volts == null || !Number.isFinite(volts)) return
  // Use the direction from supply to ground, also when a physical resistor
  // is reversed. The multimeter can be opened in this same direction.
  const amps = (branch: typeof path.top) => f.reading.amps[branch.part.id] * (branch.reversed ? -1 : 1)
  const top = amps(path.top)
  const bottom = amps(path.bottom)
  const load = path.load && amps(path.load)
  if (![top, bottom, load ?? 0].every(Number.isFinite)) return
  return { circuit: c, path, tick: f.cycle, volts, top, bottom, load }
}
export type DividerReading = NonNullable<ReturnType<typeof dividerReading>>

export function dividerPair(now: DividerReading, before?: DividerSnapshot) {
  const then = before && dividerReading(before)
  if (!then || !!then.path.load === !!now.path.load) return
  // Only R3 may differ. In particular don't infer an earlier measurement
  // from a similar voltage on a changed R1 or a different return.
  const base = (c: Circuit) =>
    JSON.stringify([
      c.parts.filter((p) => p.id !== 'R3').map((p) => [p.id, p.value, p.pins]),
      c.wires.map((w) => [w.id, w.pins]),
    ])
  if (base(then.circuit) !== base(now.circuit)) return
  return now.path.load ? { bare: then, loaded: now } : { bare: now, loaded: then }
}

// Prefer the Lab 06 holes. On a rearranged divider require a free pair of
// sockets at the right resistor pitch on the same two electrical nets.
export function loadPart(c: Circuit, t: Topology): Part | undefined {
  if (c.wires.some((w) => w.id === 'R3')) return
  const part = { ...component(c, 'resistor'), value: 10000 }
  const sockets = t.groups[t.net('A0')].filter((id) => !t.holes[id].header && !t.used.has(id))
  sockets.sort((a, b) => Number(b === 'i14') - Number(a === 'i14'))
  for (const turns of [0, 2, 1, 3]) {
    const shape = footprint(t, part, turns)
    for (const id of sockets) {
      const seat = shape.at(t.holes[id])
      if (seat && !seat.blocked && t.net(seat.pins[1]) === t.net('GND'))
        return { ...part, pins: seat.pins }
    }
  }
}
