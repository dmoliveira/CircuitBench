import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  breadX,
  unoX,
  sockets,
  type Board,
  type Circuit,
  type Socket,
  type Wire,
  type Part,
  type Layout,
} from '../topology'
import { breadSkin, pcbSkin, label, glowTexture } from './textures'
import { inputSetting, type Frame } from '../runtime'
import { displayPaths, isDigit } from '../topology/digit'
import { positions } from '../topology/encoder'
import { lens as digitLens } from './digit'

const silver = '#b7c2c3',
  black = '#1b2024',
  gold = '#dba34f'
type Paint = string | T.Material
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
  const [a, b] = terminals(w, pose)
  const [tx, ty] = pose.layout?.controller ?? [0, 0]
  const [bx, by] = pose.layout?.breadboard ?? [0, 0]
  const x = a.x,
    y = a.y,
    end = b.x,
    z = b.y
  const top = y < ty ? -1 : 1,
    lift = Math.min(20, Math.hypot(x - end, y - z) * 0.35 + 6)
  let path: Point[] = [
    [x, y, a.z + lift * 0.55],
    [(x + end) * 0.5, (y + z) * 0.5, lift + 5],
    [end, z, b.z + lift * 0.55],
  ]
  if (a.header && !b.header) {
    const edge =
      (top < 0 ? Math.min(ty, by) : Math.max(ty, by)) +
      top * (a.id === 'GND' || a.id === 'GND2' ? 40 : 33)
    path = [
      [x, y + top * 3, 17],
      [x + 6, edge, 20],
      [x + 17, edge + top * 2, 21],
      [end - 11, edge + top, 19],
      [end, edge - top * 4, 15],
      [end, z, b.z + 6],
    ]
    if (y < ty && z > by)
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
    if (end < x + 32)
      path = [
        [x, y, 16],
        [(x + end) * 0.5, edge, 20],
        [end, z, b.z + 7],
      ]
  }
  if (w.bends?.length) path = w.bends.map((p) => [p[0], p[1], 18])
  return [[x, y, a.z + 2], ...path, [end, z, b.z + 2]]
}
export function curve(points: Point[]) {
  return new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, -y, z)))
}
export function centre(p: Part, holes: Record<string, Socket>): Point {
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

class Kit {
  group = new T.Group()
  pigments = new Map<string, T.MeshPhongMaterial>()
  paint(col: Paint) {
    if (typeof col !== 'string') return col
    if (!this.pigments.has(col))
      this.pigments.set(
        col,
        new T.MeshPhongMaterial({
          color: col,
          shininess: col === silver ? 75 : 30,
          specular: col === silver ? '#989898' : '#232326',
        }),
      )
    return this.pigments.get(col)!
  }
  mesh(geo: T.BufferGeometry, col: Paint, x: number, y: number, z: number) {
    const m = new T.Mesh(geo, this.paint(col))
    m.position.set(x, -y, z)
    m.castShadow = true
    m.receiveShadow = true
    this.group.add(m)
    return m
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: Paint, r = 0) {
    return this.mesh(
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      col,
      x,
      y,
      z,
    )
  }
  disk(x: number, y: number, z: number, r: number, d: number, col: Paint) {
    const m = this.mesh(new T.CylinderGeometry(r, r, d, 36), col, x, y, z)
    m.rotation.x = Math.PI / 2
    return m
  }
  decal(x: number, y: number, z: number, w: number, h: number, map: T.Texture) {
    const m = this.mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false }),
      x,
      y,
      z,
    )
    m.castShadow = false
    return m
  }
  tube(line: T.CatmullRomCurve3, r: number, col: Paint) {
    return this.mesh(new T.TubeGeometry(line, 72, r, 12, false), col, 0, 0, 0)
  }
  batch() {
    // Group repeated sockets, chip legs and solder pads by material and dimensions.
    const batches = new Map<string, T.Mesh[]>()
    for (const obj of this.group.children) {
      if (!(obj instanceof T.Mesh) || obj.geometry.type !== 'BoxGeometry' || obj.material.transparent)
        continue
      const key = obj.material.uuid + JSON.stringify(obj.geometry.parameters)
      if (!batches.has(key)) batches.set(key, [])
      batches.get(key)!.push(obj)
    }
    for (const ms of batches.values()) {
      if (ms.length < 3) continue
      const inst = new T.InstancedMesh(ms[0].geometry, ms[0].material, ms.length)
      ms.forEach((m, i) => {
        m.updateMatrix()
        inst.setMatrixAt(i, m.matrix)
        this.group.remove(m)
        if (i) m.geometry.dispose()
      })
      inst.castShadow = true
      inst.receiveShadow = true
      this.group.add(inst)
    }
  }
}

function uno(k: Kit) {
  const board = new T.Shape()
  ;[
    [0, 0],
    [64.516, 0],
    [66.04, 1.524],
    [66.04, 12.954],
    [68.58, 15.494],
    [68.58, 48.26],
    [66.04, 50.8],
    [66.04, 53.34],
    [0, 53.34],
  ].forEach(([x, y], i) => (i ? board.lineTo(x, -y) : board.moveTo(x, -y)))
  board.closePath()
  for (const [x, y] of [
    [66.04, 17.78],
    [66.04, 45.72],
    [15.24, 2.54],
    [13.97, 50.8],
  ]) {
    const hole = new T.Path()
    hole.absarc(x, -y, 1.6, 0, Math.PI * 2, false)
    board.holes.push(hole)
    k.mesh(new T.RingGeometry(1.61, 2.18, 36), silver, x, y, 2.13)
    k.disk(x, y, 0.05, 1.6, 0.1, '#101b1e')
  }
  k.mesh(
    new T.ExtrudeGeometry(board, {
      depth: 1.6,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.12,
      bevelThickness: 0.16,
    }),
    '#095264',
    0,
    0,
    0.3,
  )
  const top = new T.ShapeGeometry(board),
    pos = top.getAttribute('position')
  for (let i = 0; i < pos.count; i++)
    top.getAttribute('uv').setXY(i, pos.getX(i) / 68.58, 1 + pos.getY(i) / 53.34)
  k.mesh(top, new T.MeshLambertMaterial({ map: pcbSkin('uno') }), 0, 0, 2.08).castShadow = false
  // USB-B receptacle, shield seams and spring apertures.
  k.box(3.3, 15.24, 7.6, 16.5, 12, 10.9, silver, 0.58)
  k.box(-4.75, 15.24, 7.6, 1, 12.3, 11.2, '#dfe0d7', 0.22)
  k.box(-5.29, 15.24, 7.6, 0.13, 10.9, 9.8, '#28343b')
  k.box(-5.38, 15.24, 7.6, 0.15, 6, 5, '#e7dfc7')
  for (const s of [-1, 1]) {
    k.box(3.3, 15.24 + s * 5.68, 13.06, 14.9, 0.24, 0.11, '#e6ebeb')
    k.box(2, 15.24 + s * 3.5, 13.1, 4, 1.6, 0.12, '#737d81', 0.09)
    k.box(2.4, 15.24 + s * 3.5, 13.17, 3.4, 1.3, 0.12, '#c6cdd0')
    k.box(-1.3, 15.24 + s * 3.5, 13.1, 1, 0.8, 0.16, '#4a5154')
  }
  k.box(8.7, 15.24, 13.1, 0.35, 10, 0.09, '#909ba1')
  // Barrel socket and reset switch.
  k.box(5.4, 45, 7.2, 14.2, 9.5, 10.2, black, 0.5)
  k.box(-0.55, 45, 7.15, 3.5, 10, 10.6, '#191b20', 0.4)
  const jack = k.disk(-2.45, 45, 7.15, 3.88, 0.52, '#070c0d')
  jack.rotation.set(0, 0, Math.PI / 2)
  k.box(9.6, 45, 12.35, 1.7, 5.4, 0.1, '#55565b')
  k.box(4.1, 4.35, 3.55, 6.3, 6.3, 2.9, silver, 0.38)
  k.disk(4.1, 4.35, 5.6, 1.92, 2, '#cf2720')
  k.disk(4.1, 4.35, 6.65, 1.61, 0.15, '#ff4933')
  for (const x of [1.8, 6.4]) for (const y of [2, 6.6]) k.disk(x, y, 5.1, 0.37, 0.4, black)
  // DIP28 and machined socket.
  for (let i = 0; i < 14; i++)
    for (const s of [-1, 1]) {
      const x = 26.92 + 2.54 * i,
        y = 35.45 + s * 4.15
      k.box(x, y, 3.6, 1.6, 1.8, 2.9, silver)
      k.box(x, y, 6.5, 0.97, 1.38, 2.1, '#b1b3ad')
      k.box(x, y, 7.6, 0.95, 1, 0.12, '#f4eee0')
    }
  k.box(43.43, 35.45, 4.43, 36.1, 9.1, 4.5, '#101519', 0.4)
  k.box(43.43, 35.45, 7.55, 35.52, 7.35, 2.9, '#24272a', 0.55)
  k.disk(27.5, 36.9, 9.01, 0.65, 0.13, '#11191a')
  k.decal(43, 34.65, 9.05, 23, 2.25, label('ATMEGA328P-PU', 23, 2.25))
  k.decal(42.2, 37.1, 9.05, 16, 1.45, label('16 MHz    01 • AVR', 16, 1.45, '#939894'))
  for (let i = 0; i < 8; i++) {
    const p = (i - 3.5) * 0.87
    k.box(19.94 + p, 18.67, 2.86, 0.47, 9.6, 0.65, silver)
    k.box(19.94, 18.67 + p, 2.86, 9.6, 0.47, 0.65, silver)
  }
  k.box(19.94, 18.67, 3.75, 7.7, 7.7, 1.75, black, 0.3)
  k.disk(17.2, 21.2, 4.66, 0.45, 0.1, '#575655')
  k.decal(20, 18.7, 4.66, 6, 1.4, label('16U2', 6, 1.4))
  for (const x of [18.4, 25.6]) {
    k.box(x, 44.1, 3, 6.6, 6.6, 1.9, black, 0.5)
    k.disk(x, 44.1, 6, 3.12, 5.3, '#7b8991')
    k.disk(x, 44.1, 8.77, 3, 0.27, '#e2e3da')
    k.box(x - 2, 44.1, 8.94, 1.15, 3.6, 0.14, '#515963')
    k.decal(x + 0.6, 44.1, 9.03, 3.3, 1.5, label('47', 3.3, 1.5, '#526166'))
  }
  k.box(16.2, 26.1, 3.6, 9, 3.9, 3, silver, 1.4)
  k.box(16.2, 26.1, 5, 7.7, 3, 0.4, '#e1e2da', 0.2)
  k.box(7.4, 35, 2.75, 6.1, 8, 1.2, silver)
  k.box(7.4, 35, 4, 4.5, 6.9, 2.3, black, 0.2)
  for (const [x, y] of [
    [4, 25],
    [8, 25],
    [12, 5],
    [11, 30],
    [15, 31],
    [20, 31],
    [15, 36],
    [20, 36],
    [15, 39],
    [21, 39],
    [24, 28],
    [28, 28],
    [27.8, 20.8],
    [27.8, 24],
    [25, 6.2],
    [30.9, 11],
    [58.3, 19],
    [32, 29],
    [56, 29],
    [61, 30],
    [30.3, 25.8],
    [33.3, 7.5],
    [23, 11.6],
  ]) {
    k.box(x, y, 2.58, 3.4, 1.45, 0.89, silver)
    k.box(
      x,
      y,
      2.99,
      2,
      1.48,
      0.88,
      x === 27.8 || x === 58.3 || x === 30.9 ? '#e7daa0' : x % 2 ? '#c19c70' : black,
    )
  }
  for (const [x, y, n, m] of [
    [65, 25.2, 2, 3],
    [18.3, 7.1, 3, 2],
  ]) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = x + (i - (n - 1) / 2) * 2.54,
          b = y + (j - (m - 1) / 2) * 2.54
        k.box(a, b, 3.7, 2.51, 2.51, 3, black)
        k.box(a, b, 7, 0.74, 0.74, 5.5, gold)
      }
  }
  k.group.position.set(unoX, 26.67, 0)
}
function c3(k: Kit) {
  k.box(0, 0, 1.14, 28, 51, 2, '#22383d', 1)
  k.decal(0, 0, 2.16, 28, 51, pcbSkin('c3'))
  k.box(0, -16, 2.7, 15.8, 20, 1, '#122128')
  for (let i = 0; i < 9; i++) k.box(i * 1.5 - 6, -23, 3.34, 0.34, 3, 0.15, gold)
  k.box(0, -11.6, 4, 15.3, 15.5, 2.7, silver, 0.64)
  k.decal(0, -10, 5.39, 13, 2, label('ESP32-C3-MINI', 13, 2, '#344047'))
  k.box(0, 10, 3, 6, 6, 1.9, black, 0.2)
  k.box(0, 23, 4, 8, 7, 4, silver, 0.5)
  for (const x of [-7, 7]) {
    k.box(x, 18, 3, 5, 5, 2, silver, 0.3)
    k.disk(x, 18, 4.9, 1.7, 2, black)
  }
  k.group.position.x = -44.57
}
export function hardware(board: Board) {
  const k = new Kit(),
    pcb = new Kit()
  if (board === 'uno') uno(pcb)
  else c3(pcb)
  pcb.batch()
  k.group.add(pcb.group)
  for (const s of Object.values(sockets[board])) {
    if (!s.header) continue
    k.box(s.x, s.y, 6, 2.56, 2.56, 7.95, '#13191d')
    k.box(s.x, s.y, 10, 2.47, 2.46, 0.17, '#252a2c')
    k.box(s.x, s.y, 10.14, 1.51, 1.51, 0.15, '#b69c6c')
    k.box(s.x, s.y, 10.24, 1.23, 1.23, 0.15, '#070d0f')
  }
  k.batch()
  const bread = new Kit()
  bread.box(breadX, 0, 2.55, 83.5, 55.6, 4.9, '#e6e1d2', 0.58)
  bread.decal(breadX, 0, 5.03, 83, 55, breadSkin()).material.depthWrite = true
  for (const s of [-1, 1])
    for (const y of [-20, -10, 10, 20])
      bread.box(breadX + s * 41.9, y, 2.4, 1.4, 2.1, 4.4, '#dedbcc', 0.3)
  const group = new T.Group()
  group.add(k.group, bread.group)
  return { group, controller: k.group, breadboard: bread.group }
}

function device(k: Kit, p: Part, board: Board, update: ((f: Frame) => void)[]) {
  const holes = sockets[board],
    [x, y] = centre(p, holes)
  const [a, b] = p.pins.map((id) => holes[id])
  const angle = Math.atan2(a.y - b.y, b.x - a.x)
  const turn = (m: T.Mesh) => {
    m.rotation.z = angle
    return m
  }
  for (const pin of p.pins) {
    const h = holes[pin]
    k.disk(h.x, h.y, 6, 0.31, 2.2, silver)
    if (p.pins.length < 8 && !['button', 'dip', 'toggle'].includes(p.kind))
      k.tube(
        curve([
          [h.x, h.y, 5.3],
          [h.x, h.y, 7.2],
          [x, y, 8],
        ]),
        0.27,
        silver,
      )
  }
  if (p.kind === 'led' || p.kind === 'rgb') {
    const colour = p.colour ?? '#f12515'
    const lens = new T.MeshPhongMaterial({ color: colour, shininess: 80, specular: '#f6d4b4' })
    k.disk(x, y, 8.8, 3.18, 0.88, p.kind === 'rgb' ? '#abb4bd' : '#87170f')
    k.disk(x, y, 10.55, 2.85, 3.6, lens)
    k.mesh(new T.SphereGeometry(2.85, 40, 24), lens, x, y, 12.35)
    const cap = k.disk(x, y, 8.25, 3.3, 0.48, '#b7b0a0')
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: glowTexture(),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    halo.scale.setScalar(24)
    halo.material.opacity = 0
    halo.position.set(x, -y, 15.5)
    k.group.add(halo)
    update.push((f) => {
      const [r, g, b] = [p.id, p.id + 'G', p.id + 'B'].map((id) => f.brightness[id] ?? 0)
      const level = Math.max(r, g, b)
      if (p.kind === 'rgb') {
        const base = level ? 0.018 : 0.38
        lens.color.setRGB(base + 0.6 * r, base + 0.6 * g, base + 0.6 * b)
        lens.emissive.setRGB(r, g, b)
        halo.material.color.setRGB(r, g, b)
      } else {
        halo.material.color.copy(lens.color)
        lens.emissive.copy(lens.color).multiplyScalar(level * 2)
        lens.emissive.g += level * 0.15
      }
      halo.material.opacity = level
      cap.visible = true
    })
  } else if (isDigit(p.kind)) {
    turn(k.box(x, y, 9.05, 12.45, 15.8, 6.3, '#d6d3c9', 0.52))
    turn(k.box(x, y, 12.12, 12.13, 15.46, 0.54, '#1b1c21', 0.23))
    const paths = displayPaths(p)
    const lenses = digitLens.map((points) => {
      const material = new T.MeshPhongMaterial({ color: '#512627', shininess: 52 })
      const shape = new T.Shape(points.map(([u, v]) => new T.Vector2(u, -v)))
      turn(k.mesh(new T.ShapeGeometry(shape), material, x, y, 12.43)).castShadow = false
      return material
    })
    update.push((f) => {
      lenses.forEach((material, i) => {
        const light = f.brightness[paths[i].id] ?? 0
        material.emissive.setRGB(1.4 * light, 0.046 * light, 0.008 * light)
      })
    })
  } else if (p.pins.length === 8) {
    const sensor = p.kind === 'cbt'
    // The notch and pin-one dot follow the package, including a half-turn.
    for (const pin of p.pins) {
      const h = holes[pin]
      const dx = (x - h.x) * 0.14,
        dy = (y - h.y) * 0.14
      turn(k.box(h.x, h.y, 6.3, 0.86, 0.38, 2.25, silver, 0.08))
      turn(k.box(h.x + dx, h.y + dy, 7.32, 0.87, 1.45, 0.35, silver, 0.09))
    }
    turn(k.box(x, y, 7.45, 10.05, 6.4, 3.4, '#191d20', 0.4))
    turn(k.box(x, y, 9.14, 9.64, 5.96, 0.16, sensor ? '#17535f' : '#303438', 0.14))
    k.disk(x + (a.x - x) * 0.79, y + (a.y - y) * 0.55, 9.25, 0.42, 0.08, '#e1cd91')
    k.disk(x - 4.42 * Math.cos(angle), y + 4.42 * Math.sin(angle), 9.26, 0.72, 0.1, '#171b1e')
    for (const [s, offset, w, h] of [
      [sensor ? 'CB-T' : 'CB8', -0.65, 5.1, 2.45],
      [sensor ? 'I²C   •   °C' : 'SPI   •   01', 1.21, 5.4, 1.3],
    ] as const) {
      turn(
        k.decal(
          x + offset * Math.sin(angle),
          y + offset * Math.cos(angle),
          9.32,
          w,
          h,
          label(s, w, h, '#e2e0cf'),
        ),
      )
    }
  } else if (p.kind === 'resistor' || p.kind === 'diode') {
    const band = (off: number, r: number, w: number, col: string) => {
      const m = k.disk(x + off * Math.cos(angle), y - off * Math.sin(angle), 8, r, w, col)
      m.rotation.set(0, 0, angle - Math.PI / 2)
    }
    const body = p.kind === 'diode' ? '#22242a' : '#e6be87'
    band(0, 1.17, 7, body)
    for (const side of [-1, 1]) band(side * 2.96, 1.4, 1.45, body)
    const hues = [
      '#191b1a',
      '#80401b',
      '#cf271a',
      '#fb8429',
      '#f5da29',
      '#20884c',
      '#2770ad',
      '#8b559d',
      '#81878a',
      '#fafafa',
    ]
    const n = p.value.toExponential(1),
      power = Number(n.split('e')[1]) - 1
    if (p.kind === 'resistor')
      [hues[+n[0]], hues[+n[2]], hues[power] ?? gold, gold].forEach((col, i) =>
        band([-2.59, -1.24, 0.14, 2.5][i], i === 0 || i === 3 ? 1.43 : 1.21, 0.69, col),
      )
    else band(2, 1.2, 0.78, silver)
  } else if (p.kind === 'button') {
    k.box(x, y, 7.25, 8.7, 8.7, 3.8, '#12191c', 0.6)
    k.box(x, y, 9.25, 8.42, 8.42, 0.65, silver, 0.35)
    for (const u of [-3.1, 3.1])
      for (const v of [-3.1, 3.1]) k.disk(x + u, y + v, 9.7, 0.62, 0.38, black)
    k.disk(x, y, 9.69, 3.15, 0.64, '#141517')
    const plunger = k.disk(x, y, 11, 2.75, 3.1, '#292c2d')
    const cap = k.disk(x, y, 12.55, 2.42, 0.15, '#343839')
    update.push((f) => {
      plunger.position.z = f.inputs[p.id] ? 9.5 : 11
      cap.position.z = plunger.position.z + 1.55
    })
  } else if (p.kind === 'encoder') {
    // CB-Q24. The stamped can and index marks stay with the three pins;
    // the knurled cap and its pointer turn about the central spindle.
    turn(k.box(x, y, 7.9, 13.2, 12.6, 3.6, '#293237', 0.8))
    turn(k.box(x, y, 9.7, 13, 12.4, 1.1, silver, 0.65))
    for (const dx of [-5.56, 5.56])
      for (const dy of [-5.25, 5.25]) {
        const hx = x + dx * Math.cos(angle) + dy * Math.sin(angle)
        const hy = y - dx * Math.sin(angle) + dy * Math.cos(angle)
        k.disk(hx, hy, 10.28, 0.57, 0.24, dx < 0 && dy > 0 ? gold : '#59646b')
      }
    k.disk(x, y, 10.56, 5.95, 0.8, '#313b40')
    for (let i = 0; i < 24; i++) {
      const a = angle + (i * Math.PI) / 12
      const tick = k.box(
        x + 5.48 * Math.cos(a),
        y - 5.48 * Math.sin(a),
        11,
        i % 6 ? 0.47 : 0.85,
        0.21,
        0.11,
        i % 6 ? '#dfe0db' : gold,
      )
      tick.rotation.z = a
    }
    k.disk(x, y, 11.5, 3.55, 1.3, silver)
    k.disk(x, y, 12.23, 4.54, 0.68, '#11191d')
    k.disk(x, y, 14.56, 4.27, 4.2, '#344249')
    k.disk(x, y, 16.67, 4.14, 0.43, '#7e8b8e')
    k.disk(x, y, 16.94, 3.86, 0.23, '#253139')
    const rim = new T.Group()
    k.group.add(rim)
    rim.position.set(x, -y, 0)
    for (let i = 0; i < 30; i++) {
      const a = (i * Math.PI) / 15
      const groove = k.box(4.26 * Math.cos(a), -4.26 * Math.sin(a), 14.63, 0.38, 0.43, 4.12, black, 0.1)
      groove.rotation.z = a
      rim.add(groove)
    }
    rim.add(k.box(0, -2.48, 17.09, 0.86, 3.12, 0.16, '#ffb330', 0.08))
    update.push((f) => {
      rim.rotation.z = angle - (2 * Math.PI * (inputSetting(p, f) ?? 0)) / positions
    })
  } else if (p.kind === 'pot') {
    turn(k.box(x, y, 7, 11, 10, 4, '#236dd5', 0.7))
    k.disk(x, y, 10, 4.75, 3, '#1b232c')
    const bearing = (value: number) => angle + Math.PI / 2 + ((50 - value) * Math.PI * 1.5) / 100
    for (let i = 0; i <= 10; i++) {
      const a = bearing(10 * i)
      const major = i % 5 === 0
      const tick = k.box(
        x + 4.18 * Math.cos(a),
        y - 4.18 * Math.sin(a),
        11.53,
        major ? 0.86 : 0.48,
        major ? 0.31 : 0.18,
        0.07,
        major ? gold : '#dce2dd',
      )
      tick.rotation.z = a
    }
    k.disk(x, y, 11.96, 3.48, 1.22, silver)
    k.disk(x, y, 12.7, 3.25, 0.64, '#eee9da')
    const slot = k.box(x, y, 13.04, 4.2, 0.62, 0.12, black)
    const dot = k.disk(x, y, 13.06, 0.43, 0.12, '#b32e13')
    update.push((f) => {
      const a = bearing(inputSetting(p, f) ?? 50)
      slot.rotation.z = a
      dot.position.set(x + 2.67 * Math.cos(a), -y + 2.67 * Math.sin(a), 13.06)
    })
  } else if (p.kind === 'toggle' || p.kind === 'dip') {
    const deck = switchDeck(p, holes)
    const print = (s: string, u: number, v: number, z: number, w: number) => {
      const mark = k.decal(...deck.at(u, v, z), w, 1.86, label(s, w, 1.86, '#fff9e9'))
      mark.rotation.z = deck.angle - Math.PI / 2
    }
    if (p.kind === 'dip') {
      turn(k.box(x, y, 7.45, 10.2, 10.1, 4.1, '#bd2e21', 0.48))
      turn(k.box(x, y, 9.43, 9.83, 9.85, 0.34, '#ec4128', 0.18))
      print('ON', 4, 0, 9.63, 4.5)
      for (const [i, lane] of deck.lanes.entries()) {
        print(String(i + 1), -4, lane, 9.63, 2.25)
        turn(k.box(...deck.at(0, lane, 9.62), 6.05, 3.15, 0.19, '#711e1c', 0.17))
        turn(k.box(...deck.at(0, lane, 9.72), 5.59, 2.68, 0.15, black, 0.12))
        const slider = turn(k.box(0, 0, 10.31, 2.74, 2.52, 1.16, '#fff6df', 0.24))
        for (const dx of [-0.59, 0, 0.59]) {
          const grip = k.box(0, 0, 0, 0.22, 2.03, 0.18, '#deceb2', 0.08)
          grip.position.set(dx, 0, 0.58)
          slider.add(grip)
        }
        update.push((f) => {
          const closed = (inputSetting(p, f) ?? 0) & (1 << i)
          const [sx, sy] = deck.at(closed ? 1.39 : -1.39, lane, 0)
          slider.position.set(sx, -sy, 10.31)
        })
      }
    } else {
      turn(k.box(x, y, 7.15, 9.4, 6.1, 3.9, '#19252c', 0.48))
      turn(k.box(x, y, 9.16, 9.45, 6.18, 0.52, '#454e56', 0.24))
      for (const end of [-1, 1]) print(end > 0 ? 'I' : 'O', end * 3.59, 0, 9.46, 1.85)
      k.disk(x, y, 9.69, 2.43, 0.55, silver)
      k.disk(x, y, 10.16, 1.89, 0.61, '#526372')
      k.disk(x, y, 10.57, 1.32, 0.42, black)
      const lever = k.disk(x, y, 12.1, 0.79, 4.65, silver)
      const cap = k.mesh(new T.SphereGeometry(1.42, 24, 16), '#dde5eb', x, y, 14.15)
      update.push((f) => {
        const dx = inputSetting(p, f) ? 2.55 : -2.55
        const [sx, sy] = deck.at(dx, 0, 0)
        cap.position.set(sx, -sy, 14.15)
        lever.position.set((x + sx) / 2, -(y + sy) / 2, 12.22)
        lever.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          new T.Vector3(sx - x, y - sy, 3.86).normalize(),
        )
      })
    }
  } else {
    const ldr = p.kind === 'ldr'
    k.disk(
      x,
      y,
      ldr ? 8 : 10,
      3.1,
      ldr ? 1.6 : 6,
      ldr ? '#f5cea1' : p.kind === 'ntc' ? '#1753a6' : '#164e69',
    )
    if (ldr) {
      k.disk(x, y, 8.78, 3.13, 0.1, '#9c5431')
      k.disk(x, y, 8.86, 2.78, 0.1, '#ffcc93')
      for (let i = -2; i <= 2; i++) {
        const a = Math.cos(angle),
          b = Math.sin(angle)
        turn(k.box(x + i * a, y - i * b, 8.95, 0.39, 3.24, 0.12, '#a84120'))
        if (i < 2) {
          const end = i % 2 ? -1.43 : 1.43
          turn(
            k.box(
              x + (i + 0.5) * a - end * b,
              y - (i + 0.5) * b - end * a,
              8.95,
              1.06,
              0.39,
              0.12,
              '#a84120',
            ),
          )
        }
      }
    }
    if (p.kind === 'ntc') turn(k.decal(x, y, 13.05, 4.6, 1.65, label('NTC', 4.6, 1.65, '#eff6fd')))
    if (p.kind === 'capacitor') {
      k.disk(x, y, 13.1, 2.6, 0.3, silver)
      k.box(x, y, 13.28, 4, 0.22, 0.03, black)
      k.box(x, y, 13.29, 0.22, 4, 0.03, black)
    }
  }
}
export function partMesh(p: Part, board: Board, updates: ((f: Frame) => void)[] = []) {
  const kit = new Kit(),
    pivot = new T.Group()
  device(kit, p, board, updates)
  const [x, y] = centre(p, sockets[board])
  kit.group.position.set(-x, y, 0)
  pivot.position.set(x, -y, 0)
  pivot.add(kit.group)
  return pivot
}

function cable(k: Kit, w: Wire) {
  const material = new T.MeshPhongMaterial({ color: w.colour, shininess: 36, specular: '#767879' })
  const ends = w.pins.map(() => [
    k.disk(0, 0, 0, 1.14, 1.4, '#232529'),
    k.disk(0, 0, 0, 0.99, 1.78, material),
  ])
  let tube: T.Mesh | undefined
  let previous = ''
  return (pose: Pose) => {
    const points = route(w, pose)
    const key = points.join(':')
    if (previous === key) return
    previous = key
    const line = curve(points)
    if (tube) {
      tube.geometry.dispose()
      tube.geometry = new T.TubeGeometry(line, 72, 0.83, 12, false)
    } else tube = k.tube(line, 0.83, material)
    terminals(w, pose).forEach(({ x, y, z }, i) => {
      ends[i][0].position.set(x, -y, z + 0.71)
      ends[i][1].position.set(x, -y, z + 1.67)
    })
  }
}

export function assembly(c: Circuit) {
  const k = new Kit(),
    updates: ((f: Frame) => void)[] = []
  const lights = new Kit()
  k.group.add(lights.group)
  const parts = c.parts.map((p) => {
    const mesh = partMesh(p, c.board, updates)
    k.group.add(mesh)
    return { p, mesh }
  })
  const cables = c.wires.map((w) => cable(k, w))
  const on = lights.disk(
    c.board === 'uno' ? unoX + 58.3 : -51,
    c.board === 'uno' ? 19 - 26.67 : 9,
    3.62,
    0.77,
    0.28,
    '#5d7149',
  )
  const indicator = lights.disk(unoX + 30.9, 11 - 26.67, 3.54, 0.76, 0.22, '#957841')
  indicator.visible = c.board === 'uno'
  return {
    group: k.group,
    meshFor(id: string) {
      return parts.find((item) => item.p.id === id)?.mesh
    },
    pose(pose: Pose) {
      const [tx, ty] = pose.layout?.controller ?? [0, 0]
      lights.group.position.set(tx, -ty, 0)
      for (const { p, mesh } of parts) {
        const [x, y] = centre(p, pose.holes)
        mesh.visible = p.id !== pose.pickup?.part.id
        mesh.position.set(x, -y, 0)
      }
      for (const stretch of cables) stretch(pose)
    },
    update(f: Frame) {
      for (const u of updates) u(f)
      ;(on.material as T.MeshPhongMaterial).emissive.set(f.cycle ? '#46ff4f' : '#000000')
      ;(indicator.material as T.MeshPhongMaterial).emissive.set(
        f.reading.logic.D13 === 1 ? '#ffbc25' : '#000000',
      )
    },
  }
}
