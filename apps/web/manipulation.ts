import {
  pitch,
  placedSockets,
  type Circuit,
  type Layout,
  type Offset,
  type Part,
  type Topology,
  type Wire,
} from '../../packages/topology'
import { footprint, leadNames, followPlugs } from '../../packages/topology/placement'
import { centre, type Pose } from '../../packages/scene/geometry'
import type { Projection } from '../../packages/scene/view'

export type Point2 = { x: number; y: number }
export type Lift = {
  type: 'lift'
  part: Part
  turns: number
  first: boolean
  from?: Point2
  shape: ReturnType<typeof footprint>
}
export type Action =
  | Lift
  | { type: 'plug'; wire: Wire; end: number; from: Point2 }
  | { type: 'board'; board: keyof Layout; from: Point2 }
export type Preview = {
  pose: Pose
  title: string
  note?: string
  error?: string
  warning?: boolean
  pins: string[]
  labels?: string[]
  affected?: string[]
}
export function lift(t: Topology, part: Part, turns = 0, first = false, from?: Point2): Lift {
  return { type: 'lift', part, turns, first, from, shape: footprint(t, part, turns) }
}

export function nearestHole(holes: Pose['holes'], projection: Projection, p: Point2) {
  let distance = Math.max(6, projection.scale * 1.37),
    id = ''
  for (const s of Object.values(holes)) {
    const { x, y } = projection.xy([s.x, s.y, s.z])
    const d = Math.hypot(x - p.x, y - p.y)
    if (d < distance) {
      distance = d
      id = s.id
    }
  }
  return id
}

export function preview(
  action: Action,
  p: Point2,
  c: Circuit,
  t: Topology,
  projection: Projection,
  follow = false,
  touch = false,
): Preview {
  const pose: Pose = { layout: c.layout, holes: t.holes }
  const { ground, xy } = projection
  // Unproject at the height of the grabbed object. Even off-centre grabs and
  // perspective views retain the initial pointer-to-body offset.
  function shift(from: Point2, z: number): Offset {
    const a = ground(from.x, from.y, z),
      b = ground(p.x, p.y, z)
    return a && b ? [b[0] - a[0], b[1] - a[1]] : [0, 0]
  }
  if (action.type === 'board') {
    const { board, from } = action
    const bread = board === 'breadboard'
    const [dx, dy] = shift(from, bread ? 5 : 2)
    const [x, y] = c.layout?.[board] ?? [0, 0]
    const layout: Layout = { ...c.layout, [board]: [x + dx, y + dy] }
    const [bx, by] = layout.breadboard ?? [0, 0]
    const [tx, ty] = layout.controller ?? [0, 0]
    const overlap =
      Math.abs((c.board === 'uno' ? -48 : -44.57) + tx - (46 + bx)) < (c.board === 'uno' ? 81 : 58) &&
      Math.abs(by - ty) < 56
    const outside = Math.abs(x + dx) > 160 || Math.abs(y + dy) > 140
    return {
      pose: { layout, holes: placedSockets(c.board, layout) },
      pins: [],
      title: bread ? 'Breadboard' : c.board === 'uno' ? 'Arduino Uno R3' : 'ESP32-C3',
      note: 'Wires stay connected',
      error: overlap ? 'Boards overlap' : outside ? 'Outside the mat' : undefined,
    }
  }
  if (action.type === 'plug') {
    const { wire, end, from } = action
    const start = t.holes[wire.pins[end]]
    const tip = xy([start.x, start.y, start.z])
    const cursor = { x: p.x + tip.x - from.x, y: p.y + tip.y - from.y }
    const id = nearestHole(t.holes, projection, cursor)
    const socket = t.holes[id],
      owner = t.used.get(id)
    const [x, y] = ground(cursor.x, cursor.y, 5) ?? [start.x, start.y]
    const error = !socket
      ? 'Choose a socket'
      : owner && id !== start.id
        ? `${id} holds ${owner}`
        : undefined
    pose.plug = {
      id: wire.id,
      end,
      tip: socket ? { ...socket, z: socket.z + 1.5 } : { ...start, x, y, z: 10 },
    }
    return {
      pose,
      pins: socket ? [id] : [],
      title: `${wire.id} · ${wire.pins[1 - end]} → ${id || '…'}`,
      error,
    }
  }
  const { part, turns, first, from, shape } = action
  const [cx, cy, z] = centre(part, t.holes)
  const [u, v] = from ? shift(from, z) : (ground(p.x, p.y, 5) ?? [0, 0])
  const x = from ? cx + u : u,
    y = from ? cy + v : v
  const seat = shape.nearest(x, y, first)
  const pins = seat?.pins ?? []
  const labels = leadNames(part.kind)
  let error = !seat
    ? 'Align all leads with holes'
    : seat.blocked
      ? `${seat.blocked} holds ${t.used.get(seat.blocked)}`
      : undefined
  const dualRow = part.pins.length >= 8
  const same = dualRow
    ? new Set(pins.map((pin) => t.holes[pin].strip)).size < pins.length
    : pins.length > 1 && t.net(pins[0]) === t.net(pins[part.kind === 'button' ? 2 : 1])
  const change =
    !error && t.used.get(part.pins[0]) === part.id ? followPlugs(t, c.wires, part, pins) : undefined
  const affected = change?.affected ?? []
  if (follow && change) {
    pose.replug = change.next
    error = change.error
  }
  // Let the lifted body follow the hand between detents. The target rings
  // stay on the exact sockets that will be committed.
  const px = x + (first ? shape.cx : 0),
    py = y + (first ? shape.cy : 0)
  const pull = seat && !error ? Math.max(0, 0.85 - Math.hypot(seat.x - px, seat.y - py) / pitch) : 0
  pose.pickup = {
    part,
    x: px + ((seat?.x ?? px) - px) * pull,
    y: py + ((seat?.y ?? py) - py) * pull,
    turns,
    lift: error ? 6 : 3.8,
  }
  const leads =
    dualRow && pins.length
      ? `${part.kind === 'cbt' ? 'CB-T' : part.kind === 'cb8' ? 'CB8' : part.id} · Pin 1 ${pins[0]} · Pin ${pins.length} ${pins.at(-1)}`
      : pins.map((pin, i) => `${labels[i]} ${pin}`).join('  ·  ')
  return {
    pose,
    pins,
    labels,
    affected,
    error,
    title: leads || part.id,
    warning: same,
    note: same
      ? dualRow
        ? 'Pins share a strip · straddle the centre gap'
        : 'Same conductor · contacts bypassed'
      : affected.length
        ? pose.replug
          ? `Moving ${affected.join(', ')} with ${part.id}`
          : `${affected.join(', ')} ${affected.length === 1 ? 'stays' : 'stay'} put${touch ? '' : ' · Shift to bring ' + (affected.length === 1 ? 'it' : 'them')}`
        : touch
          ? 'Release to seat'
          : 'R · rotate',
  }
}
