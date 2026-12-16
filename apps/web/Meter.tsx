import { ArrowLeftRight, Crosshair, Pipette } from 'lucide-react'
import { useMemo } from 'react'
import type { Circuit, Topology } from '../../packages/topology'
import type { Frame } from '../../packages/runtime'
import type { Repair } from '../../packages/lessons/lamp'
import { readMeter, type meterPaths, type MeterState, type Tip } from './multimeter'
import { Continuity, type ContinuityTools } from './Continuity'

export type MeterProps = {
  meter: MeterState
  paths: ReturnType<typeof meterPaths>
  change: (meter: MeterState) => void
  place: (tip: Tip) => void
  tip?: Tip
  select: (id: string) => void
  repair?: Repair
  continuity?: ContinuityTools
  wire: (pins: [string, string]) => void
}
export default function Meter({
  c,
  t,
  f,
  meter: m,
  change,
  paths,
  select,
  repair,
  wire,
  continuity,
  place,
  tip,
}: MeterProps & { c: Circuit; t: Topology; f: Frame }) {
  const { display, mode, detail, branch } = readMeter(c, t, f, m, paths)
  const lamp = repair && c.parts.find((p) => p.kind === 'led' && p.id === m.branch)
  const showHint =
    lamp &&
    !m.current &&
    (repair?.kind === 'return'
      ? m.positive === lamp.pins[1] && m.negative === 'GND'
      : m.positive === lamp.pins[0] && m.negative === lamp.pins[1])
  const sockets = useMemo(() => Object.keys(t.holes).map((id) => <option key={id}>{id}</option>), [t])
  const swap = () =>
    change(
      m.current
        ? { ...m, flipped: !m.flipped }
        : { ...m, follow: undefined, positive: m.negative, negative: m.positive },
    )
  const swapButton = (
    <button
      className="reverse"
      title={m.current ? 'Reverse current direction' : 'Swap probes'}
      onClick={swap}
    >
      <ArrowLeftRight />
    </button>
  )
  function lead(which: Tip) {
    const plus = which === 'positive'
    return (
      <div className={'meterLead ' + which}>
        <button
          aria-pressed={which === tip}
          title={`Place ${which} probe on bench`}
          onClick={() => place(which)}
        >
          <b>{plus ? '+' : '−'}</b>
          <Pipette />
        </button>
        <select
          value={m[which]}
          aria-label={plus ? 'Positive probe' : 'Negative probe'}
          onChange={(e) => change({ ...m, follow: undefined, [which]: e.target.value })}
        >
          {sockets}
        </select>
      </div>
    )
  }
  return (
    <div className="meter">
      {showHint && repair && (
        <details className="meterHint">
          <summary>Show repair hint · {m.branch}</summary>
          {repair.kind === 'return' ? (
            <>
              <p>
                {repair.pins[1]} shares the metal strip with the cathode at {m.positive}. Try a jumper
                from {repair.pins[0]} to {repair.pins[1]}.
              </p>
              <button onClick={() => wire(repair.pins)}>Wire by name</button>
            </>
          ) : (
            <>
              <p>
                Choose Reverse leads so the anode (+) goes in {repair.pins[0]} and the cathode (−) in{' '}
                {repair.pins[1]}.
              </p>
              <button onClick={() => select(m.branch)}>Inspect {m.branch}</button>
            </>
          )}
        </details>
      )}
      <div className="meterFace">
        <div className="meterDisplay">
          <div className="meterMode">
            <b>{mode}</b>
            <span>{detail}</span>
          </div>
          <output aria-label={mode} aria-live="off" className="lcd">
            {display}
          </output>
        </div>
        <div className="meterControls">
          <div className="meterModes">
            <button aria-pressed={!m.current} onClick={() => change({ ...m, current: false })}>
              {f.cycle ? 'Voltage' : 'Ω Continuity'}
            </button>
            <button aria-pressed={m.current} onClick={() => change({ ...m, current: true })}>
              Branch current
            </button>
          </div>
          <div className="meterInputs">
            {m.current ? (
              <>
                <select
                  aria-label="Current branch"
                  value={m.branch}
                  onChange={(e) => change({ ...m, branch: e.target.value, flipped: false })}
                >
                  {!branch && (
                    <option disabled value={m.branch}>
                      Removed · {m.branch}
                    </option>
                  )}
                  {paths.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {swapButton}
                <button
                  disabled={!branch}
                  title={branch ? `Inspect ${branch.owner}` : 'Branch removed'}
                  onClick={() => branch && select(branch.owner)}
                >
                  <Crosshair />
                </button>
              </>
            ) : (
              <>
                {lead('positive')}
                {swapButton}
                {lead('negative')}
              </>
            )}
          </div>
          <small>
            {m.current
              ? 'Ideal probe · positive along arrow'
              : f.cycle
                ? 'Ideal voltage probe · no loading'
                : 'Power off · continuity at 30 Ω or less'}
          </small>
        </div>
      </div>
      {continuity && <Continuity t={t} tools={continuity} compact />}
    </div>
  )
}
