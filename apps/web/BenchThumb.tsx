import { memo } from 'react'
import { centre, route } from '../../packages/scene/geometry'
import type { Preview } from '../../packages/schema/library'
import { sockets } from '../../packages/topology'

// Use the same socket map and automatic jumper routes as the main bench.
// Normalise board positions so a wide layout still fits at library scale.
export const BenchThumb = memo(function BenchThumb({ preview }: { preview: Preview }) {
  const { board, wires, parts } = preview
  const holes = sockets[board]
  return (
    <svg className="benchThumb" viewBox="-92 -47 188 94" aria-hidden="true">
      {board === 'uno' ? (
        <g>
          <rect x="-80" y="-27" width="69" height="54" rx="4" fill="#1599a5" />
          <path d="M-62 -23h47M-53 23h39" stroke="#132d36" strokeWidth="6" />
          <path d="M-85 -14h15" stroke="#d3d9dc" strokeWidth="13" />
          <path d="M-55 9h33M-81 15h12" stroke="#1a2932" strokeWidth="10" />
        </g>
      ) : (
        <g>
          <rect x="-59" y="-22" width="29" height="46" rx="2" fill="#394773" />
          <path d="M-56 -17v37M-33 -17v37" stroke="#a7b6db" strokeWidth="4" strokeDasharray="3 2" />
          <path d="M-52 -7h15M-50 22h11" stroke="#bcc3c8" strokeWidth="14" />
        </g>
      )}
      <rect x="3" y="-28" width="86" height="56" rx="3" fill="#e0e0d7" />
      <path d="M6 -23h80M6 23h80" stroke="#c16a59" strokeWidth="2" />
      <path d="M6 0h80" stroke="#9fa9a8" strokeWidth="4" />
      <path d="M9 -11h75M9 11h75" stroke="#aeb3ac" strokeWidth="12" strokeDasharray="2 3" />
      {wires.map(({ id, pins, colour }) => (
        <polyline
          key={id}
          points={route({ id, pins, colour }, { holes })
            .map(([x, y]) => `${x},${y}`)
            .join(' ')}
          stroke={colour}
          strokeWidth="3.6"
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
      {parts.map((part, i) => {
        const [x, y] = centre(part, holes)
        const [a, b] = part.pins.map((id) => holes[id])
        if (part.kind === 'resistor' || part.kind === 'diode')
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={part.kind === 'resistor' ? '#9e6337' : '#273843'}
              strokeWidth="5"
              strokeLinecap="round"
            />
          )
        if (part.kind === 'led' || part.kind === 'rgb')
          return <circle key={i} cx={x} cy={y} r="5" fill="#ed4034" />
        const size = part.pins.length > 4 ? 15 : 10
        return (
          <rect
            key={i}
            x={x - size / 2}
            y={y - size / 2}
            width={size}
            height={size}
            rx={part.pins.length === 3 ? 5 : 2}
            fill={part.kind === 'pot' ? '#26709d' : '#20303b'}
          />
        )
      })}
    </svg>
  )
})
