import type { Frame } from '../../packages/runtime/frame'
import { profiles, type Circuit, type Topology } from '../../packages/topology'
import { lampPath } from '../../packages/lessons/button'

// This is the starter's two-branch drawing. Show the live contact and lamp
// only when these are the actual connections, even after a move or Undo.
export function LampPath({ c, t, f }: { c: Circuit; t: Topology; f: Frame }) {
  const matches = lampPath(c, t)
  const { input, output, logic } = profiles[c.board]
  const live = matches && !!f.cycle && !f.error
  const closed = live && !!f.inputs[matches.sw.id]
  const lit = live && f.reading.amps[matches.led.id] > 1e-6
  const pull = !matches || (live && f.drive[input] === 'pull')
  const kind = matches ? 'Lamp path' : 'Example path'
  return (
    <svg
      className="lampPath"
      viewBox="0 0 228 87"
      role="img"
      aria-label={`${kind}: ${input} through the pushbutton to ground.${pull ? ` Internal pull-up from ${input} to ${logic} V.` : ''} ${output} through the resistor and LED to ground.${live ? ` Button ${closed ? 'closed' : 'open'}, LED ${lit ? 'lit' : 'dark'}.` : ''}`}
    >
      {pull && (
        <g fill="#36514a" stroke="#36514a">
          <path
            d="M37 30V8h8l4-5 6 10 6-10 6 10 6-10 6 10 4-5h7"
            fill="none"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="37" cy="30" r="2.4" />
          <text x="95" y="12" stroke="none">
            {logic}V
          </text>
        </g>
      )}
      {!matches && (
        <text x="224" y="12" textAnchor="end" fill="#8c4820">
          Example
        </text>
      )}
      <g transform="translate(0 13)">
        <g strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path
            stroke={closed ? '#09705b' : '#4a5d60'}
            d="M26 17H86M118 17H190v4M183 21h14m-11 4h8m-6 4h4"
          />
          <path stroke="#4a5d60" d={closed ? 'M86 17H118' : 'M86 17L115 4'} />
          {[86, 118].map((x) => (
            <circle key={x} cx={x} cy="17" r="3" fill="#f5edd7" stroke="#4a5d60" />
          ))}
          <path
            stroke={lit ? '#a44123' : '#4a5d60'}
            d="M26 50H45l4-6 6 12 6-12 6 12 6-12 6 12 4-6H190v4M183 54h14m-11 4h8m-6 4h4"
          />
          <path stroke="#80301c" fill={lit ? '#f64b2b' : '#e7cdac'} d="M120 42l15 8-15 8zM135 41v18" />
          <path stroke={lit ? '#d33217' : '#804b39'} d="M132 38l7-7m-4 0h4v4m1 6 7-7m-4 0h4v4" />
        </g>
        <g fill="#302e25">
          <text x="0" y="21">
            {input}
          </text>
          <text x="0" y="54">
            {output}
          </text>
          <text x="201" y="21">
            GND
          </text>
          <text x="201" y="54">
            GND
          </text>
          <text x="102" y="33" textAnchor="middle">
            {matches && matches.sw.id.length < 6 ? matches.sw.id : 'SW'}
          </text>
          <text x="64" y="70" textAnchor="middle">
            {matches && matches.resistor.id.length < 6 ? matches.resistor.id : 'R'}
          </text>
          <text x="128" y="70" textAnchor="middle">
            {matches && matches.led.id.length < 6 ? matches.led.id : 'LED'}
          </text>
        </g>
      </g>
    </svg>
  )
}
