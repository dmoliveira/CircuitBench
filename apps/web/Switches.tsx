import type { Frame } from '../../packages/runtime'
import { switchDeck, type Point } from '../../packages/scene/geometry'
import { face, type Projection } from '../../packages/scene/view'
import type { Part, Topology } from '../../packages/topology'
import { setting } from './LiveControl'

export type Contact = (id: string, bit: number, closed?: boolean) => void
export const latched = (p: Part) => p.kind === 'dip' || p.kind === 'toggle'
export const contactName = (p: Part, i: number) => (p.kind === 'dip' ? `${p.id}.${i + 1}` : p.id)

// Project the two ends of the travel, rather than assuming that up on
// screen is ON. This also works on a rotated part in a low-angle view.
export function flick(p: Part, index: number, t: Topology, projection: Projection) {
  const { at, lanes } = switchDeck(p, t.holes)
  const z = p.kind === 'dip' ? 10.8 : 14.15
  const a = projection.xy(at(-2, lanes[index], z))
  const b = projection.xy(at(2, lanes[index], z))
  const x = b.x - a.x,
    y = b.y - a.y
  return {
    id: p.id,
    bit: 1 << index,
    name: contactName(p, index),
    position(dx: number, dy: number) {
      const along = (dx * x + dy * y) / Math.max(1, Math.hypot(x, y))
      return Math.abs(along) >= 3 && Math.abs(along) >= Math.hypot(dx, dy) * 0.5 ? along > 0 : undefined
    },
  }
}

type Props = { frame: Frame; contact: Contact }
export function SwitchTargets({
  p,
  frame,
  holes,
  projection,
  contact,
  fallback,
  enabled,
}: Props & {
  p: Part
  holes: Topology['holes']
  projection: Projection
  fallback: boolean
  enabled: boolean
}) {
  const { at, lanes, angle } = switchDeck(p, holes)
  const dip = p.kind === 'dip'
  const value = setting(p, frame)
  const z = dip ? 10.8 : 14.15
  const rect = (x: number, y: number, dx: number, dy: number) =>
    [at(x - dx, y - dy, z), at(x + dx, y - dy, z), at(x + dx, y + dy, z), at(x - dx, y + dy, z)]
      .map((v: Point) => {
        const q = projection.xy(v)
        return `${q.x},${q.y}`
      })
      .join(' ')
  return (
    <>
      {fallback && (
        <>
          <polygon
            fill={dip ? '#bc382a' : '#56616d'}
            points={rect(0, 0, 5, dip ? 5 : 3)}
            data-id={p.id}
            className="grab"
          />
          <g
            pointerEvents="none"
            fontWeight="700"
            fill="#fff"
            textAnchor="middle"
            fontSize="1.78"
            transform={face(projection, at(0, 0, z), Math.PI / 2 - angle)}
          >
            <text y="-3.53">{dip ? 'ON' : 'I'}</text>
            {lanes.map((lane, i) => (
              <text key={i} x={lane} y="4.69">
                {dip ? i + 1 : 'O'}
              </text>
            ))}
          </g>
        </>
      )}
      {lanes.map((lane, i) => {
        const bit = 1 << i
        const on = !!(value & bit)
        return (
          <g key={i}>
            {fallback && (
              <g pointerEvents="none">
                <polygon fill="#19242c" points={rect(0, lane, 3.12, 1.7)} />
                <polygon
                  fill={on ? '#76f5ba' : '#fff8dd'}
                  points={rect(on ? 1.51 : -1.51, lane, 1.22, 1.35)}
                />
              </g>
            )}
            {enabled && (
              <polygon
                points={rect(0, lane, dip ? 3.3 : 4.1, dip ? 2.12 : 2.4)}
                data-id={p.id}
                data-contact={i}
                tabIndex={0}
                role="switch"
                aria-checked={on}
                aria-label={`${p.id} ${dip ? `switch ${i + 1}` : 'toggle'} on bench`}
                className="controlFace switchFace"
                onKeyDown={(e) => {
                  if (e.key !== ' ' && e.key !== 'Enter') return
                  e.preventDefault()
                  if (!e.repeat) contact(p.id, bit)
                }}
              />
            )}
          </g>
        )
      })}
    </>
  )
}

// A second, fingertip-sized target for each small physical lever.
export function SwitchPad({ parts, frame, contact }: Props & { parts: Part[] }) {
  const switches = parts.filter(latched)
  if (!switches.length) return null
  return (
    <div className="switchPad" aria-label="Switch controls" role="group">
      {switches.flatMap((p) =>
        (p.kind === 'dip' ? [1, 2] : [1]).map((bit, i) => {
          const name = contactName(p, i)
          const on = Boolean(setting(p, frame) & bit)
          return (
            <button
              key={name}
              role="switch"
              aria-checked={on}
              aria-label={name}
              onClick={() => contact(p.id, bit)}
            >
              <span>{name}</span>
              <span>
                <i />
                {on ? 'Closed' : 'Open'}
              </span>
            </button>
          )
        }),
      )}
    </div>
  )
}
