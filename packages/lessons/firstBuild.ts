import { buttonCircuit, catalogue, component, type Circuit, type Kind, type Topology } from '../topology'
import { footprint } from '../topology/placement'

// This is a recipe for one physical layout, not a test of behaviour. The
// two independent press schedules are still the way to check the circuit.
export const recipe = [
  ...buttonCircuit.parts,
  ...buttonCircuit.wires.map((w) => ({ ...w, kind: 'wire' as const })),
]
const titles = [
  'Limit the current',
  'Point the LED forward',
  'Span the centre gap',
  'Feed the resistor',
  'Return to ground',
  'Read the switch',
  'Ground the other side',
]
const reasons = [
  'The 1 kΩ resistor limits the current through the LED. Either end can face the output.',
  'The anode (+) shares a clip with the resistor. The cathode (−) goes on a separate clip.',
  'The two pins on each side are already joined. Pressing the button connects the sides.',
  'D8 supplies current to the resistor when the sketch drives the pin high.',
  'The LED needs a closed path. Join the cathode’s clip to a ground pin.',
  'D2 listens to the button. The sketch switches on a pull-up, so the open input reads high.',
  'All GND pins share the same ground. Pressing the button will pull D2 low.',
]
export type BuildStep = {
  index: number
  title: string
  reason: string
  kind: Kind | 'wire'
  pins: string[]
  colour?: string
}
export type BuildPlan = {
  total: number
  placed: ({ id: string; pins: string[] } | undefined)[]
  next?: BuildStep
  conflict?: { id: string; message: string }
  variation?: string
}

export function firstBuild(c: Circuit, t: Topology): BuildPlan {
  const strip = (id: string) => t.holes[id].strip
  const same = (a: string[], b: string[]) => a.every((pin, i) => strip(pin) === strip(b[i]))
  const placed: BuildPlan['placed'] = recipe.map(() => undefined)
  const total = recipe.length
  const variations = []
  for (const item of [...c.parts, ...c.wires]) {
    const kind = 'kind' in item ? item.kind : 'wire'
    const index = recipe.findIndex(
      (piece, i) =>
        !placed[i] &&
        piece.kind === kind &&
        (same(item.pins, piece.pins) || (kind !== 'led' && same(item.pins, [...piece.pins].reverse()))),
    )
    if (index === -1) {
      const piece = recipe.find((p) => p.kind === kind && p.kind !== 'wire')
      const hint = piece
        ? `The example uses ${piece.pins.join(' → ')}${kind === 'led' ? ', anode first' : ''}.`
        : 'Check this connection against the example.'
      return {
        placed,
        total,
        conflict: { id: item.id, message: `${item.id} uses ${item.pins.join(' → ')}. ${hint}` },
      }
    }
    const piece = recipe[index]
    if ('value' in item && 'value' in piece && item.value !== piece.value) {
      const unit = catalogue[item.kind][3]
      variations.push({
        id: item.id,
        message: `${item.id} is ${item.value} ${unit} (example: ${piece.value} ${unit}).`,
      })
    }
    placed[index] = item
  }
  const index = placed.findIndex((item) => !item)
  // Once the wiring is complete, experimenting with R1 or the LED knee
  // should leave the scope and Hold control available on a phone.
  if (index === -1) return { placed, total, variation: variations.map((v) => v.message).join(' ') }
  if (variations.length) return { placed, total, conflict: variations[0] }
  const piece = recipe[index]
  // Find a free neighbouring hole when the student has used our preferred
  // one. Substitutions must preserve every strip, polarity and lead spacing.
  const free = (pin: string) =>
    [pin, ...Object.keys(t.holes).filter((id) => id !== pin && strip(id) === strip(pin))].filter(
      (id) => !t.used.has(id),
    )
  let pins: string[] | undefined
  if (piece.kind === 'wire') {
    pins = piece.pins.map((pin) => free(pin)[0])
  } else {
    const shape = footprint(t, component(c, piece.kind), 0)
    pins = free(piece.pins[0])
      .map((id) => shape.at(t.holes[id]))
      .find((seat) => seat && !seat.blocked && same(seat.pins, piece.pins))?.pins
  }
  if (!pins?.every(Boolean)) {
    const id = piece.pins.map((pin) => t.used.get(pin)).find(Boolean)!
    return {
      placed,
      total,
      conflict: { id, message: `Move ${id} to free the holes at ${piece.pins.join(' → ')}.` },
    }
  }
  return {
    placed,
    total,
    next: {
      index,
      kind: piece.kind,
      pins,
      title: titles[index],
      reason: reasons[index],
      colour: piece.kind === 'wire' ? piece.colour : undefined,
    },
  }
}
