import { pitch, type Topology } from '../../packages/topology'
import type { Preview } from './manipulation'

// A top-down detail of the actual sockets, independent of finger size or view angle.
export default function PlacementLens({
  drag,
  t,
  colour,
}: {
  drag: Preview
  t: Topology
  colour: string
}) {
  const pins = drag.pins.map((id) => t.holes[id])
  const xs = pins.map((s) => s.x),
    ys = pins.map((s) => s.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const scale = Math.min(
    19 / pitch,
    180 / (Math.max(...xs) - Math.min(...xs)),
    67 / (Math.max(...ys) - Math.min(...ys)),
  )
  const gap = scale * pitch
  const owner = drag.pose.pickup?.part.id ?? drag.pose.plug?.id
  return (
    <svg className="placementLens" viewBox="0 0 220 92" aria-label="Magnified socket positions">
      {Object.values(t.holes).map((s) => {
        const x = 110 + (s.x - cx) * scale,
          y = 46 + (s.y - cy) * scale
        if (s.header !== pins[0].header || x < 4 || x > 216 || y < 4 || y > 88) return null
        const i = drag.pins.indexOf(s.id)
        const busy = t.used.has(s.id) && t.used.get(s.id) !== owner
        const connected = pins.some((p) => p.strip === s.strip)
        return (
          <g key={s.id} transform={`translate(${x} ${y})`}>
            <rect
              x={-gap * 0.3}
              y={-gap * 0.3}
              width={gap * 0.6}
              height={gap * 0.6}
              rx="2"
              fill={busy ? '#a0523c' : '#202b2d'}
              stroke={connected ? '#147665' : '#aca895'}
              strokeWidth={connected ? 2 : 1}
            />
            {i >= 0 && <circle r={gap * 0.46} stroke="#162225" strokeWidth="1.6" fill={colour} />}
            {(busy || i >= 0) && (
              <text
                y=".35em"
                textAnchor="middle"
                fill={i >= 0 ? '#112123' : '#fff'}
                fontSize={gap * 0.68}
                fontWeight={700}
              >
                {busy ? '×' : pins.length === 8 ? i + 1 : (drag.labels?.[i]?.slice(-1) ?? '•')}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
