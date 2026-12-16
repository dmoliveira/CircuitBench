// One set of routes, centres and control axes for the SVG and WebGL views.
import * as T from 'three'
import type { Layout, Part, Socket, Wire } from '../topology'

export type Point = [number, number, number]
export const position = (s: Socket): Point => [s.x, s.y, s.z]
export type Pickup = { part: Part; x: number; y: number; turns: number; lift: number }
export type Plug = { id: string; end: number; tip: Socket }
export type Pose = {
  layout?: Layout
  holes: Record<string, Socket>
  pickup?: Pickup
  plug?: Plug
  replug?: Map<string, string>
}
export function terminals(w: Wire, { holes, plug, replug }: Pose) {
  return w.pins.map((id, i) =>
    plug?.id === w.id && plug.end === i ? plug.tip : holes[replug?.get(id) ?? id],
  )
}
export function route(w: Wire, pose: Pose): Point[] {
  const [first, last] = terminals(w, pose)
  const rightHeader = pose.holes.IO4
  const reversed = rightHeader && !first.header && last.header && !w.bends?.length
  const [a, b] = reversed ? [last, first] : [first, last]
  const [tx, ty] = pose.layout?.controller ?? [0, 0]
  const [bx, by] = pose.layout?.breadboard ?? [0, 0]
  const x = a.x,
    y = a.y,
    end = b.x,
    z = b.y
  const lift = Math.min(20, Math.hypot(x - end, y - z) * 0.35 + 6)
  let path: Point[] = [
    [x, y, a.z + lift * 0.55],
    [(x + end) * 0.5, (y + z) * 0.5, lift + 5],
    [end, z, b.z + lift * 0.55],
  ]
  if (a.header && !b.header) {
    const top = (rightHeader ? z < by : y < ty) ? -1 : 1
    const outer = rightHeader ? a.strip === 'GND' : a.id === 'GND' || a.id === 'GND2'
    const edge = (top < 0 ? Math.min(ty, by) : Math.max(ty, by)) + top * (outer ? 40 : 33)
    if (end < x + 32)
      path = [
        [x, y, 16],
        [(x + end) * 0.5, edge, 20],
        [end, z, b.z + 7],
      ]
    else if (rightHeader) {
      // C3 headers run down the sides. Exit outwards, then approach the
      // destination half from its own edge. Keep crossing jumpers at
      // different heights instead of laying IO4 and IO5 on the same line.
      const side = x === rightHeader.x ? 1 : -1
      const height = top < 0 ? 16 : 22
      path = [
        [x + side * 3, y, height - 2],
        [x + side * 9, y + top * 5, height],
        [x + side * 13, edge - top * 4, height],
        [(x + end) / 2, edge + top, 20],
        [end - 9, edge, 19],
        [end, edge - top * 4, 15],
        [end, z, b.z + 6],
      ]
    } else if (y < ty && z > by)
      path = [
        [x + 2, y - 2, 17],
        [tx - 8, ty - 25, 20],
        [tx - 3, ty - 14, 21],
        [bx - 2, by + 21, 17],
        [bx + 7, by + 31, 15],
        [end - 10, by + 32, 17],
        [end, by + 27, 18],
        [end, z, b.z + 7],
      ]
    else
      path = [
        [x, y + top * 3, 17],
        [x + 6, edge, 20],
        [x + 17, edge + top * 2, 21],
        [end - 11, edge + top, 19],
        [end, edge - top * 4, 15],
        [end, z, b.z + 6],
      ]
  }
  if (w.bends?.length) path = w.bends.map((p) => [p[0], p[1], 18])
  const points: Point[] = [[x, y, a.z + 2], ...path, [end, z, b.z + 2]]
  return reversed ? points.reverse() : points
}
export function curve(points: Point[]) {
  return new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, -y, z)))
}
export function centre(p: Pick<Part, 'kind' | 'pins'>, holes: Record<string, Socket>): Point {
  const s = p.pins.map((k) => holes[k])
  const z = {
    led: 13,
    rgb: 13,
    resistor: 8,
    diode: 8,
    button: 11,
    pot: 12,
    encoder: 17,
    ldr: 8,
    ntc: 11,
    capacitor: 12,
    toggle: 10,
    dip: 10,
    cb8: 9,
    cbt: 9,
    digit: 12.4,
    digitCA: 12.4,
  }[p.kind]
  return [s.reduce((v, p) => v + p.x, 0) / s.length, s.reduce((v, p) => v + p.y, 0) / s.length, z]
}

// The mesh, projected hit targets and flick direction share the same local
// axes. The first contact stays above its own pins after a quarter turn.
export function switchDeck(p: Part, holes: Record<string, Socket>) {
  const [x, y] = centre(p, holes)
  const [a, b, c] = p.pins.map((id) => holes[id])
  const angle = Math.atan2(b.y - a.y, a.x - b.x)
  const co = Math.cos(angle),
    si = Math.sin(angle)
  const side = c && (c.x - a.x) * si + (c.y - a.y) * co < 0 ? -1 : 1
  const lanes = p.kind === 'dip' ? [-2.38 * side, 2.38 * side] : [0]
  const at = (along: number, across: number, z: number): Point => [
    x + along * co + across * si,
    y - along * si + across * co,
    z,
  ]
  return { angle, lanes, at }
}
