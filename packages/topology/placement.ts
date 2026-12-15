import { pitch, type Offset, type Part, type Socket, type Topology } from '.'

// Relative physical centres, not row-letter arithmetic: e→f spans three pitches.
export function footprint(t: Topology, part: Part, turns: number) {
  const first = t.holes[part.pins[0]]
  const leads = part.pins.map((id) => {
    let x = t.holes[id].x - first.x,
      y = t.holes[id].y - first.y
    for (let i = 0; i < turns % 4; i++) [x, y] = [-y, x]
    return [x, y] as Offset
  })
  const cx = leads.reduce((v, p) => v + p[0], 0) / leads.length
  const cy = leads.reduce((v, p) => v + p[1], 0) / leads.length
  const sockets = Object.values(t.holes).filter((s) => !s.header)
  // Half-pitch units also distinguish the two rows of each power rail.
  const key = (x: number, y: number) =>
    Math.round((2 * (x - first.x)) / pitch) * 128 + Math.round((2 * (y - first.y)) / pitch)
  const grid = new Map(sockets.map((s) => [key(s.x, s.y), s.id]))
  function at(s: Socket) {
    if (s.header) return
    const pins: string[] = []
    for (const [dx, dy] of leads) {
      const id = grid.get(key(s.x + dx, s.y + dy))
      if (!id) return
      pins.push(id)
    }
    const blocked = pins.find((id) => t.used.has(id) && t.used.get(id) !== part.id)
    return { x: s.x + cx, y: s.y + cy, pins, blocked }
  }
  type Seat = NonNullable<ReturnType<typeof at>>
  const seats: Seat[] = []
  for (const s of sockets) {
    const seat = at(s)
    if (seat) seats.push(seat)
  }
  function nearest(x: number, y: number, byFirst = false) {
    let best: Seat | undefined,
      score = pitch * 1.18
    // Favour the closest free seat near a boundary, but never silently skip
    // over a socket the user is pointing straight at.
    for (const seat of seats) {
      const distance = Math.hypot(seat.x - x - (byFirst ? cx : 0), seat.y - y - (byFirst ? cy : 0))
      const d = distance + (seat.blocked ? pitch * 0.22 : 0)
      if (d < score) {
        best = seat
        score = d
      }
    }
    return best
  }
  return { at, nearest, cx, cy, offsets: leads.map(([x, y]) => [x - cx, y - cy] as Offset) }
}

export function leadNames(kind: Part['kind']) {
  switch (kind) {
    case 'led':
    case 'diode':
      return ['A +', 'K −']
    case 'rgb':
      return ['R +', 'K −', 'G +', 'B +']
    case 'pot':
      return ['1', 'W', '3']
    case 'button':
      return ['A1', 'A2', 'B1', 'B2']
    default:
      return ['1', '2', '3', '4']
  }
}
