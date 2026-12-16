import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Topology } from '../../packages/topology'

// This is the starter's two-branch drawing. Show the live contact and lamp
// only when these are the actual connections, even after a move or Undo.
export function LampPath({ c, t, f }: { c: Circuit; t: Topology; f: Frame }) {
  const sw = c.parts.find((p) => p.kind === 'button')
  const led = c.parts.find((p) => p.kind === 'led')
  const r = c.parts.find((p) => p.kind === 'resistor')
  const same = (a: string, b: string) => t.net(a) === t.net(b)
  const matches =
    sw &&
    led &&
    r &&
    c.parts.length === 3 &&
    c.wires.length === 4 &&
    new Set(['D8', 'D2', 'GND', led.pins[0]].map(t.net)).size === 4 &&
    [0, 2].some((i) => same(sw.pins[i], 'D2') && same(sw.pins[2 - i], 'GND')) &&
    [0, 1].some((i) => same(r.pins[i], 'D8') && same(r.pins[1 - i], led.pins[0])) &&
    same(led.pins[1], 'GND')
  const live = matches && !!f.cycle && !f.error
  const closed = live && !!f.inputs[sw.id]
  const lit = live && f.reading.amps[led.id] > 1e-6
  const pull = !matches || (live && f.drive.D2 === 'pull')
  const kind = matches ? 'Lamp path' : 'Example path'
  return (
    <svg
      className="lampPath"
      viewBox="0 0 228 87"
      role="img"
      aria-label={`${kind}: D2 through the pushbutton to ground.${pull ? ' Internal pull-up from D2 to 5 V.' : ''} D8 through the resistor and LED to ground.${live ? ` Button ${closed ? 'closed' : 'open'}, LED ${lit ? 'lit' : 'dark'}.` : ''}`}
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
            5V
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
            d="M23 17H86M118 17H190v4M183 21h14m-11 4h8m-6 4h4"
          />
          <path stroke="#4a5d60" d={closed ? 'M86 17H118' : 'M86 17L115 4'} />
          {[86, 118].map((x) => (
            <circle key={x} cx={x} cy="17" r="3" fill="#f5edd7" stroke="#4a5d60" />
          ))}
          <path
            stroke={lit ? '#a44123' : '#4a5d60'}
            d="M23 50H45l4-6 6 12 6-12 6 12 6-12 6 12 4-6H190v4M183 54h14m-11 4h8m-6 4h4"
          />
          <path stroke="#80301c" fill={lit ? '#f64b2b' : '#e7cdac'} d="M120 42l15 8-15 8zM135 41v18" />
          <path stroke={lit ? '#d33217' : '#804b39'} d="M132 38l7-7m-4 0h4v4m1 6 7-7m-4 0h4v4" />
        </g>
        <g fill="#302e25">
          <text x="0" y="21">
            D2
          </text>
          <text x="0" y="54">
            D8
          </text>
          <text x="201" y="21">
            GND
          </text>
          <text x="201" y="54">
            GND
          </text>
          <text x="102" y="33" textAnchor="middle">
            {matches && sw.id.length < 6 ? sw.id : 'SW'}
          </text>
          <text x="64" y="70" textAnchor="middle">
            {matches && r.id.length < 6 ? r.id : 'R'}
          </text>
          <text x="128" y="70" textAnchor="middle">
            {matches && led.id.length < 6 ? led.id : 'LED'}
          </text>
        </g>
      </g>
    </svg>
  )
}
