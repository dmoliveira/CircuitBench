import { pitch, type Offset, type Part, type Socket, type Topology, type Wire } from '.'
import { displayLegs } from './digit'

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
  return { at, nearest, cx, cy }
}

// Only plugs sharing the actual spring clips can follow a part. Traversing
// the full electrical net here would also move distant headers and returns.
export function followPlugs(t: Topology, wires: Wire[], part: Part, pins: string[]) {
  const next = new Map<string, string>()
  const old = part.pins.map((pin) => t.holes[pin])
  const destinations = pins.map((pin) => t.holes[pin])
  const changes = wires.flatMap((w) =>
    w.pins.flatMap((id) => {
      const end = t.holes[id],
        i = old.findIndex((s) => s.strip === end.strip)
      if (i < 0 || end.header || destinations[i].strip === end.strip) return []
      return [{ wire: w.id, end, from: old[i], to: destinations[i] }]
    }),
  )
  const affected = [...new Set(changes.map((c) => c.wire))]
  if (!changes.length) return { affected }
  const occupied = new Set(t.used.keys())
  part.pins.forEach((id) => occupied.delete(id))
  changes.forEach(({ end }) => occupied.delete(end.id))
  pins.forEach((id) => occupied.add(id))
  const sockets = Object.values(t.holes)
  for (const { end, from, to } of changes) {
    if (old.some((s, i) => s.strip === from.strip && destinations[i].strip !== to.strip))
      return { affected, error: 'A shared strip would split' }
    // Keep the same offset from the lead if possible, otherwise slide to
    // the nearest unused socket on the destination clip.
    const distance = (s: Socket) => Math.hypot(s.x - to.x + from.x - end.x, s.y - to.y + from.y - end.y)
    const free = sockets
      .filter((s) => s.strip === to.strip && !occupied.has(s.id))
      .sort((a, b) => distance(a) - distance(b))
    if (!free.length) return { affected, error: `No free socket beside ${to.id}` }
    occupied.add(free[0].id)
    next.set(end.id, free[0].id)
  }
  return { affected, next }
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
    case 'encoder':
      return ['A', 'COM', 'B']
    case 'button':
      return ['A1', 'A2', 'B1', 'B2']
    case 'dip':
      return ['1A', '1B', '2A', '2B']
    case 'cb8':
      return ['1 /PHA', '2 /POL', '3 VCC', '4 GND', '5 SCK', '6 MISO', '7 MOSI', '8 /CS']
    case 'cbt':
      return ['1 /ADD', '2 NC', '3 VCC', '4 GND', '5 SCL', '6 SDA', '7 NC', '8 NC']
    case 'digit':
    case 'digitCA':
      return displayLegs.map(
        (name, i) => `${i + 1} ${name}${name === 'COM' ? (kind === 'digitCA' ? ' +' : ' −') : ''}`,
      )
    default:
      return ['1', '2', '3', '4']
  }
}
