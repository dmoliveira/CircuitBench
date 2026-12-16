import * as T from 'three'
import type { Point } from './geometry'

export const home = { zoom: 1, dx: 0, dy: 0, tilt: 9, turn: 0 }
export type Camera = typeof home
export function project(w: number, h: number, view: Camera) {
  const angle = (view.tilt * Math.PI) / 180,
    orbit = (view.turn * Math.PI) / 180
  const span = Math.max(196, (104 * w) / h) / view.zoom
  const scale = w / span
  const cam =
    view.tilt <= 10
      ? new T.OrthographicCamera(
          -span / 2000,
          span / 2000,
          (span * h) / w / 2000,
          (-span * h) / w / 2000,
          0.001,
          4,
        )
      : new T.PerspectiveCamera(26, w / h, 0.001, 4)
  const distance =
    cam instanceof T.OrthographicCamera ? 0.5 : (span * h) / w / 2000 / Math.tan((13 * Math.PI) / 180)
  cam.position.set(
    distance * Math.sin(angle) * Math.sin(orbit),
    -distance * Math.sin(angle) * Math.cos(orbit),
    distance * Math.cos(angle),
  )
  cam.up.set(Math.cos(angle) * -Math.sin(orbit), Math.cos(angle) * Math.cos(orbit), Math.sin(angle))
  cam.lookAt(0, 0, 0)
  cam.setViewOffset(w, h, -view.dx, -view.dy, w, h)
  cam.updateMatrixWorld()
  function xy([x, y, z]: Point) {
    const v = new T.Vector3(x * 0.001, -y * 0.001, z * 0.001).project(cam)
    return { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2 }
  }
  function ground(x: number, y: number, z = 18) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((2 * x) / w - 1, 1 - (2 * y) / h), cam)
    const p = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -z / 1000), new T.Vector3())
    return p ? [p.x * 1000, -p.y * 1000] : null
  }
  return { cam, scale, xy, ground }
}
export type Projection = ReturnType<typeof project>

// Project local millimetres onto the interactive SVG. Short details (legends,
// knobs, devices) use a tangent plane; the boards use their projected corners.
export function face({ xy }: Projection, [x, y, z]: Point, angle = 0) {
  const o = xy([x, y, z])
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const u = xy([x + c, y + s, z])
  const v = xy([x - s, y + c, z])
  return `matrix(${u.x - o.x} ${u.y - o.y} ${v.x - o.x} ${v.y - o.y} ${o.x} ${o.y})`
}
