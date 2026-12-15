import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BenchRenderer, home, project, type Camera } from '../../packages/scene/view'
import { centre, curve, position, route, type Point } from '../../packages/scene/models'
import { type Circuit, type Topology, type Kind, footprint } from '../../packages/topology'
import type { Frame } from '../../packages/runtime'
import { potential } from '../../packages/electrical'

export type Tool = 'select' | 'pan' | 'wire' | 'probe' | 'orbit'
type Props = {
  c: Circuit
  t: Topology
  frame: Frame
  camera: Camera
  move: (v: Camera) => void
  tool: Tool
  select: (s: string) => void
  press: (id: string, on: boolean) => void
  socket: (s: string, kind?: Kind) => void
  selected: string
  pending: string
  kind?: Kind
  angle: number
  bends: number[][]
  bend: (p: number[]) => void
  colour: string
  showNets: boolean
  setHover: (s: string) => void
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
  const ref = useRef<HTMLCanvasElement>(null),
    renderer = useRef<BenchRenderer | null>(null)
  const [size, setSize] = useState([860, 540]),
    [w, h] = size
  const [fallback, setFallback] = useState(false),
    [hover, H] = useState(''),
    [mouse, M] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number; cam: Camera; orbit: boolean } | null>(null)
  const [dragKind, setDragKind] = useState<Kind>()
  const candidate = kind ?? dragKind
  const projection = useMemo(() => project(w, h, camera), [w, h, camera])
  const { xy, scale } = projection
  const holes = useMemo(
    () => Object.values(t.holes).map((s) => ({ ...xy(position(s)), s })),
    [t, projection],
  )
  const tracks = useMemo(
    () =>
      c.wires.map((wire) => {
        const line = curve(route(wire, c.board))
        return {
          wire,
          points: line
            .getPoints(80)
            .map((v) => {
              const p = xy([v.x, -v.y, v.z])
              return `${p.x},${p.y}`
            })
            .join(' '),
        }
      }),
    [c, projection],
  )
  const parts = useMemo(
    () =>
      c.parts.map((p) => {
        const pt = centre(p, t.holes)
        const centrePoint = xy([pt[0], pt[1], p.kind === 'led' ? 14 : pt[2]])
        const ends = p.pins.map((id) => xy(position(t.holes[id])))
        return { p, ...centrePoint, ends }
      }),
    [c, t, projection],
  )
  useLayoutEffect(() => {
    const canvas = ref.current!
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect
      if (width > 0 && height > 0) setSize([width, height])
    })
    ro.observe(canvas)
    const lost = (e: Event) => {
      e.preventDefault()
      setFallback(true)
    }
    const restored = () => {
      setFallback(false)
      renderer.current?.render()
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    try {
      if (canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true }))
        renderer.current = new BenchRenderer(canvas, c)
      else setFallback(true)
    } catch (error) {
      console.error(error)
      setFallback(true)
    }
    return () => {
      ro.disconnect()
      renderer.current?.destroy()
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [])
  const previous = useRef(c)
  useLayoutEffect(() => {
    if (c !== previous.current) {
      renderer.current?.replace(c)
      previous.current = c
    }
  }, [c])
  useLayoutEffect(() => {
    renderer.current?.resize(w, h, projection.cam)
  }, [projection])
  useEffect(() => renderer.current?.update(frame), [frame, c])
  function pointer(e: { currentTarget: SVGSVGElement; clientX: number; clientY: number }) {
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left,
      y = e.clientY - r.top
    let closest = '',
      dist = Math.max(6, scale * 1.29)
    for (const p of holes) {
      const d = Math.hypot(x - p.x, y - p.y)
      if (d < dist) {
        closest = p.s.id
        dist = d
      }
    }
    M({ x, y })
    H(closest)
    props.setHover(closest)
    return closest
  }
  const leads = hover && candidate ? footprint(hover, candidate, angle) : []
  const invalid = leads.some((id) => !t.holes[id] || t.used.has(id))
  const pin = t.holes[hover],
    highlight = pin ?? t.holes[pending] ?? t.holes[selected]
  const net = highlight ? t.net(highlight.id) : undefined
  const u = pin ? potential(frame.reading, t, pin.id) : null
  const preview =
    pending && t.holes[pending]
      ? [xy(position(t.holes[pending])), ...bends.map(([x, y]) => xy([x, y, 18])), mouse]
      : []
  const held = useRef('')
  function end() {
    if (held.current) press(held.current, false)
    held.current = ''
    drag.current = null
  }
  const selectMode = tool === 'select' && !candidate
  function polygon(x: number, y: number, z: number, width: number, height: number) {
    return [
      [x, y, z],
      [x + width, y, z],
      [x + width, y + height, z],
      [x, y + height, z],
    ]
      .map((pt) => {
        const v = xy(pt as Point)
        return `${v.x},${v.y}`
      })
      .join(' ')
  }
  return (
    <div className="bench" data-testid="bench">
      <canvas ref={ref} aria-label="Three-dimensional electronics workbench" />
      <svg
        className={`targets ${tool}`}
        viewBox={`0 0 ${w} ${h}`}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) =>
          move({
            ...camera,
            zoom: Math.min(5, Math.max(0.48, camera.zoom * Math.exp(-e.deltaY * 0.0015))),
          })
        }
        onDragOver={(e) => {
          e.preventDefault()
          setDragKind(e.dataTransfer.types.find((x) => x.startsWith('part-'))?.slice(5) as Kind)
          pointer(e)
        }}
        onDrop={(e) => {
          e.preventDefault()
          const id = pointer(e)
          if (id) socket(id, e.dataTransfer.getData('kind') as Kind)
          setDragKind(undefined)
        }}
        onDragLeave={() => setDragKind(undefined)}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) {
            pointer(e)
            return
          }
          const x = e.clientX - d.x,
            y = e.clientY - d.y
          move(
            d.orbit
              ? {
                  ...d.cam,
                  tilt: Math.max(0, Math.min(72, d.cam.tilt + y * 0.35)),
                  turn: d.cam.turn + x * 0.45,
                }
              : { ...d.cam, dx: d.cam.dx + x, dy: d.cam.dy + y },
          )
        }}
        onPointerLeave={() => {
          H('')
          props.setHover('')
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onPointerDown={(e) => {
          const el = e.currentTarget,
            target = (e.target as SVGElement).dataset.id
          const id = pointer(e)
          el.setPointerCapture(e.pointerId)
          if (tool === 'orbit' || tool === 'pan' || e.button === 1 || e.button === 2) {
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              cam: camera,
              orbit: tool === 'orbit' || e.button === 2,
            }
            return
          }
          if (selectMode && target) {
            const part = c.parts.find((p) => p.id === target)
            if (part?.kind === 'button') {
              held.current = target
              press(target, true)
            } else if (part?.kind === 'toggle') {
              press(target, !frame.inputs[target])
              select(target)
            } else select(target)
          } else if (id) socket(id)
          else if (pending) {
            const r = el.getBoundingClientRect(),
              p = projection.ground(e.clientX - r.left, e.clientY - r.top)
            if (p) props.bend(p)
          } else {
            select('')
            drag.current = { x: e.clientX, y: e.clientY, cam: camera, orbit: false }
          }
        }}
      >
        {fallback && (
          <>
            <polygon points={polygon(4.5, -27.5, 5, 83, 55)} fill="#eee9d8" />
            <polygon
              points={
                c.board === 'uno' ? polygon(-80, -26.67, 2, 68.58, 53.34) : polygon(-58, -25, 2, 28, 51)
              }
              fill="#126f79"
            />
            {holes.map(({ x, y, s }) => (
              <g key={s.id}>
                <rect
                  x={x - scale * 0.63}
                  y={y - scale * 0.63}
                  width={1.26 * scale}
                  height={1.26 * scale}
                  fill="#242b2a"
                />
                {s.header && (
                  <text
                    x={x}
                    y={y + (y > h / 2 ? -11 : 16)}
                    fill="white"
                    textAnchor="middle"
                    fontSize={scale * 1.4}
                  >
                    {s.id}
                  </text>
                )}
              </g>
            ))}
          </>
        )}
        {tracks.map(({ wire, points }) => (
          <g key={wire.id} style={{ pointerEvents: selectMode ? 'auto' : 'none' }}>
            <polyline
              points={points}
              data-id={wire.id}
              stroke={fallback ? wire.colour : 'transparent'}
              strokeWidth={Math.max(10, scale * 2.1)}
              fill="none"
              className="pick"
            />
            {wire.id === selected && (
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
        {parts.map(({ p, x, y, ends }) => (
          <g key={p.id} style={{ pointerEvents: selectMode ? 'auto' : 'none' }}>
            {['resistor', 'diode'].includes(p.kind) && (
              <line
                x1={ends[0].x}
                y1={ends[0].y}
                x2={ends[1].x}
                y2={ends[1].y}
                stroke={fallback ? 'tan' : 'transparent'}
                strokeWidth={scale * 3.5}
                data-id={p.id}
                className="pick"
              />
            )}
            <circle
              data-id={p.id}
              className="pick"
              cx={x}
              cy={y}
              r={Math.max(10, (p.kind === 'button' || p.kind === 'pot' ? 5 : 3.65) * scale)}
              fill={
                fallback
                  ? p.kind === 'led'
                    ? frame.reading.amps[p.id]
                      ? '#ff372a'
                      : '#971c13'
                    : '#323e46'
                  : 'transparent'
              }
              stroke={selected === p.id ? '#ffb846' : 'none'}
              strokeWidth={2}
            />
            {fallback && (
              <text x={x} y={y + 3} pointerEvents="none" fontSize="10" fill="white" textAnchor="middle">
                {p.id}
              </text>
            )}
          </g>
        ))}
        {holes
          .filter(
            ({ s }) =>
              s.id === pending ||
              s.id === selected ||
              s.id === hover ||
              leads.includes(s.id) ||
              (net && t.net(s.id) === net && (props.showNets || tool === 'probe' || pending)),
          )
          .map(({ x, y, s }) => (
            <circle
              key={s.id}
              cx={x}
              cy={y}
              r={Math.max(4, scale * 1.04)}
              fill={invalid ? '#f43f5e88' : '#51ffd755'}
              stroke={invalid ? '#ff5741' : '#21b692'}
              strokeWidth={1.7}
              pointerEvents="none"
            />
          ))}
        {preview.length > 0 && (
          <polyline
            points={preview.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            strokeDasharray="6 4"
            strokeWidth={4}
            stroke={colour}
            pointerEvents="none"
          />
        )}
      </svg>
      {pin && (
        <div
          className="socketTip"
          style={{ left: Math.min(w - 157, Math.max(6, mouse.x + 14)), top: Math.max(4, mouse.y - 44) }}
        >
          {pin.id} {t.used.has(pin.id) ? `· ${t.used.get(pin.id)}` : ''}{' '}
          {candidate
            ? leads.join(' → ')
            : frame.cycle
              ? u == null
                ? '· Z'
                : `· ${u.toFixed(3)} V`
              : ''}
        </div>
      )}
      {fallback && <small className="fallback">2D · SVG</small>}
    </div>
  )
}
export { home }
