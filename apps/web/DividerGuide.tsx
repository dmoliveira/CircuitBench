import { useLayoutEffect, useMemo, useRef } from 'react'
import { freshConversion } from '../../packages/instruments/adc'
import {
  dividerPair,
  dividerPath,
  dividerReading,
  loadPart,
  type DividerReading,
  type DividerState,
} from '../../packages/lessons/divider'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Part, Topology } from '../../packages/topology'
import { dividerNote, loadEffect } from './divider'
import { format } from './multimeter'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './dividerGuide.css'

type Path = DividerReading['path']
export type DividerTools = ReadingTools &
  DividerState & {
    predict: (choice: string) => void
    measure: (branch?: Path['top']) => void
  }
type Props = DividerTools & { c: Circuit; t: Topology; f: Frame; edit: (c: Circuit) => void }

function resistance(value: number) {
  const scale = value >= 1e6 ? 1e6 : value >= 1e3 ? 1e3 : 1
  return `${Number((value / scale).toPrecision(4))} ${scale === 1e6 ? 'M' : scale === 1e3 ? 'k' : ''}Ω`
}

function Diagram({ top, bottom, load }: Path) {
  const label = (p: Part) => `${p.id} ${p.value} Ω`
  const circuit = `5 V through ${label(top.part)} to A0. ${label(bottom.part)}${load ? ` and ${label(load.part)} in parallel` : ''} from A0 to ground.`
  function resistor({ part }: Path['top'], x: number, y: number) {
    const ohms = resistance(part.value)
    return (
      <g transform={`translate(${x} ${y})`}>
        <rect x="-37" y="-10" width="74" height="20" rx="4" fill="#413727" stroke="#edb86c" />
        <text y="4" fill="#ffe0a8" fontSize={ohms.length > 8 ? 10 : 12}>
          {ohms}
        </text>
        <text y="-14" fill="#c2cecf">
          {part.id}
        </text>
      </g>
    )
  }
  return (
    <svg
      className="dividerCircuit"
      viewBox={`0 0 250 ${load ? 81 : 44}`}
      role="img"
      aria-label={circuit}
    >
      <title>{circuit}</title>
      <g fill="none" stroke="#a8baba" strokeWidth="2">
        <path d="M14 26H236" />
        {load && <path d="M121 26V65H236V26" />}
      </g>
      <circle cx="14" cy="26" r="4" fill="#ff9e93" />
      <circle cx="121" cy="26" r="4" fill="#79d2fd" />
      <circle cx="236" cy="26" r="4" fill="#d5dfdf" />
      <text x="14" y="12" fill="#ffb7ae">
        5 V
      </text>
      <text x="121" y="12" fill="#8bd9ff">
        A0
      </text>
      <text x="236" y="12" fill="#e1eeee">
        GND
      </text>
      {resistor(top, 67, 26)}
      {resistor(bottom, 178, 26)}
      {load && resistor(load, 178, 65)}
    </svg>
  )
}

function Readings({
  now,
  pair,
  measure,
}: {
  now: DividerReading
  pair: ReturnType<typeof dividerPair>
  measure: DividerTools['measure']
}) {
  const columns = [
    pair?.bare ?? (!now.path.load ? now : undefined),
    pair?.loaded ?? (now.path.load ? now : undefined),
  ]
  function row(label: string, key: 'volts' | 'top' | 'bottom' | 'load') {
    const voltage = key === 'volts'
    return (
      <tr>
        <th scope="row">{label}</th>
        {columns.map((reading, i) => {
          const value = reading?.[key]
          const display = value == null ? '—' : format(value, voltage ? 'V' : 'A')
          return (
            <td key={i}>
              {reading === now && value != null ? (
                <button
                  onClick={() => measure(voltage ? undefined : now.path[key])}
                  aria-label={`Measure ${label} · ${display}`}
                  title={voltage ? 'Probe A0 − GND' : `Measure ${label} towards ground`}
                >
                  {display}
                </button>
              ) : (
                display
              )}
            </td>
          )
        })}
      </tr>
    )
  }
  return (
    <table aria-label="Measured divider voltages and currents towards ground">
      <thead>
        <tr>
          <th scope="col">Load</th>
          {columns.map((reading, i) => (
            <th scope="col" key={i} title={reading && `Tick ${reading.tick}`}>
              {i ? 'With R3' : 'No R3'}
              <small>
                {reading === now ? 'Now' : reading ? 'Earlier' : 'Not yet'}
                {reading !== now &&
                  reading?.path.load &&
                  ` · ${resistance(reading.path.load.part.value)}`}
              </small>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {row('A0', 'volts')}
        {row('R1', 'top')}
        {row('R2', 'bottom')}
        {row('R3', 'load')}
      </tbody>
    </table>
  )
}

export default function DividerGuide({
  c,
  t,
  f,
  edit,
  before,
  prediction,
  predict,
  pending,
  stale,
  measure,
  log,
}: Props) {
  const path = useMemo(() => dividerPath(c, t), [c, t])
  const available = useMemo(() => (path && !path.load ? loadPart(c, t) : undefined), [c, t, path])
  const blocked = waiting(f, pending, stale)
  const now = blocked ? undefined : dividerReading({ c, t, f })
  const pair = now && dividerPair(now, before)
  const load = path?.load?.part
  const extra = pair?.loaded.path.load?.part ?? available
  const held = now && freshConversion(f, 'A0')
  const issue =
    blocked ??
    (!path
      ? 'Check the paths: 5 V → R1 → A0 → R2 → GND. Only R3 may bridge R2. Reconnect or Undo.'
      : f.cycle && !now
        ? 'Use A0 as a high-impedance input. Check the sketch and wiring.'
        : undefined)
  const half =
    now && (Math.abs(now.volts - 2.5) < 1e-9 ? 'Half' : now.volts < 2.5 ? 'Below half' : 'Above half')
  const change = useRef<HTMLButtonElement>(null)
  const preset = useRef<HTMLButtonElement>(null)
  // An acknowledged edit replaces the temporary "Updating" panel. Return
  // keyboard users to their control unless they have already moved on.
  const returnFocus = useRef<'load' | 'preset' | null>(null)
  useLayoutEffect(() => {
    if (pending || !returnFocus.current) return
    const target = returnFocus.current === 'preset' ? preset : change
    returnFocus.current = null
    if (document.activeElement === document.body) target.current?.focus()
  }, [pending, c])
  function changeLoad() {
    if (load) edit({ ...c, parts: c.parts.filter((p) => p !== load) })
    else if (extra) edit({ ...c, parts: [...c.parts, extra] })
  }
  function record() {
    if (pair)
      log(
        [dividerNote(pair.bare), dividerNote(pair.loaded), loadEffect(pair.bare, pair.loaded)].join(
          '\n',
        ),
      )
    else if (now) log(dividerNote(now))
  }
  return (
    <section className="dividerGuide readingGuide" aria-label="Compare divider loads">
      <div className="dividerOverview">
        {path && <Diagram {...path} />}
        {now && (
          <p role="status">
            {pair
              ? loadEffect(pair.bare, pair.loaded)
              : `${prediction ? `You chose: ${prediction}. ` : ''}Measured: ${half}.`}
          </p>
        )}
      </div>
      <div className="dividerData">
        {issue ? (
          <p role="status">{issue}</p>
        ) : !now ? (
          <>
            <p>Predict A0 relative to half of 5 V. Choose an answer to step the simulation.</p>
            <div className="dividerGuess" role="group" aria-label="Prediction for A0">
              {['Below half', 'Half', 'Above half'].map((label) => (
                <button
                  key={label}
                  onClick={(e) => {
                    returnFocus.current = e.detail === 0 ? 'load' : null
                    predict(label)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <Readings now={now} pair={pair} measure={measure} />
            <div className="dividerActions">
              <button
                ref={change}
                disabled={!load && !extra}
                onClick={(e) => {
                  returnFocus.current = e.detail === 0 ? 'load' : null
                  changeLoad()
                }}
                title={
                  load
                    ? `Remove ${load.value} Ω at ${load.pins.join(' → ')}`
                    : extra && `Fit ${extra.value} Ω at ${extra.pins.join(' → ')}`
                }
              >
                {load ? 'Remove R3' : 'Add R3'}
              </button>
              <ReadingLog
                key={load ? 'in' : 'out'}
                label={pair ? 'Log pair' : 'Log values'}
                title="Add measured voltages and branch currents to lab notes"
                changeTick={f.changeTick}
                record={record}
              />
            </div>
          </>
        )}
      </div>
      {now && (
        <>
          {!load && !extra && <p>Leave space for R3 between the A0 and ground clips.</p>}
          {load && (
            <div className="dividerLoads" role="group" aria-label="R3 presets">
              <b>R3</b>
              {[1000, 10000, 47000, 1e7].map((value) => (
                <button
                  key={value}
                  ref={value === load.value ? preset : undefined}
                  aria-pressed={value === load.value}
                  aria-disabled={value === load.value}
                  onClick={(e) => {
                    if (value === load.value) return
                    returnFocus.current = e.detail === 0 ? 'preset' : null
                    edit({ ...c, parts: c.parts.map((p) => (p === load ? { ...p, value } : p)) })
                  }}
                >
                  {resistance(value)}
                </button>
              ))}
            </div>
          )}
          <p>
            {held?.voltage != null
              ? `ADC hold: ${held.voltage.toFixed(6)} V → ${held.code} · tick ${held.cycle}`
              : f.paused
                ? 'Run for a new A0 sample.'
                : 'Waiting for an A0 sample…'}
          </p>
          <p>Tap a reading under Now to probe it. Changing R3 pauses the run.</p>
        </>
      )}
    </section>
  )
}
