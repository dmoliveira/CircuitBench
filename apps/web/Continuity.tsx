import { Cable } from 'lucide-react'
import { rows, sockets, type Topology } from '../../packages/topology'

type Pair = [string, string]
export type ContinuityTools = {
  powered: boolean
  active?: Pair
  test: (pins?: Pair) => void
  wire: (pins: Pair) => void
}

const rail: Pair = ['T+2', 'T+22']
const railColumns = Object.keys(sockets.uno)
  .filter((id) => id.startsWith('T+'))
  .map((id) => Number(id.slice(2)))
const comparisons: { label: string; pins: Pair }[] = [
  { label: 'One clip', pins: ['a10', 'e10'] },
  { label: 'Centre gap', pins: ['a10', 'f10'] },
  { label: 'Split rail', pins: rail },
]

// A breadboard clip is a physical object. A jumper can join two of them
// electrically, but it must not turn the picture into a single long clip.
export function ClipDiagram({ active }: Pick<ContinuityTools, 'active'>) {
  const split = active && rail.every((pin) => active.includes(pin))
  return (
    <svg
      className="clipDiagram"
      viewBox="0 0 230 54"
      role="img"
      aria-label={
        split
          ? 'Top positive rail: T+2 and T+22 are on opposite sides of the break after 15'
          : 'Column 10: one metal clip from a to e, a centre gap, then another clip from f to j'
      }
    >
      {[0, 129].map((x) => (
        <g key={x} transform={`translate(${x} 5)`}>
          <rect width="101" height="19" rx="6" fill={split ? '#c75b41' : '#b98a44'} stroke="#8f6028" />
          <path d="M4 4h93" stroke="#efd49a" strokeWidth="2" />
          <path d="M4 16h93" stroke="#986830" strokeWidth="2" />
        </g>
      ))}
      <path d="M115 2v26" stroke="#695c46" strokeDasharray="3 2" />
      <text x="115" y={split ? 50 : 40} textAnchor="middle" fill="#695c46">
        gap
      </text>
      {(split ? railColumns : [...rows]).map((row, i) => {
        const pin = split ? `T+${row}` : `${row}10`
        const x = split
          ? 6 + (Number(row) - 1) * 6.35 + (Number(row) > 15 ? 40 : 0)
          : 11 + i * 20 + (i < 5 ? 0 : 29)
        const tip = active?.indexOf(pin) ?? -1
        return (
          <g key={row} transform={`translate(${x} 14.5)`}>
            <rect
              width="9"
              height="9"
              x="-4.5"
              y="-4.5"
              rx="1.5"
              fill="#302d24"
              transform={split ? 'scale(.5)' : undefined}
            />
            {tip >= 0 && (
              <>
                <circle r="9" fill={tip ? '#253642' : '#b73427'} stroke="#fff4dc" strokeWidth="1.5" />
                <path d={tip ? 'M-4 0h8' : 'M-4 0h8M0-4v8'} stroke="#fff" strokeWidth="2" />
              </>
            )}
            {(!split || tip >= 0 || row === 15 || row === 16) && (
              <text y="25" textAnchor="middle" fill="#302d24">
                {row}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export function Continuity({
  t,
  tools: { powered, active, test, wire },
  compact,
}: {
  t: Topology
  tools: ContinuityTools
  compact?: boolean
}) {
  const selected = active && comparisons.find(({ pins }) => pins.every((pin) => active.includes(pin)))
  const pins = selected?.pins
  const joined = pins && t.net(pins[0]) === t.net(pins[1])
  const onRail = pins === rail
  // Only suggest bridging bare rails. On a custom bench either half could
  // already be wired to a supply or a component.
  const bare =
    pins && !joined && pins.every((pin) => t.groups[t.net(pin)].every((id) => !t.used.has(id)))
  const message = powered
    ? 'Power is on. Switch it off to measure resistance.'
    : !pins
      ? 'Pick two sockets to see where the metal runs.'
      : t.holes[pins[0]].strip === t.holes[pins[1]].strip
        ? 'All five holes from a10 to e10 touch one metal clip.'
        : joined
          ? `Your wiring joins the two ${onRail ? 'rail halves' : 'clips'} across the gap.`
          : onRail
            ? 'Both halves are red, but the metal breaks after 15.'
            : 'The centre gap separates a10–e10 from f10–j10.'
  return (
    <div className={'continuity' + (compact ? ' compactTests' : '')}>
      {!compact && (
        <>
          <div className="stepsLabel">Test by name</div>
          <p>Predict: zero ohms or open? Choose a pair to move both probes.</p>
        </>
      )}
      <div className="testPairs" role="group" aria-label="Continuity comparisons">
        {comparisons.map((item) => {
          const [from, to] = item.pins
          return (
            <button
              key={item.label}
              aria-label={`Probe ${from} to ${to} · ${item.label}`}
              aria-pressed={selected === item}
              disabled={powered}
              onClick={() => test(item.pins)}
            >
              <span>{item.label}</span>
              <b>
                {from} ↔ {to}
              </b>
            </button>
          )
        })}
      </div>
      <div className="clipHint">
        <p role="status">{message}</p>
        {powered ? (
          <button onClick={() => test()}>Power off & test</button>
        ) : onRail && bare ? (
          <button onClick={() => wire(rail)}>
            <Cable />
            Bridge by name
          </button>
        ) : null}
      </div>
      {!compact && (
        <p>
          {onRail && (bare || joined)
            ? 'Compare the two halves with and without a jumper. Try Undo and Redo.'
            : 'Open means no DC path. A jumper can connect separate clips.'}{' '}
          Log a reading to keep it in your notebook.
        </p>
      )}
    </div>
  )
}
