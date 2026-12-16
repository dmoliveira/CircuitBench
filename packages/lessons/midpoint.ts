import type { Circuit, Topology } from '../topology'

// The divider and RC lessons use the same three clips. Match the actual
// nets, including equivalent holes and either orientation of a passive part.
export function midpoint(c: Circuit, t: Topology) {
  if (c.board !== 'uno' || c.wires.length !== 3) return
  if (new Set(['5V', 'A0', 'GND'].map(t.net)).size !== 3) return
  return between(c, t)
}

export function between(c: Circuit, t: Topology) {
  return (
    id: string,
    from: string,
    to: string,
    kind: 'resistor' | 'capacitor' | 'toggle' = 'resistor',
  ) => {
    const part = c.parts.find((p) => p.id === id && p.kind === kind)
    if (!part) return
    const [a, b] = part.pins.map(t.net)
    if (a === t.net(from) && b === t.net(to)) return { part, reversed: false }
    if (b === t.net(from) && a === t.net(to)) return { part, reversed: true }
  }
}
