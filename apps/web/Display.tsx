import { displayReading } from '../../packages/electrical/display'
import { lens } from '../../packages/scene/digit'
import type { Frame } from '../../packages/runtime'
import type { Circuit, Part, Topology } from '../../packages/topology'
import { digitDetent, segments7, displayPaths } from '../../packages/topology/digit'
import { setting } from './LiveControl'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'

// Only offer a shortcut to a uniquely identifiable series resistor and plug.
// After edits the part IDs, pin positions and drive nets can all be different.
export function segmentRoute(c: Circuit, t: Topology, part: Part, index: number) {
  const path = displayPaths(part)[index]
  const leg = part.kind === 'digitCA' ? path.to : path.from
  const near = t.net(leg)
  const candidates = c.parts.filter(
    (p) => p.kind === 'resistor' && p.pins.filter((k) => t.net(k) === near).length === 1,
  )
  const limit = candidates.length === 1 ? candidates[0] : undefined
  const other = limit?.pins.find((k) => t.net(k) !== near)
  const plugs = other
    ? c.wires.filter((w) => w.pins.some((k) => t.holes[k].strip === t.holes[other].strip))
    : []
  const jumper = plugs.length === 1 ? plugs[0] : undefined
  return { path, leg, limit, jumper }
}

// A lab-specific reroute, shown only for the original common and sense
// connections. Never replace a student's custom network or an occupied plug.
export function commonMove(c: Circuit, t: Topology, part: Part) {
  if (c.board !== 'uno' || part.id !== 'DIS1' || part.pins[2] !== 'g16' || part.pins[7] !== 'd16') return
  const ca = part.kind === 'digitCA'
  const wire = c.wires.find((w) => w.id === 'W9')
  const next = ca ? 'i2' : 'GND'
  if (
    !wire ||
    wire.pins[0] !== (ca ? 'GND' : 'i2') ||
    wire.pins[1] !== 'a16' ||
    t.used.has(next) ||
    t.net('i2') !== t.net('5V')
  )
    return
  const clips = ['a16', 'f16']
  const leads = [...t.used.keys()].filter((k) => clips.includes(t.holes[k].strip))
  if (leads.length !== 4 || !c.wires.some((w) => w.pins.join(',') === 'A5,j16')) return
  const pins = [next, 'a16']
  const bends = ca
    ? [
        [5, 8],
        [5, -23],
        [22, -37],
        [40, -32],
      ]
    : [
        [-43, -41],
        [27, -41],
        [45, -26],
      ]
  const colour = ca ? '#ed473e' : '#414b58'
  return {
    label: `Move W9 to ${ca ? 'i2 · 5 V' : 'GND'}`,
    circuit: { ...c, wires: c.wires.map((w) => (w === wire ? { ...wire, pins, bends, colour } : w)) },
  }
}

const barLocations = [
  [48, 12],
  [74, 31],
  [70, 68],
  [44, 88],
  [20, 68],
  [23, 31],
  [48, 49.5],
  [86, 88],
]
export function SegmentMap({
  part,
  frame,
  c,
  t,
  select,
}: {
  part: Part
  frame: Frame
  c: Circuit
  t: Topology
  select: (id: string) => void
}) {
  const [index, choose] = useState(6)
  const { path, leg, limit, jumper } = segmentRoute(c, t, part, index)
  const { active } = displayReading(part, frame.reading)
  const volts = frame.reading.volts[leg]
  const amps = frame.reading.amps[path.id]
  return (
    <div className="segmentMap">
      <div role="group" aria-label="Trace a display segment" className="barMap">
        <svg viewBox="-6.2 -7.9 12.4 15.8" aria-hidden="true">
          {lens.map((bar, i) => (
            <polygon
              key={i}
              points={bar.map((pair) => pair.join(',')).join(' ')}
              fill={active.includes(segments7[i]) ? '#ff563a' : '#4e3735'}
              stroke={index === i ? '#ffc564' : 'none'}
              strokeWidth=".19"
            />
          ))}
        </svg>
        {barLocations.map(([x, y], i) => (
          <button
            key={i}
            aria-label={`Trace segment ${segments7[i]}`}
            aria-pressed={index === i}
            onClick={() => choose(i)}
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            {segments7[i]}
          </button>
        ))}
      </div>
      <div className="pathDetail">
        <strong>
          {path.label} · Pin {part.pins.indexOf(leg) + 1}
        </strong>
        <span>{amps == null ? 'Off' : `${(1000 * amps).toFixed(3)} mA`}</span>
        <button onClick={() => select(leg)}>
          {leg} · {!frame.cycle ? 'Off' : volts == null ? 'Floating' : `${volts.toFixed(3)} V`}
        </button>
        {limit && <button onClick={() => select(limit.id)}>Inspect {limit.id}</button>}
        {jumper && <button onClick={() => select(jumper.id)}>Inspect {jumper.id}</button>}
      </div>
    </div>
  )
}

export function DisplayFace({ part, frame }: { part: Part; frame: Frame }) {
  const { active, name } = displayReading(part, frame.reading)
  return (
    <span className="displayFace">
      <svg viewBox="-6.2 -7.9 12.4 15.8" aria-hidden="true">
        {lens.map((bar, i) => (
          <polygon
            key={i}
            points={bar.map((pair) => pair.join(',')).join(' ')}
            fill={active.includes(segments7[i]) ? '#ff563a' : '#492c2a'}
          />
        ))}
      </svg>
      <span>
        {part.id} · {part.kind === 'digitCA' ? 'Common anode' : 'Common cathode'}
        <strong>{frame.cycle ? `Measured ${name}` : 'Power off'}</strong>
      </span>
    </span>
  )
}

export function DisplayGuide({
  part,
  frame,
  dial,
  wire,
  set,
  select,
}: {
  part: Part
  frame: Frame
  dial?: Part
  wire?: string
  set: (id: string, value: number) => void
  select: (id: string) => void
}) {
  const percent = dial && setting(dial, frame)
  return (
    <div className="displayGuide">
      <button className="kv" onClick={() => select(part.id)}>
        <DisplayFace part={part} frame={frame} />
        <ChevronRight />
      </button>
      {dial && percent != null && (
        <>
          <button className="kv" onClick={() => select(dial.id)}>
            {dial.id} · Dial presets
            <strong>
              {percent}% <ChevronRight />
            </strong>
          </button>
          <div className="detents" role="group" aria-label="Hex dial presets">
            {Array.from({ length: 16 }, (_, n) => {
              const hex = n.toString(16).toUpperCase()
              const target = digitDetent(n)
              return (
                <button
                  key={n}
                  aria-label={`Dial ${hex} · ${target}%`}
                  title={`Set ${dial.id} to ${target}%`}
                  aria-pressed={Math.min(15, Math.floor((16 * percent) / 100)) === n}
                  onClick={() => set(dial.id, target)}
                >
                  {hex}
                </button>
              )
            })}
          </div>
        </>
      )}
      {wire && (
        <button className="kv" onClick={() => select(wire)}>
          Inspect {wire}
          <strong>
            Middle bar g <ChevronRight />
          </strong>
        </button>
      )}
    </div>
  )
}
