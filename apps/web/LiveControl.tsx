import { potential } from '../../packages/electrical'
import { inputSetting, type Frame } from '../../packages/runtime/frame'
import { centre } from '../../packages/scene/geometry'
import type { Projection } from '../../packages/scene/view'
import type { Kind, Part, Topology } from '../../packages/topology'
import type { Point2 } from './manipulation'

type Range = {
  name: string
  unit: string
  min: number
  max: number
  initial: number
  presets: number[]
  logarithmic?: boolean
}
const ambient: Range = {
  name: 'Ambient',
  unit: '°C',
  min: -30,
  max: 110,
  initial: 25,
  presets: [-20, 0, 25, 50, 100],
}
export const ranges: Partial<Record<Kind, Range>> = {
  pot: { name: 'Wiper', unit: '%', min: 0, max: 100, initial: 50, presets: [0, 25, 50, 75, 100] },
  ntc: ambient,
  cbt: ambient,
  ldr: {
    name: 'Illuminance',
    unit: 'lx',
    min: 1,
    max: 1200,
    initial: 10,
    presets: [1, 10, 100, 1000],
    logarithmic: true,
  },
}
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const fraction = (r: Range, value: number) =>
  r.logarithmic ? Math.log(value / r.min) / Math.log(r.max / r.min) : (value - r.min) / (r.max - r.min)

export function setting(p: Part, frame: Frame) {
  return inputSetting(p, frame) ?? ranges[p.kind]?.initial ?? 0
}

// Lock the first deliberate direction. A finger can drift across the other
// axis without changing the reading. Keep fractional travel between detents.
export function tune(p: Part, frame: Frame) {
  const range = ranges[p.kind]!
  const initial = setting(p, frame)
  let pos = fraction(range, clamp(initial, range.min, range.max))
  let horizontal: boolean | undefined,
    last = initial
  return {
    part: p,
    initial,
    get value() {
      return last
    },
    move(dx: number, dy: number) {
      horizontal ??= Math.abs(dx) > Math.abs(dy)
      pos = clamp(pos + (horizontal ? dx : -dy) / 200, 0, 1)
      const value = Math.round(
        range.logarithmic
          ? range.min * (range.max / range.min) ** pos
          : range.min + pos * (range.max - range.min),
      )
      if (value !== last) return (last = value)
    },
  }
}

type Display = { part: Part; frame: Frame; t: Topology }
export function ControlFace({
  part,
  frame,
  holes,
  projection,
  set,
}: Omit<Display, 't'> & {
  holes: Topology['holes']
  projection: Projection
  set: (id: string, value: number) => void
}) {
  const range = ranges[part.kind]!
  const value = setting(part, frame)
  const [x, y, z] = centre(part, holes)
  const radius = Math.max(9 / projection.scale, part.kind === 'pot' ? 3.5 : 2.65)
  const points = Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12
    const p = projection.xy([x + radius * Math.cos(a), y + radius * Math.sin(a), z + 1])
    return `${p.x},${p.y}`
  }).join(' ')
  return (
    <polygon
      data-id={part.id}
      data-adjust=""
      className="controlFace"
      points={points}
      tabIndex={0}
      role="slider"
      aria-label={`${part.id} ${range.name} on bench`}
      aria-valuenow={value}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuetext={`${value} ${range.unit}`}
      onKeyDown={(e) => {
        const keys: Record<string, number> = {
          ArrowUp: value + 1,
          ArrowRight: value + 1,
          ArrowDown: value - 1,
          ArrowLeft: value - 1,
          Home: range.min,
          End: range.max,
          PageUp: value + 10,
          PageDown: value - 10,
        }
        if (!Object.hasOwn(keys, e.key)) return
        e.preventDefault()
        e.stopPropagation()
        set(part.id, clamp(keys[e.key], range.min, range.max))
      }}
    />
  )
}

export function ControlReadout({
  part,
  frame,
  t,
  here,
  w,
  h,
}: Display & { here: Point2; w: number; h: number }) {
  const range = ranges[part.kind]!
  const value = setting(part, frame)
  const pos = fraction(range, clamp(value, range.min, range.max))
  const pin = part.kind === 'cbt' ? part.pins[5] : part.pins[1]
  const sensor = frame.thermometers?.[part.id]
  const label = t.headers.find((s) => t.net(s.id) === t.net(pin))?.id ?? pin
  const volts = potential(frame.reading, t, pin)
  // Anchor the readout beside the part, clear of vertical finger movement.
  const left = here.x > w / 2 ? here.x - 224 : here.x + 48
  return (
    <div
      className="socketTip controlReadout"
      style={{ left: clamp(left, 4, w - 180), top: clamp(here.y - 87, 4, h - 82) }}
    >
      <div>
        <span>
          {part.id} · {part.kind === 'ldr' ? 'Light' : range.name}
        </span>
        <b>
          {value} {range.unit}
        </b>
      </div>
      <div className="controlScale">
        <i style={{ width: `${100 * pos}%` }} />
      </div>
      <div>
        {sensor ? (
          <>
            Register 00 <strong>{sensor.temperature == null ? '—' : `${sensor.temperature} °C`}</strong>
          </>
        ) : (
          <>
            {label} / GND <strong>{volts == null ? 'Floating' : `${volts.toFixed(3)} V`}</strong>
          </>
        )}
      </div>
    </div>
  )
}
