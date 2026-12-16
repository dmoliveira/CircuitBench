import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  bridgeModel,
  bridgePath,
  bridgeReading,
  bridgeSeat,
  type BridgePath,
  type BridgeReading,
} from '../../packages/lessons/bridge'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Topology } from '../../packages/topology'
import { bridgeResult } from './bridge'
import type { ProbeAction } from './Diagnostics'
import { format, readMeter } from './multimeter'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './bridgeGuide.css'

export type BridgeTools = ReadingTools & { probe: ProbeAction; step: () => void }
type Props = BridgeTools & { c: Circuit; t: Topology; f: Frame; edit: (c: Circuit) => void }

function Explanation({ path, now }: { path: BridgePath; now: BridgeReading }) {
  const model = bridgeModel(path, now.closed)
  const flow =
    now.amps == null
      ? 'R5 is missing. There is no branch to measure.'
      : Math.abs(now.delta) < 1e-12
        ? 'R5 is connected, but with no voltage across it the current is zero.'
        : now.amps < 0
          ? 'The negative current means flow from A1 to A0, opposite the arrow.'
          : 'Current flows through R5 from A0 to A1, along the arrow.'
  return (
    <>
      <p>
        Both scales run from ground to 5 V. Subtract the two readings:
        <br />
        <b>
          {now.a.toFixed(6)} − {now.b.toFixed(6)} ≈ {format(now.delta, 'V')}
        </b>
      </p>
      <p>
        {now.closed
          ? 'S1 puts R6 and the closed contact in parallel with R4, pulling A1 lower.'
          : 'S1 is open. R1 and R2 form one divider, R3 and R4 the other.'}{' '}
        {flow}
      </p>
      <p>
        <b>Thévenin prediction</b> · Without R5, A0 − A1 is {format(model.open, 'V')}. Setting the ideal
        source to 0 V gives {format(model.series, 'Ω')} between those points. The power-off meter
        disconnects the source instead.
        {model.amps != null &&
          ` Divide the open voltage by this resistance plus R5 (${now.load} Ω): ${format(model.amps, 'A')}.`}
      </p>
      <p>These are live node voltages. The starter sketch samples only A0.</p>
    </>
  )
}

export default function BridgeGuide({ c, t, f, edit, probe, step, pending, stale, log }: Props) {
  const path = useMemo(() => bridgePath(c, t), [c, t])
  const blocked = waiting(f, pending, stale)
  const now = path && !blocked ? bridgeReading(path, f) : undefined
  const [guess, predict] = useState('')
  const focus = useRef(false)
  const first = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (pending) return
    if (focus.current && document.activeElement === document.body) first.current?.focus()
    focus.current = false
    if (!f.cycle || f.changeTick || blocked) predict('')
  }, [pending, f.changeTick, !!f.cycle, blocked])
  if (!path)
    return (
      <p className="bridgeIssue" role="status">
        Check both dividers, S1 and the A0 and A1 jumpers. Reconnect the starter or Undo.
      </p>
    )
  const load = path.load?.part
  const anchor = path.r6.part
  const seat = !load ? bridgeSeat(c, t) : undefined
  const pins: [string, string] = load
    ? path.load?.reversed
      ? [load.pins[1], load.pins[0]]
      : [load.pins[0], load.pins[1]]
    : seat
      ? ['d15', 'g15']
      : ['A0', 'A1']
  if (!f.cycle) {
    const passive = readMeter(
      c,
      t,
      f,
      {
        positive: pins[0],
        negative: pins[1],
        current: false,
        flipped: false,
        branch: 'R5',
      },
      [],
    )
    return (
      <section className="bridgeGuide readingGuide" aria-label="Bridge balance">
        <button className="bridgeOhms" disabled={!!blocked} onClick={() => probe(pins, 'R5')}>
          Power off · A0 ↔ A1 <strong>{blocked ? '—' : passive.display}</strong>
        </button>
        <p>
          {load
            ? `R5 (${load.value} Ω) shares the meter current with paths through both rails.`
            : 'Even with R5 lifted, paths remain through both rails.'}{' '}
          The supply is disconnected.
        </p>
        <p role="status">{blocked ?? 'Which point will be higher with power on? Choose to step.'}</p>
        <div className="bridgeGuess">
          {['A0 higher', 'Equal', 'A1 higher'].map((label) => (
            <button
              key={label}
              disabled={!!blocked}
              onClick={(e) => {
                focus.current = e.detail === 0
                predict(label)
                step()
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
    )
  }
  const answer =
    now && (Math.abs(now.delta) < 1e-12 ? 'Equal' : now.delta > 0 ? 'A0 higher' : 'A1 higher')
  const result = now && bridgeResult(now)
  function record() {
    if (result) log(`${result.source} ${result.value} · ${result.detail} · tick ${result.tick}`)
  }
  function substitute(value: number) {
    if (blocked || load?.value === value) return
    if (load) {
      const parts = value
        ? c.parts.map((p) => (p === load ? { ...p, value } : p))
        : c.parts.filter((p) => p !== load)
      edit({ ...c, parts })
    } else if (seat && value) {
      const parts = c.parts.slice()
      parts.splice(parts.indexOf(anchor), 0, { ...seat, value })
      edit({ ...c, parts })
    }
  }
  return (
    <section className="bridgeGuide readingGuide" aria-label="Bridge balance">
      <div className="bridgeLevels">
        <p role="status">
          {now ? (
            <>
              {guess && `You chose: ${guess}. `}
              <b className={guess ? 'bridgeGuessAnswer' : undefined}>
                {answer === 'Equal' ? 'Balanced' : answer}
              </b>
              <span className="bridgeHint"> · Both above ground</span>
            </>
          ) : (
            (blocked ?? 'Check that A0 and A1 are high-impedance inputs.')
          )}
        </p>
        {(['A0', 'A1'] as const).map((pin, i) => {
          const volts = i ? now?.b : now?.a
          return (
            <button
              key={pin}
              ref={i ? undefined : first}
              disabled={!now}
              onClick={() => probe([pin, 'GND'])}
              title={`Probe ${pin} − GND · 0 to 5 V`}
            >
              <b>{pin}</b>
              <span aria-hidden="true">
                <i style={{ width: `${(volts ?? 0) * 20}%` }} />
              </span>
              <strong>{volts == null ? '—' : format(volts, 'V')}</strong>
            </button>
          )
        })}
      </div>
      <div className="bridgeReadings">
        <button disabled={!now} onClick={() => probe(pins, 'R5')} title="Measure A0 minus A1">
          A0 − A1 <strong>{result?.value ?? '—'}</strong>
        </button>
        <button
          disabled={!now || !load}
          onClick={() => probe(pins, 'R5', true, path.load?.reversed)}
          title="Measure R5 current from A0 towards A1"
        >
          R5 · A0 → A1{' '}
          <strong>{!now ? '—' : now.amps == null ? 'No branch' : format(now.amps, 'A')}</strong>
        </button>
      </div>
      <div className="bridgeLoad" role="group" aria-label="R5 load">
        <b>R5</b>
        {[1000, 2000, 0].map((value) => {
          const active = (load?.value ?? 0) === value
          return (
            <button
              key={value}
              title={value ? `${load ? 'Set' : 'Refit'} R5 at ${value} Ω` : 'Disconnect R5'}
              aria-disabled={!!blocked || active || (!load && !seat)}
              aria-pressed={active}
              onClick={() => substitute(value)}
            >
              {value ? `${value / 1000} kΩ` : 'Lift R5'}
            </button>
          )
        })}
      </div>
      <div className="bridgeActions">
        <details>
          <summary>Explain balance</summary>
          {now && <Explanation path={path} now={now} />}
        </details>
        <ReadingLog
          key={`${now?.closed}:${now?.load}`}
          label="Log bridge"
          title="Record both node voltages, their difference and the R5 current"
          record={result ? record : undefined}
          changeTick={f.changeTick}
        />
      </div>
      {!load && !seat && <p>Use Undo to restore R5. Its original sockets are unavailable.</p>}
    </section>
  )
}
