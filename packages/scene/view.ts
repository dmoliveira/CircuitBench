import * as T from 'three'
import { assembly, hardware, partMesh, type Point, type Pose } from './models'
import type { Circuit, Part } from '../topology'
import type { Frame } from '../runtime'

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

function dispose(root: T.Object3D) {
  root.removeFromParent()
  root.traverse((m) => {
    if (m instanceof T.InstancedMesh) m.dispose()
    if (m instanceof T.Mesh || m instanceof T.Sprite) {
      m.geometry.dispose()
      m.material.map?.dispose()
      m.material.dispose()
    }
  })
}
export class BenchRenderer {
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  world = new T.Group()
  fixed: ReturnType<typeof hardware>
  parts: ReturnType<typeof assembly>
  private ghost?: { part: Part; mesh: T.Group }
  private landing?: number
  board: Circuit['board']
  camera?: T.Camera
  private key = ''
  constructor(el: HTMLCanvasElement, c: Circuit) {
    const r = (this.renderer = new T.WebGLRenderer({
      canvas: el,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    }))
    r.setPixelRatio(Math.min(window.devicePixelRatio + 0.25, 2))
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFShadowMap
    this.world.scale.setScalar(0.001)
    this.scene.add(this.world)
    this.scene.add(new T.HemisphereLight(0xfdfdff, 0xb8d4e0, 1.58))
    const sun = new T.DirectionalLight(0xfff7e4, 2.06)
    sun.position.set(-0.088, 0.14, 0.25)
    sun.castShadow = true
    Object.assign(sun.shadow.camera, {
      left: -0.12,
      right: 0.12,
      top: 0.105,
      bottom: -0.105,
      near: 0.04,
      far: 0.54,
    })
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.00018
    sun.shadow.normalBias = 0.00009
    sun.shadow.radius = 3
    this.scene.add(sun)
    const rim = new T.DirectionalLight(0xc5dffe, 0.63)
    rim.position.set(0.15, -0.22, 0.11)
    this.scene.add(rim)
    const mat = new T.Mesh(
      new T.PlaneGeometry(500, 500),
      new T.ShadowMaterial({ opacity: 0.46, color: 0x040706 }),
    )
    mat.receiveShadow = true
    this.world.add(mat)
    this.board = c.board
    this.fixed = hardware(c.board)
    this.parts = assembly(c)
    this.world.add(this.fixed.group, this.parts.group)
  }
  replace(c: Circuit) {
    if (c.board !== this.board) {
      dispose(this.fixed.group)
      this.fixed = hardware(c.board)
      this.world.add(this.fixed.group)
      this.board = c.board
    }
    dispose(this.parts.group)
    this.parts = assembly(c)
    this.world.add(this.parts.group)
    this.key = ''
  }
  pose(pose: Pose, f: Frame) {
    if (this.landing !== undefined) cancelAnimationFrame(this.landing)
    for (const key of ['controller', 'breadboard'] as const) {
      const [x, y] = pose.layout?.[key] ?? [0, 0]
      this.fixed[key].position.set(x, -y, 0)
    }
    this.parts.pose(pose)
    const p = pose.pickup
    if (this.ghost && this.ghost.part !== p?.part) {
      const seated = this.parts.meshFor(this.ghost.part.id)
      if (!p && seated && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const from = this.ghost.mesh.position.clone()
        const to = seated.position.clone()
        // Ease only the last few millimetres into a socket. Dragging itself
        // has no animation backlog, and cancelled moves restore immediately.
        if (Math.hypot(from.x - to.x, from.y - to.y) < 3.1 && from.z < 5) {
          const start = performance.now()
          const land = (at: number) => {
            const t = Math.min(1, Math.max(0, (at - start) / 115))
            seated.position.lerpVectors(from, to, 1 - (1 - t) ** 2)
            this.render()
            this.landing = t < 1 ? requestAnimationFrame(land) : undefined
          }
          seated.position.copy(from)
          this.landing = requestAnimationFrame(land)
        }
      }
      dispose(this.ghost.mesh)
      this.ghost = undefined
    }
    if (p) {
      if (!this.ghost) {
        const updates: ((frame: Frame) => void)[] = []
        const mesh = partMesh(p.part, this.board, updates)
        for (const update of updates) update({ ...f, brightness: {} })
        this.world.add(mesh)
        this.ghost = { part: p.part, mesh }
      }
      this.ghost.mesh.position.set(p.x, -p.y, p.lift)
      this.ghost.mesh.rotation.z = (-p.turns * Math.PI) / 2
    }
    this.render()
  }
  resize(w: number, h: number, cam: T.Camera) {
    this.renderer.setSize(w, h, false)
    this.camera = cam
    this.render()
  }
  update(f: Frame) {
    const k = JSON.stringify([
      Boolean(f.cycle),
      f.inputs,
      f.reading.logic.D13,
      Object.values(f.brightness).map((x) => Math.round(x * 100)),
    ])
    if (this.key === k) return
    this.key = k
    this.parts.update(f)
    this.render()
  }
  render() {
    if (this.camera) this.renderer.render(this.scene, this.camera)
  }
  destroy() {
    if (this.landing !== undefined) cancelAnimationFrame(this.landing)
    dispose(this.scene)
    this.renderer.dispose()
  }
}
