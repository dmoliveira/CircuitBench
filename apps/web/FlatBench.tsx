import { memo } from 'react'
import type { Frame } from '../../packages/runtime'
import { centre, type Pickup, type Point } from '../../packages/scene/geometry'
import { face, type Projection } from '../../packages/scene/view'
import { breadX, pitch, rows, type Board, type Part, type Socket } from '../../packages/topology'
import type { Point2 } from './manipulation'
import { setting } from './LiveControl'

// Transform the original footprint as a rigid body, including when the
// pointer is between seats or outside the board. Preserve the real sockets.
export function carriedView(
  view: Projection,
  pickup: Pickup,
  holes: Record<string, Socket>,
): Projection {
  const [cx, cy] = centre(pickup.part, holes)
  const angle = (pickup.turns * Math.PI) / 2
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return {
    ...view,
    xy: ([x, y, z]) =>
      view.xy([
        pickup.x + c * (x - cx) - s * (y - cy),
        pickup.y + s * (x - cx) + c * (y - cy),
        z + pickup.lift,
      ]),
  }
}

type Boards = {
  board: Board
  holes: (Point2 & { s: Socket })[]
  projection: Projection
  bx: number
  by: number
  tx: number
  ty: number
}
const rails = [
  [-24.9, '#c7372b', '+'],
  [-19.1, '#1e74ac', '−'],
  [19.1, '#c7372b', '+'],
  [24.9, '#1e74ac', '−'],
] as const

// One path for all 400 sockets. No new hole elements on a worker frame,
// probe change or pointer move.
export const FlatBoards = memo(function FlatBoards({
  board,
  holes,
  projection,
  bx,
  by,
  tx,
  ty,
}: Boards) {
  const { scale, xy } = projection
  const uno = board === 'uno'
  const header = holes.filter(({ s }) => s.header)
  const clips = holes.filter(({ s }) => !s.header)
  const low = projection.cam.up.z > 0.65
  const point = (x: number, y: number, z: number) => {
    const p = xy([x, y, z])
    return `${p.x.toFixed(2)},${p.y.toFixed(2)}`
  }
  // Each raised header strip has its own side wall, even in a low-angle view.
  const walls: string[] = []
  for (let i = 0, first = 0; i < header.length; i++) {
    const end = header[i].s
    const next = header[i + 1]?.s
    if (next && Math.hypot(end.x - next.x, end.y - next.y) < pitch * 1.1) continue
    const start = header[first].s
    const edge = (s: Socket, dir: number, z: number) =>
      point(s.x + ((uno ? dir : 0) * pitch) / 2, s.y + ((uno ? 0 : dir) * pitch) / 2, z)
    walls.push(
      `M${edge(start, -1, 2)}L${edge(end, 1, 2)} ${edge(end, 1, end.z)} ${edge(start, -1, start.z)}Z`,
    )
    first = i + 1
  }
  const bread = (x: number, y: number): Point => [bx + breadX + x, by + y, 5]
  const line = (x: number, y: number, length: number) => {
    const a = xy(bread(x, y))
    const b = xy(bread(x + length, y))
    return `M${a.x} ${a.y}L${b.x} ${b.y}`
  }
  return (
    <g pointerEvents="none" textAnchor="middle" fontFamily="var(--mono)" fontWeight="500">
      <path d={line(-41.5, 0, 83)} stroke="#c8c4b3" strokeWidth={scale * 2.9} />
      <path d={line(-41.5, -1.4, 83)} stroke="#989786" strokeWidth={scale * 0.28} />
      {rails.map(([y, colour, sign]) => (
        <g key={y} fill={colour}>
          <path d={line(-38, y, 37.2) + line(0.8, y, 37.2)} stroke={colour} strokeWidth={scale * 0.4} />
          {[-39.6, 39.6].map((x) => (
            <text key={x} transform={face(projection, bread(x, y))} y=".84" fontSize="2.8">
              {sign}
            </text>
          ))}
        </g>
      ))}
      <path
        stroke="#827f72"
        strokeWidth={0.24 * scale}
        fill="#232d2e"
        d={clips
          .map(
            ({ s: { x, y, z } }) =>
              `M${point(x - 0.57, y - 0.57, z)}L${point(x + 0.57, y - 0.57, z)} ${point(x + 0.57, y + 0.57, z)} ${point(x - 0.57, y + 0.57, z)}Z`,
          )
          .join('')}
      />
      <g fontSize="1.72" fill="#454943">
        {clips.map(({ s }) => {
          const n = Number(s.id.slice(1))
          const row = s.id[0]
          if (!rows.includes(row)) return null
          if (n !== 1 && !((row === 'a' || row === 'j') && n % 5 === 0)) return null
          const y = s.y - by
          return (
            <g key={s.id}>
              {n === 1 &&
                [-39.65, 39.65].map((x) => (
                  <text key={x} transform={face(projection, bread(x, y))} y=".54">
                    {row}
                  </text>
                ))}
              {(row === 'a' || row === 'j') && (n === 1 || n % 5 === 0) && (
                <text transform={face(projection, [s.x, by + Math.sign(y) * 17.98, 5])} y=".53">
                  {n}
                </text>
              )}
            </g>
          )
        })}
      </g>
      {uno ? (
        <g transform={face(projection, [tx - 45.7, ty, 2])}>
          <rect x="-36" y="-15" width="12" height="13" rx="1" fill="#adbcc0" />
          <path d="M-34 -12h6m-6 7h6" stroke="#657579" strokeWidth="1.1" />
          <rect x="-35" y="9" width="12" height="9" rx="1.2" fill="#172423" />
          {!low && (
            <>
              <rect
                x="-18"
                y="3.7"
                width="34"
                height="7"
                rx=".8"
                fill="#13282e"
                stroke="#77abae"
                strokeWidth=".4"
              />
              <text y="8.2" x="-1" fontSize="2.6" fill="#d7e4df">
                ATmega328P
              </text>
            </>
          )}
          <path
            d="M-18 -4h2l2 -4 3 9 2 -5h2"
            stroke="#a7f0d5"
            strokeWidth=".95"
            strokeLinejoin="round"
            fill="none"
          />
          <text x="5.2" y="-1.9" fontSize="6.5" fontWeight="700" fill="#f1f9f1">
            UNO
          </text>
          <text x="15.9" y="-2" fontSize="2.5" fill="#d0eade">
            R3
          </text>
        </g>
      ) : (
        <g transform={face(projection, [tx - 44.57, ty, 2])}>
          <path d="M-8 -20v-3h4v3h4v-3h4v3h4v-3" stroke="#e1b554" fill="none" strokeWidth=".9" />
          <rect x="-5" y="-12" width="10" height="23" rx=".7" fill="#b7c3bf" />
          <text transform="rotate(-90)" fontSize="3.1" y="1" fill="#263637">
            ESP32-C3
          </text>
          <rect x="-4" y="20" width="8" height="6" rx=".5" fill="#c2ccca" />
        </g>
      )}
      <path d={walls.join('')} fill="#113337" />
      {header.map(({ s }) => {
        const start = uno ? s.y < ty : s.x < tx - 44
        return (
          <g key={s.id} transform={face(projection, [s.x, s.y, s.z], uno ? Math.PI / 2 : 0)}>
            <rect x="-1.2" y="-1.2" width="2.4" height="2.4" rx=".3" fill="#0b2026" />
            <rect
              x="-.58"
              y="-.58"
              width="1.16"
              height="1.16"
              fill="#101516"
              stroke="#bbab80"
              strokeWidth=".2"
            />
            <text
              x={start ? 1.92 : -1.92}
              y=".58"
              fontSize="1.82"
              fill="#fff"
              textAnchor={start ? 'start' : 'end'}
            >
              {s.id}
            </text>
          </g>
        )
      })}
    </g>
  )
})

export function FlatLights({
  board,
  tx,
  ty,
  projection,
  frame,
}: Pick<Boards, 'board' | 'tx' | 'ty' | 'projection'> & { frame: Frame }) {
  const uno = board === 'uno'
  return (
    <g pointerEvents="none" fontSize="1.95" fontWeight="650" fill="#d3ebdf" textAnchor="middle">
      <g transform={face(projection, [tx + (uno ? -21.7 : -44), ty + (uno ? -7.67 : 15), 3.62])}>
        <circle r="1.25" stroke="#123b40" strokeWidth=".4" fill={frame.cycle ? '#a0ff4b' : '#295b4a'} />
        <text y="3.7">ON</text>
      </g>
      {uno && (
        <g transform={face(projection, [tx - 49.1, ty - 15.67, 3.54])}>
          <circle r="1.1" fill={frame.reading.logic.D13 === 1 ? '#ffca3b' : '#5d5649'} />
          <text x="3" y=".7">
            L
          </text>
        </g>
      )}
    </g>
  )
}

type Device = {
  p: Part
  projection: Projection
  holes: Record<string, Socket>
  frame: Frame
  ends: Point2[]
}
export function FlatPart({ p, projection, holes, frame, ends }: Device) {
  const origin = centre(p, holes)
  const a = holes[p.pins[0]]
  const b = holes[p.pins[1]]
  const angle = ['button', 'capacitor', 'ntc'].includes(p.kind) ? 0 : Math.atan2(b.y - a.y, b.x - a.x)
  const { x, y } = projection.xy(origin)
  const led = p.kind === 'led' || p.kind === 'rgb'
  const rgb = p.kind === 'rgb'
  const channel = (id: string) => frame.brightness[id] ?? 0
  const light = rgb ? Math.max(...['', 'G', 'B'].map((k) => channel(p.id + k))) : channel(p.id)
  const colour = rgb
    ? `rgb(${['', 'G', 'B'].map((s) => Math.round(40 + 215 * channel(p.id + s))).join(',')})`
    : (p.colour ?? '#ff372a')
  const flip = (p.kind === 'resistor' || p.kind === 'diode') && ends[1].x < ends[0].x
  const label = (id: string, ink: string) => (
    <text
      transform={flip ? 'rotate(180)' : undefined}
      y=".63"
      fontSize={Math.min(1.98, 8 / id.length)}
      textAnchor="middle"
      fontWeight="700"
      fill={ink}
    >
      {id}
    </text>
  )
  return (
    <g pointerEvents="none">
      <path
        d={ends.map((e) => `M${e.x} ${e.y}L${x} ${y}`).join('')}
        stroke="#656e6e"
        strokeWidth={projection.scale * 0.65}
      />
      <g transform={face(projection, origin, angle)}>
        {p.kind === 'resistor' ? (
          <>
            <rect
              x="-3.82"
              y="-1.32"
              width="7.64"
              height="2.64"
              rx=".85"
              fill="#efca94"
              stroke="#775132"
              strokeWidth=".28"
            />
            {label(p.id, '#332219')}
          </>
        ) : p.kind === 'diode' ? (
          <>
            <rect x="-3.6" y="-1.35" width="7.2" height="2.7" rx=".47" fill="#23272b" />
            <path d="M2.45 -1.35v2.7" stroke="#dddcc3" strokeWidth=".86" />
            <g transform="translate(-.8 0)">{label(p.id, '#fff')}</g>
          </>
        ) : led ? (
          <>
            {light > 0 && <circle r="5.2" fill={colour} opacity={light * 0.32} />}
            <circle
              r="3.05"
              fill={`color-mix(in srgb,${colour} ${rgb ? 100 : 45 + light * 55}%,#161d20)`}
              stroke="#34393a"
              strokeWidth=".4"
            />
            <circle cy="-.76" cx="-.68" r="1.2" fill="#fff" opacity={0.17 + 0.76 * light} />
            {!rgb && <path d="M2.1 -1.85v3.7" stroke="#f7ddbc" strokeWidth=".48" />}
          </>
        ) : p.kind === 'button' ? (
          <>
            <rect
              x="-4.15"
              y="-4.15"
              width="8.3"
              height="8.3"
              rx=".75"
              fill="#b7c3be"
              stroke="#333d3d"
              strokeWidth=".52"
            />
            <circle r="3.18" fill="#151e23" />
            <circle r="2.55" fill={frame.inputs[p.id] ? '#157a6e' : '#434e52'} />
            {label(p.id, '#fff')}
          </>
        ) : p.kind === 'pot' ? (
          <>
            <rect x="-5.2" y="-4.9" width="10.4" height="9.8" rx="1" fill="#226eb3" />
            <circle r="4.4" fill="#233137" />
            <circle r="3.65" fill="#ecebdc" />
            <path
              d="M0 -3.26V.5"
              stroke="#ae3217"
              strokeWidth=".92"
              transform={`rotate(${(setting(p, frame) - 50) * 2.7})`}
            />
          </>
        ) : p.kind === 'ldr' ? (
          <>
            <circle r="3" fill="#ffce8c" stroke="#9a5329" strokeWidth=".4" />
            <path
              d="M-1.9 1.42v-2.84h.95v2.84H0v-2.84h.95v2.84h.95v-2.84"
              stroke="#a94124"
              strokeWidth=".49"
              fill="none"
            />
          </>
        ) : (
          <>
            <circle
              r="3.02"
              fill={p.kind === 'ntc' ? '#1f60ab' : '#1c3948'}
              stroke="#394646"
              strokeWidth=".36"
            />
            {p.kind === 'capacitor' && <circle r="2.28" fill="#c7d1d0" />}
            {label(p.kind === 'ntc' ? 'NTC' : p.id, p.kind === 'ntc' ? '#fff' : '#132c3a')}
          </>
        )}
      </g>
    </g>
  )
}
