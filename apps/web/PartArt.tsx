import type { Kind } from '../../packages/topology'
import { useId } from 'react'
import { lens } from '../../packages/scene/digit'
import { resistorCode } from '../../packages/scene/resistor'

// Original cutaway catalogue illustrations. Namespaced gradients also work in exported worksheets.
export default function PartArt({
  kind,
  value,
}: {
  kind: Kind | 'wire' | 'uno' | 'c3' | 'terminal'
  value?: number
}) {
  const id = useId().replaceAll(':', '')
  const fill = (key: string) => `url(#${id}${key})`
  const metal = fill('metal')
  return (
    <svg className={'art art-' + kind} viewBox="0 0 88 60" aria-hidden="true">
      <defs>
        {Object.entries({
          metal: ['#8d9796', '#f9ffff', '#9eaaaf', '#667276'],
          ceramic: ['#91704d', '#f9e3b2', '#e8c08a', '#865c3d'],
          red: ['#8c1008', '#ff2b13', '#ff4735', '#ac1009', '#6e110b'],
          blue: ['#0c334d', '#3585a9', '#154773', '#081e34'],
          grey: ['#151617', '#484c4e', '#252a2c', '#090d10'],
          knob: ['#898b8b', '#fff', '#b5bbba', '#686c6c'],
          multi: ['#dc322a', '#fea15e', '#7edced', '#5b89ed', '#392764'],
        }).map(([key, cs]) => (
          <linearGradient
            key={key}
            id={id + key}
            x2={['ceramic', 'metal'].includes(key) ? 0 : 1}
            y2={['ceramic', 'metal'].includes(key) ? 1 : 0}
          >
            {cs.map((c, i) => (
              <stop key={c} offset={i / (cs.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
        ))}
      </defs>
      {kind === 'terminal' ? (
        <g transform="rotate(-7 44 30)">
          <rect x="6" y="7" width="76" height="48" rx="5" fill="#263336" />
          <path d="M11 7h66q5 0 5 5v6H6v-6q0-5 5-5Z" fill="#536061" />
          <circle cx="13" cy="12.5" r="2" fill="#ffbd61" />
          <circle cx="20" cy="12.5" r="2" fill="#7ae5c1" />
          <text x="12" y="34" fontFamily="var(--mono)" fontSize="13" fill="#7ae5c1">
            &gt; héllo
          </text>
          {/* First h in 8N1: start, 00010110 (LSB first), stop. */}
          <path
            d="M12 39h3v6h24v-6h6v6h6v-6h12v6h6v-6h6"
            stroke="#ffbd61"
            strokeWidth="1.8"
            fill="none"
          />
        </g>
      ) : kind === 'wire' ? (
        <g fill="none" strokeLinecap="round">
          <path stroke="#a2b3b9" strokeWidth="2" d="M17 43l-6 9m58-20 7 7" />
          <path stroke="#de8520" strokeWidth="4.5" d="M20 39C31 10 59 4 68 30" />
          <path stroke="#ffca55" strokeWidth="2" d="M19 38C31 9 59 3 68 29" />
          <path stroke="#111316" strokeWidth="7" d="M17 44l5-9m43-10 6 9" />
          <path stroke="#626769" strokeWidth="1" d="M15 43l5-9m43-8 6 8" />
        </g>
      ) : kind === 'resistor' || kind === 'diode' ? (
        <g transform="rotate(-29 44 30)">
          <rect x="2" y="28.4" width="84" height="3" rx="1" fill={metal} />
          <path
            d="M22 24q0-5 7-4l6 2h18l6-2q7-1 7 4v12q0 5-7 4l-6-2H35l-6 2q-7 1-7-4Z"
            fill={fill(kind === 'resistor' ? 'ceramic' : 'grey')}
          />
          {kind === 'resistor' &&
            resistorCode(value ?? 1000)?.bands.map(({ ink }, i, bands) => (
              <rect
                key={i}
                x={(bands.length === 5 ? [27, 34, 40, 46, 56] : [28, 36, 43, 56])[i]}
                y={i === 0 || i === bands.length - 1 ? 20.5 : 22}
                width={4.1}
                height={i === 0 || i === bands.length - 1 ? 19 : 16}
                fill={ink}
              />
            ))}
          {kind === 'diode' && <rect x="54" y="21" height="18" width="5" fill={metal} />}
          <path stroke="#fffc" strokeWidth="1.4" opacity=".5" d="M24 24l7 .4 5 1.1h15l8-1.5h5" />
        </g>
      ) : kind === 'led' || kind === 'rgb' ? (
        <g transform="rotate(23 44 30)">
          {Array.from({ length: kind === 'rgb' ? 4 : 2 }, (_, i) => (
            <rect
              key={i}
              x={kind === 'rgb' ? 34 + i * 6 : 37 + i * 11}
              y="29"
              width="2.5"
              height={i === 0 ? 30 : 25}
              fill="#c0c7c8"
            />
          ))}
          <ellipse cx="44" cy="33" rx="15" ry="4" fill="#7c140a" />
          <path
            d="M31 30V17a13 13 0 0 1 26 0v13l2 1v3q-15 5-30 0v-3Z"
            fill={fill(kind === 'led' ? 'red' : 'multi')}
          />
          <path d="M35 24v-8q0-6 6-8" fill="none" stroke="#fffb" strokeWidth="3" strokeLinecap="round" />
          <path d="M30 31q15 3 28 0" stroke="#fff6" strokeWidth="1" fill="none" />
          <ellipse cx="48" cy="20" rx="6" ry="8" fill="#fff2" />
        </g>
      ) : kind === 'digit' || kind === 'digitCA' ? (
        <g transform="translate(44,30) rotate(-12) scale(2.82)">
          {[-5.08, -2.54, 0, 2.54, 5.08].map((x) => (
            <path key={x} d={`M${x} -9.3v18.6`} stroke={metal} strokeWidth=".8" />
          ))}
          <rect x="-6.25" y="-7.9" width="12.5" height="16.6" rx=".7" fill="#c8c5bb" />
          <rect x="-6.2" y="-7.9" width="12.4" height="15.8" rx=".65" fill={fill('grey')} />
          {lens.map((bar, i) => (
            <polygon
              key={i}
              points={bar.map((pair) => pair.join(',')).join(' ')}
              fill={i === 7 ? '#783f40' : '#ff4c31'}
            />
          ))}
        </g>
      ) : kind === 'cb8' || kind === 'cbt' ? (
        <g transform="rotate(-17 44 30)">
          {[23, 37, 51, 65].map((x) => (
            <path key={x} d={`M${x} 7v41l-2 5`} stroke={metal} strokeWidth="5" fill="none" />
          ))}
          <rect x="16" y="14" width="56" height="30" rx="4" fill="#0e1417" />
          <rect
            x="16"
            y="11"
            width="56"
            height="29"
            rx="3"
            fill={kind === 'cb8' ? '#394246' : '#196270'}
            stroke="#556266"
          />
          <path d="M16 21a4.5 4.5 0 0 1 0 9" fill="#111618" />
          <circle cx="23" cy="34" r="2.4" fill="#ffca74" />
          <text x="31" y="29.5" fontSize="14" fill="#e4e6df" fontFamily="var(--mono)">
            {kind === 'cb8' ? 'CB8' : 'CB-T'}
          </text>
        </g>
      ) : kind === 'encoder' ? (
        <g transform="rotate(-12 44 30)">
          {[28, 44, 60].map((x) => (
            <path key={x} d={`M${x} 39v15l-2 4`} fill="none" stroke={metal} strokeWidth="3" />
          ))}
          <rect x="20" y="25" width="48" height="22" rx="4" fill={fill('grey')} />
          <rect x="20" y="18" width="48" height="25" rx="4" fill={metal} />
          <circle cx="24" cy="39" r="2" fill="#dd982c" />
          <ellipse cx="44" cy="30" rx="18" ry="10" fill="#495257" />
          <path d="M28 14h32v13c0 11-32 11-32 0Z" fill={fill('grey')} />
          {[30, 34, 39, 44, 49, 54, 58].map((x, i) => (
            <path key={x} d={`M${x} ${21 - Math.abs(3 - i)}v12`} stroke="#131b20" strokeWidth="2" />
          ))}
          <ellipse cx="44" cy="14" rx="16" ry="9.5" fill="#2a373e" stroke={metal} strokeWidth="2" />
          <path d="M47 12l7-5" stroke="#ffb330" strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : kind === 'button' || kind === 'toggle' || kind === 'dip' ? (
        <g>
          <path
            d="M27 31v15l-4 6m13-17v12l-2 9m25-24 2 9 6 3m-19-3v11"
            fill="none"
            stroke="#b1bfc3"
            strokeWidth="3.2"
          />
          <path d="M21 24l28-10 19 9v17L40 51l-19-10Z" fill={kind === 'dip' ? '#972a21' : '#111517'} />
          <path d="M21 25l19 9v17l-19-10Z" fill={kind === 'dip' ? '#db3824' : '#34383a'} />
          <path d="M20 21l28-10 21 10v6L40 38l-20-10Z" fill="#727c81" />
          <path d="M20 21l28-10 21 10-29 11Z" fill={kind === 'dip' ? '#fa5340' : metal} />
          {kind === 'button' ? (
            <>
              {[
                [26, 21],
                [48, 14],
                [62, 21],
                [40, 29],
              ].map(([x, y]) => (
                <ellipse key={x} cx={x} cy={y} rx="2.7" ry="1.7" fill="#1c2123" />
              ))}
              <path d="M32 11q13-7 25 0v10c0 8-25 8-25 0Z" fill={fill('grey')} />
              <ellipse cx="44.5" cy="11" rx="12.5" ry="6.5" fill="#4b5051" stroke="#181b1e" />
            </>
          ) : kind === 'toggle' ? (
            <path d="M40 23 31 6q1-6 7-4l11 17q0 6-9 4" fill={metal} />
          ) : (
            <path d="m32 20 7 6m9-10 7 6" stroke="#fff" strokeWidth="6" />
          )}
        </g>
      ) : kind === 'capacitor' || kind === 'ntc' || kind === 'ldr' ? (
        <g transform="rotate(22 44 30)">
          <path d="M37 25v33m14-33v29" stroke="#bac4c4" strokeWidth="2.4" />
          {kind === 'capacitor' ? (
            <>
              <path d="M30 10h28v28c0 8-28 8-28 0Z" fill={fill('blue')} />
              <path d="M51 12v30" stroke="#9fbbc7" strokeWidth="5" />
              <ellipse cx="44" cy="10" rx="14" ry="6" fill={metal} />
              <path d="m37 8 14 4m-4-6-6 8" stroke="#64747a" />
              <text
                fontSize={Math.min(6.7, 30 / String(value ?? 1).length)}
                textAnchor="middle"
                x="41"
                y="27"
                fill="white"
              >
                {value ?? 1}
              </text>
              <text fontSize="5" textAnchor="middle" x="41" y="33" fill="white">
                µF
              </text>
            </>
          ) : (
            <>
              <circle
                cx="44"
                cy="23"
                r="17"
                fill={kind === 'ntc' ? fill('blue') : '#d6985b'}
                stroke={metal}
                strokeWidth="2"
              />
              {kind === 'ldr' && (
                <path d="M29 22h8V13h4v20h5V13h5v11h8" stroke="#82392b" strokeWidth="3" fill="none" />
              )}
            </>
          )}
        </g>
      ) : kind === 'pot' ? (
        <g>
          <path d="M35 35v21m11-21v22m11-23v19" stroke="#bbbcaa" strokeWidth="4" />
          <rect x="23" y="18" width="43" height="27" rx="5" fill="#2454ac" />
          <ellipse cx="44" cy="24" rx="21" ry="11" fill="#5792df" />
          <path d="M29 11h30v14c0 9-30 9-30 0Z" fill={fill('grey')} />
          <ellipse cx="44" cy="11" rx="15" ry="7.6" fill={metal} />
          <path d="m34 15 20-8" stroke="#424649" strokeWidth="3" />
        </g>
      ) : kind === 'c3' ? (
        <g transform="rotate(-12 44 30)">
          <rect x="17" y="8" width="55" height="44" rx="3" fill="#354580" />
          <path d="M20 12H69M20 48H69" stroke="#10161d" strokeWidth="5" />
          <path d="M20 12H69M20 48H69" stroke="#d5ba86" strokeDasharray="1.5 1.8" strokeWidth="2" />
          <rect x="12" y="23" width="15" height="14" rx="2" fill={metal} />
          <rect x="36" y="17" width="25" height="26" rx="2" fill={metal} />
          <text x="41" y="33" fontSize="10" fontWeight="700" fill="#1c2434">
            C3
          </text>
          <path d="M63 41v-9h6v-5h-6v-5h6v-5" stroke="#f3cb82" strokeWidth="1.5" fill="none" />
        </g>
      ) : (
        <g transform="rotate(-12 44 30)">
          <rect x="12" y="8" width="64" height="44" rx="4" fill="#0d8499" />
          <rect x="5" y="15" width="18" height="13" rx="2" fill={metal} />
          <path d="M31 12h38M31 48h38M12 40h14" stroke="#141b1f" strokeWidth="6" />
          <path d="M31 12h38M31 48h38" stroke="#baa271" strokeDasharray="2 2" />
          <path d="M34 36h33" stroke="#222427" strokeWidth="10" />
          <text x="42" y="26" fontSize="9" fill="white" fontWeight="700">
            UNO
          </text>
        </g>
      )}
    </svg>
  )
}
