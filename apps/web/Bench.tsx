import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
  type PointerEvent,
} from 'react'
import { home, project, type Camera, type Projection } from '../../packages/scene/view'
import { useRenderer } from './useRenderer'
import { carriedView, FlatBoards, FlatLights, FlatPart } from './FlatBench'
import {
  centre,
  curve,
  position,
  route,
  terminals,
  type Point,
  type Pose,
} from '../../packages/scene/geometry'
import {
  component,
  type Circuit,
  type Topology,
  type Kind,
  type Part,
  type Layout,
} from '../../packages/topology'
import type { Frame } from '../../packages/runtime'
import { potential } from '../../packages/electrical'
import { displayPaths, isDigit } from '../../packages/topology/digit'
import { lens as digitLens } from '../../packages/scene/digit'
import { lift, preview, type Action, type Preview, type Point2 } from './manipulation'
import PlacementLens from './PlacementLens'
import { ControlFace, ControlReadout, ranges, setting, tune } from './LiveControl'
import { contactName, flick, latched, SwitchPad, SwitchTargets, type Contact } from './Switches'
import { Clicks, Rotor, spin, type Turn } from './Encoder'

export type Tool = 'select' | 'pan' | 'wire' | 'probe' | 'orbit'
export type BenchHandle = {
  take: (kind: Kind, id: number, x: number, y: number, touch: boolean) => void
}
type Props = {
  ref: Ref<BenchHandle>
  c: Circuit
  t: Topology
  frame: Frame
  running: boolean
  flat: boolean
  camera: Camera
  move: (v: Camera) => void
  tool: Tool
  select: (s: string) => void
  press: (id: string, on: boolean) => void
  contact: Contact
  turn: Turn
  quickTurn: boolean
  set: (id: string, value: number) => void
  socket: (s: string) => void
  edit: (c: Circuit) => boolean
  seat: (p: Part, pins: string[], replug?: Map<string, string>) => void
  follow: boolean
  mark: (id: string) => void
  moving: string
  selected: string
  probes?: string[]
  goals?: string[]
  stripFor?: string
  pending: string
  kind?: Kind
  angle: number
  bends: number[][]
  bend: (p: number[]) => void
  colour: string
  showNets: boolean
  setHover: (s: string) => void
}
type Gesture = {
  id: number
  start: Point2
  last: Point2
  active: boolean
  action?: Action
  cam?: Camera
  orbit?: boolean
  target?: string
  socket?: string
  held?: string
  tuning?: ReturnType<typeof tune>
  contact?: ReturnType<typeof flick>
  spin?: ReturnType<typeof spin>
  touch?: boolean
  shift?: boolean
}
type Pinch = { fingers: Map<number, Point2>; anchor: number[]; distance: number; cam: Camera }
const middle = (a: Point2, b: Point2) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: Point2, b: Point2) => Math.hypot(a.x - b.x, a.y - b.y)

function partView(p: Part, holes: Pose['holes'], view: Projection) {
  const ends = p.pins.map((id) => view.xy(position(holes[id])))
  return { p, view, ...view.xy(centre(p, holes)), ends }
}

// Point at the same projected holes in either renderer. If the view is too
// tight for every label, leave the markers and the names in the instruction.
function BuildTargets({
  pins,
  t,
  projection,
  w,
  h,
  camera,
}: {
  pins: string[]
  t: Topology
  projection: Projection
  w: number
  h: number
  camera: Camera
}) {
  const r = Math.max(3, projection.scale)
  const points = pins.map((id, i) => {
    const { x, y } = projection.xy(position(t.holes[id]))
    const above = id !== 'GND2' && !/^[f-j]/.test(id)
    const dx = i < pins.length / 2 ? -23 : 23
    const dy = (above ? -1 : 1) * Math.max(34, 11 * projection.scale)
    return { id, x, y, labelX: x + dx, labelY: y + dy }
  })
  const labels =
    camera.turn === 0 &&
    camera.tilt <= 10 &&
    points.every(
      ({ x, y, labelX, labelY }, i) =>
        x > r &&
        x < w - r &&
        y > r &&
        y < h - r &&
        labelX >= 25 &&
        labelX <= w - 25 &&
        labelY > 73 &&
        labelY < h - (w <= 560 ? 117 : 80) &&
        !points
          .slice(0, i)
          .some((p) => Math.abs(p.labelX - labelX) < 46 && Math.abs(p.labelY - labelY) < 24),
    )
  return (
    <g pointerEvents="none" aria-hidden="true">
      {points.map(({ id, x, y, labelX, labelY }) => (
        <g key={id} data-target-pin={id}>
          {labels && (
            <>
              <path d={`M${x} ${y} L${labelX} ${labelY}`} stroke="#503610" strokeWidth="3" />
              <path d={`M${x} ${y} L${labelX} ${labelY}`} stroke="#ffbf51" strokeWidth="1.5" />
              <rect
                x={labelX - 21}
                y={labelY - 10}
                width="42"
                height="20"
                rx="5"
                fill="#332712"
                stroke="#ffbf51"
              />
              <text
                x={labelX}
                y={labelY + 4}
                fill="#ffda91"
                fontFamily="var(--mono)"
                fontSize="12"
                textAnchor="middle"
              >
                {id}
              </text>
            </>
          )}
          <circle cx={x} cy={y} r={r + 1} fill="#ffbd41" stroke="#573309" strokeWidth="1.5" />
          <circle cx={x} cy={y} r={r * 0.58} fill="#352913" />
        </g>
      ))}
    </g>
  )
}

export default function Bench(props: Props) {
  const {
    c,
    t,
    frame,
    camera,
    move,
    tool,
    select,
    press,
    socket,
    pending,
    selected,
    kind,
    angle,
    colour,
    bends,
  } = props
  const surface = useRef<SVGSVGElement>(null)
  useEffect(() => {
    // Pointer-up already handles taps here. A compatibility click can land
    // on a newly opened inspector button at the same screen coordinates.
    const target = surface.current!
    const finishTap = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    target.addEventListener('touchend', finishTap, { passive: false })
    return () => target.removeEventListener('touchend', finishTap)
  }, [])
  const [[w, h], setSize] = useState([860, 540])
  const [hover, H] = useState(''),
    [mouse, M] = useState<Point2>(),
    [hint, Hint] = useState('')
  const gesture = useRef<Gesture | undefined>(undefined),
    [motion, Motion] = useState<Preview>()
  const pinch = useRef<Pinch | undefined>(undefined)
  const [touch, Touch] = useState(false)
  const [adjusting, Adjusting] = useState<Part>()
  const projection = useMemo(() => project(w, h, camera), [w, h, camera])
  const { xy, scale } = projection
  const candidate = useMemo(
    () =>
      kind
        ? lift(t, c.parts.find((p) => p.id === props.moving) ?? component(c, kind), angle, true)
        : undefined,
    [kind, t, c, props.moving, angle],
  )
  const hoverPreview = useMemo(
    () => (candidate && mouse ? preview(candidate, mouse, c, t, projection, props.follow) : undefined),
    [candidate, mouse, c, t, projection, props.follow],
  )
  const drag = motion ?? hoverPreview
  const selectMode = tool === 'select' && !kind
  const encoder = c.parts.find((p) => p.kind === 'encoder')
  const rest = useMemo<Pose>(() => ({ holes: t.holes, layout: c.layout }), [t, c])
  const pose = drag?.pose ?? rest
  const { canvas, graphics } = useRenderer(props.flat, { c, pose, frame, projection, w, h })
  const fallback = graphics !== '3d'
  const { pickup, plug } = pose
  const holes = useMemo(
    () => Object.values(pose.holes).map((s) => ({ ...xy(position(s)), s })),
    [pose.holes, projection],
  )
  const tracks = useMemo(
    () =>
      c.wires.map((wire) => {
        const points = curve(route(wire, pose))
          .getPoints(80)
          .map((v) => {
            const p = xy([v.x, -v.y, v.z])
            return `${p.x},${p.y}`
          })
          .join(' ')
        const ends = terminals(wire, pose).map((s) => xy([s.x, s.y, s.z + 1.4]))
        return { wire, points, ends }
      }),
    [c, projection, pose.holes, plug, pose.replug],
  )
  const parts = useMemo(
    () => c.parts.map((p) => partView(p, pose.holes, projection)),
    [c, pose.holes, projection],
  )
  const visible = pickup ? parts.filter(({ p }) => p.id !== pickup.part.id) : parts
  if (pickup && fallback)
    visible.push(partView(pickup.part, pose.holes, carriedView(projection, pickup, pose.holes)))
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize([width, height])
    })
    ro.observe(surface.current!.parentElement!)
    return () => ro.disconnect()
  }, [])

  function local(clientX: number, clientY: number) {
    const r = surface.current!.getBoundingClientRect()
    return { x: clientX - r.left, y: clientY - r.top }
  }
  const point = (e: PointerEvent) => local(e.clientX, e.clientY)
  function zoom(cam: Camera, amount: number, p: Point2, anchor: number[]) {
    const next = { ...cam, zoom: Math.min(5, Math.max(0.48, amount)) }
    const q = project(w, h, next).xy([anchor[0], anchor[1], 5])
    next.dx += p.x - q.x
    next.dy += p.y - q.y
    move(next)
  }
  function nearest({ x, y }: Point2) {
    let closest = '',
      dist = Math.max(6, scale * 1.29)
    for (const p of holes) {
      const d = Math.hypot(x - p.x, y - p.y)
      if (d < dist) {
        closest = p.s.id
        dist = d
      }
    }
    return closest
  }
  function clear() {
    H('')
    M(undefined)
    Hint('')
    props.setHover('')
  }
  function releaseInput(d: Gesture, restore: boolean) {
    if (d.held) press(d.held, false)
    if (d.tuning) {
      const { part, value, initial } = d.tuning
      if (restore && value !== initial) props.set(part.id, initial)
      Adjusting(undefined)
    }
  }
  function cancel() {
    finish(true)
  }
  function finish(restore: boolean) {
    const d = gesture.current
    gesture.current = undefined
    const fingers = pinch.current?.fingers
    pinch.current = undefined
    fingers?.forEach((_, id) => {
      if (surface.current?.hasPointerCapture(id)) surface.current.releasePointerCapture(id)
    })
    if (d) releaseInput(d, restore)
    if (d && surface.current?.hasPointerCapture(d.id)) surface.current.releasePointerCapture(d.id)
    Motion(undefined)
    clear()
  }
  function show(d: Gesture) {
    if (!d.action) return
    if (d.held) {
      press(d.held, false)
      d.held = undefined
    }
    const next = preview(d.action, d.last, c, t, projection, props.follow || d.shift, d.touch)
    Motion(next)
    M(d.last)
    Hint('')
    H('')
    props.setHover(next.pins.join(' → '))
  }
  useImperativeHandle(props.ref, () => ({
    take(kind, id, x, y, touch) {
      if (gesture.current || pinch.current) return
      const start = local(x, y)
      Touch(touch)
      surface.current!.setPointerCapture(id)
      const d = { id, start, last: start, active: true, action: lift(t, component(c, kind)), touch }
      gesture.current = d
      show(d)
    },
  }))
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const d = gesture.current
      if (!d) return
      if (e.key === 'Shift') {
        d.shift = e.shiftKey
        if (d.active && d.action?.type === 'lift') show(d)
        return
      }
      if (e.type === 'keyup') return
      if (e.key === 'Escape') {
        cancel()
      } else if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey && d.action?.type === 'lift') {
        const a = d.action
        d.action = lift(t, a.part, (a.turns + 1) % 4, a.first, a.from)
        d.active = true
        show(d)
      } else if (
        ![
          'Home',
          'Delete',
          'Backspace',
          'KeyW',
          'KeyZ',
          'KeyY',
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
        ].includes(e.code)
      )
        return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', key, true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', key, true)
      window.removeEventListener('blur', cancel)
    }
  })
  useEffect(
    () => () => {
      if (gesture.current?.held) press(gesture.current.held, false)
    },
    [],
  )

  function down(e: PointerEvent<SVGSVGElement>) {
    if (pinch.current) return
    const start = point(e)
    const first = gesture.current
    if (first?.touch && e.pointerType === 'touch' && first.id !== e.pointerId) {
      const mid = middle(first.last, start)
      const anchor = projection.ground(mid.x, mid.y, 5)
      if (!anchor) return
      releaseInput(first, true)
      gesture.current = undefined
      Motion(undefined)
      clear()
      e.currentTarget.setPointerCapture(e.pointerId)
      pinch.current = {
        fingers: new Map([
          [first.id, first.last],
          [e.pointerId, start],
        ]),
        distance: Math.max(1, distance(first.last, start)),
        anchor,
        cam: camera,
      }
      return
    }
    if (first || !e.isPrimary) return
    const { id: target, end, board, adjust, contact, spin: dial } = (e.target as SVGElement).dataset
    const d: Gesture = {
      id: e.pointerId,
      start,
      last: start,
      active: false,
      touch: e.pointerType === 'touch',
      shift: e.shiftKey,
    }
    Touch(!!d.touch)
    gesture.current = d
    e.currentTarget.setPointerCapture(e.pointerId)
    if (tool === 'pan' || tool === 'orbit' || e.button === 1 || e.button === 2) {
      d.cam = camera
      d.orbit = tool === 'orbit' || e.button === 2
    } else if (candidate) {
      d.action = candidate
      d.active = true
      show(d)
    } else if (selectMode && target) {
      d.target = target
      const part = c.parts.find((p) => p.id === target),
        wire = c.wires.find((w) => w.id === target)
      if (part) {
        if (dial !== undefined && !e.shiftKey) {
          clear()
          d.spin = spin(part, t, projection, start)
          return
        }
        if (contact !== undefined && !e.shiftKey) {
          clear()
          d.contact = flick(part, +contact, t, projection)
          return
        }
        if (adjust !== undefined && !e.shiftKey) {
          clear()
          d.tuning = tune(part, frame)
          Adjusting(part)
          return
        }
        d.action = lift(t, part, 0, false, start)
        if (part.kind === 'button' && props.running) {
          const top = xy(centre(part, t.holes))
          if (Math.hypot(top.x - start.x, top.y - start.y) <= Math.max(6, scale * 3.1)) {
            press(part.id, true)
            d.held = part.id
          }
        }
      } else if (wire && end !== undefined) d.action = { type: 'plug', wire, end: +end, from: start }
    } else {
      d.socket = nearest(start)
      if (selectMode && board) d.action = { type: 'board', board: board as keyof Layout, from: start }
      else if (!d.socket && !pending) d.cam = camera
    }
  }
  function pointerMove(e: PointerEvent<SVGSVGElement>) {
    const d = gesture.current
    const p = point(e)
    const multi = pinch.current
    if (multi) {
      if (!multi.fingers.has(e.pointerId)) return
      multi.fingers.set(e.pointerId, p)
      const [a, b] = multi.fingers.values()
      zoom(multi.cam, (multi.cam.zoom * distance(a, b)) / multi.distance, middle(a, b), multi.anchor)
      return
    }
    if (!d) {
      if (e.pointerType === 'touch') return
      Touch(false)
      const { id: target, end, board, adjust, contact, spin: dial } = (e.target as SVGElement).dataset
      const pin = nearest(p)
      M(p)
      H(pin)
      props.setHover(pin)
      const part = c.parts.find((part) => part.id === target)
      if (selectMode && dial !== undefined && !e.shiftKey) {
        Hint(`${target} · Drag to turn · Tap to inspect`)
        return
      }
      if (selectMode && contact !== undefined && part && !e.shiftKey) {
        const closed = setting(part, frame) & (1 << +contact)
        Hint(`${contactName(part, +contact)} · ${closed ? 'Closed' : 'Open'} · Tap or slide`)
        return
      }
      const text = target
        ? end !== undefined
          ? `${target} · Drag plug to reconnect`
          : adjust !== undefined && part && !e.shiftKey
            ? `${ranges[part.kind]!.name} · Drag up or right`
            : part?.kind === 'button' && props.running
              ? 'Hold to press · Drag rim to move'
              : c.wires.some((w) => w.id === target)
                ? `${target} · Drag either end`
                : `${target} · Drag to move`
        : board && !pin
          ? `Drag ${board === 'breadboard' ? 'breadboard' : 'board'}`
          : ''
      Hint(selectMode ? text : '')
      return
    }
    if (d.id !== e.pointerId) return
    const x = p.x - d.start.x,
      y = p.y - d.start.y
    if (!d.active && Math.hypot(x, y) < (d.held ? Math.max(9, scale * 3) : d.touch ? 5 : 3)) return
    d.active = true
    if (d.spin) {
      const amount = d.spin.move(p, d.last)
      d.last = p
      if (amount) props.turn(d.spin.id, amount)
      return
    }
    if (d.contact) {
      d.last = p
      const next = d.contact.position(x, y)
      M(p)
      Hint(`${d.contact.name} · ${next === undefined ? 'Cancel' : next ? 'Close' : 'Open'}`)
      return
    }
    if (d.tuning) {
      const value = d.tuning.move(p.x - d.last.x, p.y - d.last.y)
      d.last = p
      if (value !== undefined) props.set(d.tuning.part.id, value)
      return
    }
    d.last = p
    d.shift = e.shiftKey
    if (d.cam) {
      clear()
      move(
        d.orbit
          ? {
              ...d.cam,
              tilt: Math.max(0, Math.min(72, d.cam.tilt + y * 0.35)),
              turn: d.cam.turn + x * 0.45,
            }
          : { ...d.cam, dx: d.cam.dx + x, dy: d.cam.dy + y },
      )
    } else show(d)
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    if (pinch.current?.fingers.has(e.pointerId)) {
      cancel()
      return
    }
    const d = gesture.current
    if (!d || d.id !== e.pointerId) return
    const at = point(e)
    const { action, held } = d
    finish(false)
    if (d.contact) {
      if (at.x < 0 || at.x > w || at.y < 0 || at.y > h) return
      const { id, bit, position } = d.contact
      const next = position(at.x - d.start.x, at.y - d.start.y)
      if (!d.active || next !== undefined) props.contact(id, bit, d.active ? next : undefined)
      return
    }
    if (d.active && action) {
      if (at.x < 0 || at.x > w || at.y < 0 || at.y > h) return
      const result = preview(action, at, c, t, projection, props.follow || e.shiftKey, d.touch)
      if (result.error) return
      if (action.type === 'lift') props.seat(action.part, result.pins, result.pose.replug)
      if (action.type === 'plug') {
        const { wire, end } = action
        const pins = wire.pins.slice()
        if (result.pins[0] === pins[end]) return
        pins[end] = result.pins[0]
        if (props.edit({ ...c, wires: c.wires.map((w) => (w === wire ? { ...w, pins } : w)) }))
          props.mark(wire.id)
      }
      if (action.type === 'board') props.edit({ ...c, layout: result.pose.layout })
    } else if (!d.active && !held) {
      if (d.target) {
        select(d.target)
      } else if (d.socket) socket(d.socket)
      else if (pending) {
        const pos = projection.ground(at.x, at.y)
        if (pos) props.bend(pos)
      } else if (!d.cam || selectMode) select('')
    }
  }
  const pin = t.holes[hover]
  const named =
    props.stripFor && Object.hasOwn(t.holes, props.stripFor) ? t.holes[props.stripFor] : undefined
  const highlight = pin ?? t.holes[pending] ?? t.holes[selected]
  const net = highlight ? t.net(highlight.id) : undefined
  const probeNets =
    props.showNets && !drag && !named && props.probes?.filter((pin) => t.holes[pin]).map(t.net)
  const u = pin ? potential(frame.reading, t, pin.id) : null
  const wirePreview =
    pending && t.holes[pending] && mouse
      ? [xy(position(t.holes[pending])), ...bends.map(([x, y]) => xy([x, y, 18])), mouse]
      : []
  const strips = new Set(drag?.pins.map((id) => pose.holes[id].strip))
  const colourMark = drag?.error ? '#ff846b' : drag?.warning ? '#ffc04e' : '#7ae5c1'
  const lens = !!(drag && touch && drag.pins.length && h > 300)
  const [bx, by] = pose.layout?.breadboard ?? [0, 0],
    [tx, ty] = pose.layout?.controller ?? [0, 0]
  function polygon(x: number, y: number, z: number, width: number, height: number) {
    return [
      [x, y, z],
      [x + width, y, z],
      [x + width, y + height, z],
      [x, y + height, z],
    ]
      .map((v) => {
        const p = xy(v as Point)
        return `${p.x},${p.y}`
      })
      .join(' ')
  }
  return (
    <div className="bench" data-testid="bench" data-graphics={graphics}>
      {!props.flat && (
        <canvas
          ref={canvas}
          aria-hidden={fallback}
          aria-label="Three-dimensional electronics workbench"
        />
      )}
      <svg
        ref={surface}
        aria-label={fallback ? 'Two-dimensional electronics workbench' : 'Workbench controls'}
        className={`targets ${tool} ${motion ? 'carrying' : ''} ${kind ? 'placing' : ''}`}
        viewBox={`0 0 ${w} ${h}`}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) => {
          if (gesture.current || pinch.current) return
          const p = local(e.clientX, e.clientY),
            g = projection.ground(p.x, p.y, 5)
          if (g) zoom(camera, camera.zoom * Math.exp(-e.deltaY * 0.0015), p, g)
        }}
        onPointerDown={down}
        onPointerMove={pointerMove}
        onPointerUp={up}
        onPointerLeave={() => {
          if (!gesture.current) clear()
        }}
        onPointerCancel={(e) => {
          if (gesture.current?.id === e.pointerId || pinch.current?.fingers.has(e.pointerId)) cancel()
        }}
        onLostPointerCapture={(e) => {
          if (gesture.current?.id === e.pointerId || pinch.current?.fingers.has(e.pointerId)) cancel()
        }}
      >
        <g pointerEvents={selectMode ? 'auto' : 'none'}>
          <polygon
            data-board="breadboard"
            points={polygon(bx + 4.5, by - 27.5, 5, 83, 55)}
            fill={fallback ? '#eee9d8' : 'transparent'}
          />
          <polygon
            data-board="controller"
            points={
              c.board === 'uno'
                ? polygon(tx - 80, ty - 26.67, 2, 68.58, 53.34)
                : polygon(tx - 58, ty - 25, 2, 28, 51)
            }
            fill={fallback ? (c.board === 'uno' ? '#126f79' : '#253c42') : 'transparent'}
          />
        </g>
        {fallback && (
          <>
            <FlatBoards board={c.board} {...{ projection, holes, tx, ty, bx, by }} />
            <FlatLights board={c.board} {...{ projection, frame, tx, ty }} />
          </>
        )}
        {tracks.map(({ wire, points }) => (
          <g key={wire.id} pointerEvents={selectMode ? 'auto' : 'none'}>
            {fallback && (
              <g pointerEvents="none" strokeLinecap="round" strokeLinejoin="round" fill="none">
                <polyline
                  points={points}
                  stroke={wire.colour === '#37404b' ? '#899794' : '#293439'}
                  strokeWidth={scale * 1.85}
                />
                <polyline points={points} stroke={wire.colour} strokeWidth={scale * 1.43} />
                <polyline
                  points={points}
                  stroke="#ffffff59"
                  strokeWidth={scale * 0.3}
                  transform={`translate(0 ${-scale * 0.27})`}
                />
              </g>
            )}
            <polyline
              points={points}
              data-id={wire.id}
              stroke="transparent"
              strokeWidth={Math.max(10, scale * 2.1)}
              fill="none"
              className="pick"
            />
            {(wire.id === selected || drag?.affected?.includes(wire.id)) && (
              <polyline
                points={points}
                stroke="#ffc354"
                strokeWidth={2.4}
                strokeDasharray="4 6"
                fill="none"
                pointerEvents="none"
              />
            )}
          </g>
        ))}
        {/* Oblique views can project a lead across a raised control or LED.
            Body targets take priority regardless of component insertion order. */}
        <g pointerEvents={selectMode ? 'auto' : 'none'}>
          {parts
            .filter(({ p }) => p.id !== pickup?.part.id && ['resistor', 'diode'].includes(p.kind))
            .map(({ p, ends }) => (
              <line
                key={p.id}
                x1={ends[0].x}
                y1={ends[0].y}
                x2={ends[1].x}
                y2={ends[1].y}
                stroke="transparent"
                strokeWidth={scale * 3.5}
                data-id={p.id}
                className="pick grab"
              />
            ))}
        </g>
        {visible.map(({ p, x, y, ends, view }) => {
          const lifted = p === pickup?.part
          const enabled = selectMode && !lifted
          const shown = lifted ? { ...frame, brightness: {} } : frame
          return (
            <g key={p.id} pointerEvents={enabled ? 'auto' : 'none'} opacity={lifted ? 0.78 : undefined}>
              {isDigit(p.kind) ? (
                <g
                  transform={`matrix(${(ends[4].x - ends[0].x) / 10.16} ${(ends[4].y - ends[0].y) / 10.16} ${(ends[0].x - ends[9].x) / 12.7} ${(ends[0].y - ends[9].y) / 12.7} ${x} ${y})`}
                >
                  <rect
                    x={-6.2}
                    y={-7.9}
                    width={12.4}
                    height={15.8}
                    rx={0.54}
                    data-id={p.id}
                    className="pick grab"
                    fill={fallback ? '#181d20' : 'transparent'}
                    stroke={selected === p.id ? '#ffb846' : fallback ? '#d6d3c9' : 'none'}
                    strokeWidth={0.4}
                  />
                  {fallback &&
                    displayPaths(p).map((ch, i) => (
                      <polygon
                        key={ch.id}
                        pointerEvents="none"
                        points={digitLens[i].map((pair) => pair.join(',')).join(' ')}
                        fill={`rgb(${70 + 185 * (shown.brightness[ch.id] ?? 0)} 42 33)`}
                      />
                    ))}
                </g>
              ) : p.pins.length === 8 ? (
                <>
                  <polygon
                    data-id={p.id}
                    className="pick grab"
                    points={[0, 3, 4, 7]
                      .map((i) => `${x + 1.27 * (ends[i].x - x)},${y + 1.27 * (ends[i].y - y)}`)
                      .join(' ')}
                    fill={fallback ? (p.kind === 'cbt' ? '#17535f' : '#2a3336') : 'transparent'}
                    stroke={selected === p.id ? '#ffb846' : 'none'}
                    strokeWidth={2}
                  />
                  {fallback && (
                    <g pointerEvents="none">
                      <circle cx={ends[0].x} cy={ends[0].y} r={scale * 0.55} fill="#ffca74" />
                      <text
                        x={x}
                        y={y}
                        fontSize={scale * 1.9}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#e4f4ed"
                      >
                        {p.kind === 'cbt' ? 'CB-T' : 'CB8'}
                      </text>
                    </g>
                  )}
                </>
              ) : (
                <>
                  {fallback && !latched(p) && p.kind !== 'encoder' && (
                    <FlatPart p={p} holes={pose.holes} ends={ends} projection={view} frame={shown} />
                  )}
                  <circle
                    data-id={p.id}
                    className="pick grab"
                    cx={x}
                    cy={y}
                    r={Math.max(
                      9,
                      (p.kind === 'encoder'
                        ? 6.4
                        : ['button', 'pot', 'dip', 'toggle'].includes(p.kind)
                          ? 5
                          : 3.65) * scale,
                    )}
                    fill="transparent"
                    stroke={selected === p.id ? '#ffb846' : 'none'}
                    strokeWidth={2}
                  />
                </>
              )}
              {enabled && props.running && ranges[p.kind] && (
                <ControlFace
                  part={p}
                  frame={frame}
                  holes={pose.holes}
                  projection={view}
                  set={props.set}
                />
              )}
              {p.kind === 'encoder' && (
                <Rotor
                  part={p}
                  frame={frame}
                  turn={props.turn}
                  holes={pose.holes}
                  projection={view}
                  fallback={fallback}
                  enabled={enabled}
                  powered={!!frame.cycle || props.running}
                />
              )}
              {latched(p) && (
                <SwitchTargets
                  p={p}
                  frame={frame}
                  holes={pose.holes}
                  projection={view}
                  contact={props.contact}
                  fallback={fallback}
                  enabled={enabled}
                />
              )}
            </g>
          )
        })}
        {fallback && (
          <g pointerEvents="none" stroke="#1a242a" strokeWidth={scale * 0.42}>
            {tracks.flatMap(({ wire, ends }) =>
              ends.map(({ x, y }, i) => (
                <circle key={`${wire.id}:${i}`} cx={x} cy={y} r={scale * 0.98} fill={wire.colour} />
              )),
            )}
          </g>
        )}
        {tracks.map(({ wire, ends }) => (
          <g key={wire.id} pointerEvents={selectMode ? 'auto' : 'none'}>
            {ends.map(({ x, y }, i) => (
              <circle
                key={i}
                data-id={wire.id}
                data-end={i}
                className="plug grab"
                cx={x}
                cy={y}
                r={Math.max(5, scale * 1.47)}
                fill="transparent"
                stroke={wire.id === selected ? '#ffb846' : 'none'}
                strokeWidth={2}
              />
            ))}
          </g>
        ))}
        {probeNets && probeNets.length > 0 && (
          <g pointerEvents="none" className="probeNets">
            {holes.map(({ x, y, s }) => {
              const which = probeNets.indexOf(t.net(s.id))
              if (which < 0) return null
              const shared = probeNets[0] === probeNets[1]
              const colour = shared ? '#f7a427' : which ? '#2e4051' : '#db4539'
              return (
                <circle
                  key={s.id}
                  data-contact={s.id}
                  cx={x}
                  cy={y}
                  r={Math.max(2.4, scale * 0.86)}
                  stroke={colour}
                  strokeWidth={1.3}
                  fill={colour}
                  fillOpacity={0.27}
                />
              )
            })}
          </g>
        )}
        {holes
          .filter(({ s }) =>
            drag
              ? strips.has(s.strip)
              : named
                ? s.strip === named.strip
                : s.id === pending ||
                  s.id === selected ||
                  s.id === hover ||
                  (net && t.net(s.id) === net && (props.showNets || tool === 'probe' || pending)),
          )
          .map(({ x, y, s }) => (
            <circle
              key={s.id}
              data-strip-hole={named ? s.id : undefined}
              cx={x}
              cy={y}
              r={Math.max(2.7, scale * (drag?.pins.includes(s.id) ? 1.22 : 0.96))}
              fill={drag?.error ? '#ff5e483d' : '#51ffd745'}
              stroke={drag?.error ? '#ce4227' : '#18836e'}
              strokeWidth={drag?.pins.includes(s.id) ? 2 : 1.25}
              pointerEvents="none"
            />
          ))}
        {props.goals && !drag && selectMode && (
          <BuildTargets pins={props.goals} {...{ t, projection, w, h, camera }} />
        )}
        {!drag &&
          props.probes?.map((id, i) => {
            const pin = pose.holes[id]
            if (!pin) return null
            const { x, y } = xy(position(pin))
            const colour = i ? '#242d33' : '#c53c32'
            const other = pose.holes[props.probes![1 - i]]
            const peer = other && xy(position(other))
            const dx = peer && Math.abs(peer.x - x) > 1 ? Math.sign(x - peer.x) : i ? 1 : -1
            const dy = peer && Math.abs(peer.y - y) > 1 ? Math.sign(y - peer.y) : i ? 1 : -1
            const short = h < 290 || (w <= 560 && h < 370)
            const reach = short ? 84 : 65
            const direction = x + dx * reach > w || x + dx * reach < 0 ? -dx : dx
            const vertical = y + dy * 55 > h || y + dy * 55 < 0 ? -dy : dy
            // On short landscape screens keep both labels in the clear
            // band between the camera and wiring toolbars.
            const labelX = direction * (short ? 58 : 37)
            const labelY = short ? Math.max(-15, Math.min(15, h / 2 - y)) : vertical * 41
            return (
              <g
                key={i}
                className="probeTip"
                pointerEvents="none"
                data-probe={id}
                transform={`translate(${x} ${y})`}
              >
                <circle r={Math.max(3.5, scale * 0.95)} fill="none" stroke="#fff8df" strokeWidth="3" />
                <circle r={Math.max(3.5, scale * 0.95)} fill="none" stroke={colour} strokeWidth="1.75" />
                <g transform={`rotate(${(Math.atan2(labelY, labelX) * 180) / Math.PI})`}>
                  <path d="M0 0L7-1.8H19V1.8H7Z" stroke="#343233" fill="#e5e5da" strokeWidth=".7" />
                  <path d="M0 0L7-.8H11V.8H7Z" fill="#ebbb54" />
                  <rect
                    x="16"
                    y="-4"
                    width="37"
                    height="8"
                    rx="3.5"
                    fill={colour}
                    stroke="#ffffff85"
                    strokeWidth=".8"
                  />
                  <path d="M20 -2H49" stroke="#ffffff6b" strokeWidth="1.1" />
                  <path d="M22 -6V6" stroke={colour} strokeLinecap="round" strokeWidth="3.5" />
                  <path d="M26 -3V3M30 -3V3M34 -3V3" stroke="#0004" strokeWidth="1.6" />
                </g>
                <g transform={`translate(${labelX} ${labelY})`}>
                  <rect
                    x="-24"
                    y="-10"
                    width="48"
                    height="20"
                    rx="6"
                    fill={colour}
                    stroke="#fff8e6"
                    strokeWidth="1.25"
                  />
                  <text y="4" textAnchor="middle" fill="white">
                    {i ? '−' : '+'} {id}
                  </text>
                </g>
              </g>
            )
          })}
        {drag && (
          <g pointerEvents="none">
            {drag.pins.map((id, i) => {
              const s = pose.holes[id],
                a = xy(position(s)),
                b = xy([s.x, s.y, s.z + (pickup?.lift ?? 2)])
              const sign = drag.pins.length >= 8 ? String(i + 1) : drag.labels?.[i]?.slice(-1)
              const r = Math.max(3.4, scale * 0.88)
              return (
                <g key={id} data-lead={id}>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#182224"
                    strokeWidth={2}
                    strokeDasharray="2 2"
                  />
                  <circle cx={a.x} cy={a.y} r={r} fill={colourMark} stroke="#142625" strokeWidth={1.5} />
                  {(drag.pins.length >= 8 || sign === '+' || sign === '−' || drag.error) && (
                    <text
                      x={a.x}
                      y={a.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={Math.max(10, r * 1.95)}
                      fontWeight={800}
                      fill="#142625"
                    >
                      {drag.error ? '×' : sign}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        )}
        {wirePreview.length > 0 && (
          <polyline
            points={wirePreview.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            strokeDasharray="6 4"
            strokeWidth={4}
            stroke={colour}
            pointerEvents="none"
          />
        )}
      </svg>
      {selectMode && !motion && (
        <div className="benchInputs">
          <SwitchPad parts={c.parts} frame={frame} contact={props.contact} />
          {props.quickTurn && encoder && <Clicks part={encoder} turn={props.turn} frame={frame} />}
        </div>
      )}
      {adjusting ? (
        <ControlReadout
          part={adjusting}
          frame={frame}
          t={t}
          here={xy(centre(adjusting, t.holes))}
          w={w}
          h={h}
        />
      ) : drag && mouse ? (
        <div
          className="socketTip carried"
          role="status"
          style={{
            left: Math.max(Math.min(133, w / 2), Math.min(w - 133, mouse.x)),
            top: lens
              ? mouse.y < 202
                ? mouse.y + 55
                : mouse.y - 197
              : mouse.y < 89
                ? mouse.y + 52
                : mouse.y - 84,
            borderColor: colourMark,
          }}
        >
          {lens && <PlacementLens drag={drag} t={t} colour={colourMark} />}
          <b style={{ color: colourMark }}>{drag.title}</b>
          {(drag.note || drag.error) && <span>{drag.error ?? drag.note}</span>}
        </div>
      ) : (
        mouse &&
        (hint || pin) && (
          <div
            className="socketTip"
            style={{
              left: Math.min(w - 220, Math.max(6, mouse.x + 14)),
              top: Math.max(4, mouse.y - 48),
            }}
          >
            {hint ||
              `${pin.id}${t.used.has(pin.id) ? ' · ' + t.used.get(pin.id) : ''}${frame.cycle ? (u == null ? ' · Floating' : ` · ${u.toFixed(3)} V`) : ''}`}
          </div>
        )
      )}
      {fallback && graphics !== 'loading' && (
        <small className="fallback">
          2D · {graphics === '2d' ? 'SVG' : graphics === 'lost' ? 'Restoring 3D…' : '3D unavailable'}
        </small>
      )}
    </div>
  )
}
export { home }
