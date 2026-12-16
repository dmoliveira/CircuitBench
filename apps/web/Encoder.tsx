import { RotateCcw, RotateCw } from 'lucide-react'
import type { Frame } from '../../packages/runtime'
import { centre } from '../../packages/scene/geometry'
import { face, type Projection } from '../../packages/scene/view'
import type { Circuit, Part, Topology } from '../../packages/topology'
import { contacts, positions } from '../../packages/topology/encoder'
import { setting } from './LiveControl'
import type { Point2 } from './manipulation'

export type Turn = (id: string, quarters: number) => void

// A drag starting near the shaft centre has no well-defined angle. Use the
// first deliberate axis there. Otherwise follow the rim in its own plane.
export function spin(part: Part, t: Topology, view: Projection, start: Point2) {
  const [x, y, z] = centre(part, t.holes)
  function bearing(p: Point2) {
    const tip = view.ground(p.x, p.y, z)
    if (!tip || Math.hypot(tip[0] - x, tip[1] - y) < 1.55) return
    return Math.atan2(tip[1] - y, tip[0] - x)
  }
  let angle = bearing(start)
  const circular = angle !== undefined
  let horizontal: boolean | undefined
  let travel = 0
  return {
    id: part.id,
    move(p: Point2, last: Point2) {
      if (circular) {
        const next = bearing(p)
        if (next !== undefined && angle !== undefined) {
          const diff = next - angle
          travel += (Math.atan2(Math.sin(diff), Math.cos(diff)) * 12) / Math.PI
        }
        angle = next
      } else {
        const dx = p.x - last.x,
          dy = p.y - last.y
        horizontal ??= Math.abs(dx) > Math.abs(dy)
        travel += (horizontal ? dx : -dy) / 22
      }
      const clicks = Math.trunc(travel)
      travel -= clicks
      return clicks * 4
    },
  }
}

type Control = { part: Part; frame: Frame; turn: Turn }
export function Rotor({
  part,
  frame,
  turn,
  holes,
  projection,
  fallback,
  enabled,
  powered,
}: Control & {
  holes: Topology['holes']
  projection: Projection
  fallback: boolean
  enabled: boolean
  powered: boolean
}) {
  const a = holes[part.pins[0]],
    b = holes[part.pins[1]]
  const base = Math.atan2(b.y - a.y, b.x - a.x)
  const pos = setting(part, frame)
  return (
    <g transform={face(projection, centre(part, holes), base)}>
      {fallback && (
        <g pointerEvents="none">
          <rect
            x="-6.48"
            y="-6.15"
            width="12.96"
            height="12.3"
            rx=".9"
            fill="#9caaaa"
            stroke="#24353a"
            strokeWidth=".35"
          />
          <circle cx="-5.28" cy="4.9" r=".73" fill="#ffc757" stroke="#57421b" strokeWidth=".28" />
          <circle r="5.5" fill="#354751" stroke="#ced4cb" strokeWidth=".55" />
          <circle r="4.3" fill="#17232b" stroke="#809094" strokeWidth=".35" />
          <path
            d="M0 -1v-3"
            transform={`rotate(${(360 * pos) / positions})`}
            stroke="#ffb330"
            strokeWidth=".9"
          />
        </g>
      )}
      {enabled && (
        <circle
          data-id={part.id}
          data-spin={powered ? '' : undefined}
          className={`controlFace rotor ${powered ? 'spinFace' : 'grab'}`}
          vectorEffect="non-scaling-stroke"
          r={Math.max(4.45, 9 / projection.scale)}
          tabIndex={0}
          role="button"
          aria-label={`${part.id} rotary knob. Arrows turn, Shift plus arrows move one phase.`}
          onKeyDown={(e) => {
            const direction = ['ArrowRight', 'ArrowUp', 'Enter', ' '].includes(e.key)
              ? 1
              : ['ArrowLeft', 'ArrowDown'].includes(e.key)
                ? -1
                : 0
            if (!direction) return
            e.stopPropagation()
            e.preventDefault()
            turn(part.id, direction * (e.shiftKey ? 1 : 4))
          }}
        />
      )}
    </g>
  )
}

export function Clicks({ part, turn, frame }: Pick<Control, 'part' | 'turn'> & { frame?: Frame }) {
  return (
    <div className="turnPad" role="group" aria-label={`${part.id} turns`}>
      <button
        title="Counterclockwise"
        aria-label={`${part.id} CCW one click`}
        onClick={() => turn(part.id, -4)}
      >
        <RotateCcw /> CCW
      </button>
      {frame && (
        <span>
          {!frame.cycle && 'Off · '}
          {(setting(part, frame) * 360) / positions}°
        </span>
      )}
      <button title="Clockwise" aria-label={`${part.id} CW one click`} onClick={() => turn(part.id, 4)}>
        CW <RotateCw />
      </button>
    </div>
  )
}

export type EncoderControls = { turn: Turn; chatter: boolean; changeChatter: (on: boolean) => void }
export function EncoderPad({ part, frame, turn, chatter, changeChatter }: Control & EncoderControls) {
  const pos = setting(part, frame)
  const closed = contacts(pos)
  return (
    <div className="encoderPad">
      <div className="encoderFace">
        <svg viewBox="-30 -30 60 60" aria-hidden="true">
          <circle r="29" fill="#151e21" />
          {Array.from({ length: 24 }, (_, i) => (
            <path
              key={i}
              transform={`rotate(${i * 15})`}
              d={i % 6 ? 'M0 -27v3' : 'M0 -28v5'}
              stroke={i % 6 ? '#738389' : '#ffbe59'}
              strokeWidth="1.7"
            />
          ))}
          <circle r="20" fill="#304046" stroke="#839293" />
          <path
            d="M0 -18v11"
            transform={`rotate(${(360 * pos) / positions})`}
            stroke="#ffbb51"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
        <div>
          <div>
            {part.id} · {(pos * 360) / positions}°
          </div>
          <div className="brushes">
            {['A', 'B'].map((label, i) => (
              <span key={label} className={closed & (1 << i) ? 'closed' : ''}>
                {label} {closed & (1 << i) ? 'closed' : 'open'}
              </span>
            ))}
          </div>
        </div>
      </div>
      <Clicks part={part} turn={turn} />
      <div className="phaseButtons">
        <button aria-label={`${part.id} CCW one phase`} onClick={() => turn(part.id, -1)}>
          −¼
        </button>
        <label>
          <input type="checkbox" checked={chatter} onChange={(e) => changeChatter(e.target.checked)} />{' '}
          Bounce
        </label>
        <button aria-label={`${part.id} CW one phase`} onClick={() => turn(part.id, 1)}>
          +¼
        </button>
      </div>
      <p>
        {!frame.cycle
          ? 'Power off · set the starting angle, or step 1 ms to measure.'
          : frame.paused
            ? 'Paused · one click steps 20 ms. A quarter steps 8 ms.'
            : 'Drag the knob to turn. Four phases make one click.'}
      </p>
    </div>
  )
}

// Exchange only the header plugs of the original two signal wires.
export function swapPhases(c: Circuit, p: Part) {
  if (c.board !== 'uno' || p.id !== 'ENC1' || p.pins.join(',') !== 'e8,e10,e12') return
  const a = c.wires.find((w) => w.id === 'W1' && w.pins[1] === 'a8')
  const b = c.wires.find((w) => w.id === 'W2' && w.pins[1] === 'a12')
  if (!a || !b || [a.pins[0], b.pins[0]].sort().join(',') !== 'D2,D3') return
  return {
    ...c,
    wires: c.wires.map((w) =>
      w === a || w === b ? { ...w, pins: [w === a ? b.pins[0] : a.pins[0], w.pins[1]] } : w,
    ),
  }
}
