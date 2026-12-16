import { useMemo } from 'react'
import {
  atTau,
  chargePath,
  chargePoint,
  chargeTarget,
  predictedCharge,
  type ChargePath,
  type ChargePoint,
} from '../../packages/lessons/charging'
import { capacitorStep, type Frame } from '../../packages/runtime/frame'
import type { Circuit, Topology } from '../../packages/topology'
import { chargeResult, duration, gap } from './charging'
import { format } from './multimeter'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './chargeGuide.css'

export type ChargeTools = ReadingTools & {
  standard: boolean
  stepTo: (until: number) => void
  mark: (tick: number) => void
}
type Props = ChargeTools & { c: Circuit; t: Topology; f: Frame; edit: (c: Circuit) => void }

function Convergence({ path, point }: { path: ChargePath; point: ChargePoint }) {
  const steps = [2, 1, 0.5, 0.25].map((n) => n * capacitorStep)
  const errors = steps.map((h) => predictedCharge(path, h) - point.ideal)
  const maximum = Math.max(...errors.map(Math.abs), 1e-12)
  return (
    <details className="convergence">
      <summary>Why the difference?</summary>
      <p>
        Charging slows as A0 rises. Backward Euler uses the smaller current at the end of each step for
        the whole step. That adds slightly too little charge.
      </p>
      <table>
        <caption>Predicted error at {duration(path.offset)}</caption>
        <thead>
          <tr>
            <th>Step</th>
            <th>Size of gap</th>
            <th>Model − ideal</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((step, i) => (
            <tr key={step}>
              <th scope="row">{duration(step)}</th>
              <td>
                <i style={{ width: `${(100 * Math.abs(errors[i])) / maximum}%` }} />
              </td>
              <td>{gap(errors[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        These are calculations for the same R1, C1 and elapsed time. The bench uses{' '}
        {duration(capacitorStep)} steps. What happens when you halve the step?
      </p>
    </details>
  )
}

export default function ChargeGuide({
  c,
  t,
  f,
  edit,
  standard,
  pending,
  stale,
  stepTo,
  log,
  mark,
}: Props) {
  const path = useMemo(() => chargePath(c, t), [c, t])
  const blocked = waiting(f, pending, stale)
  if (!path || !standard || (!blocked && f.cycle && f.drive.A0 !== 'Z')) {
    return (
      <p className="chargeIssue" role="status">
        {blocked ??
          (!path
            ? 'Check the path: 5 V → R1 → A0 → C1 → GND. Reconnect the starter or Undo.'
            : 'Use the ReadA0 starter so A0 listens throughout the charge.')}
      </p>
    )
  }
  const { r, cap, tau, offset, five, exact } = path
  const point = blocked ? undefined : chargePoint(path, f)
  const target = chargeTarget(path, f, point)
  const result = point && chargeResult(path, point)
  const label = exact ? 'At τ' : 'First grid point after τ'
  const late = path.exactFive ? '5τ' : 'Past 5τ'
  const crossing = point?.crossing
  const later = point?.later
  const message =
    blocked ??
    (f.cycle >= f.changeTick + offset
      ? 'Point missing from the trace. Reset and step to τ again.'
      : f.cycle && !f.paused
        ? 'Charging C1…'
        : !target
          ? 'More than 20 ms to go. Step closer or choose a smaller R1 or C1.'
          : f.changeTick
            ? 'C1 discharged on edit. Time starts again at tick ' + f.changeTick + '.'
            : 'Predict A0 after one time constant, τ. It starts at 0 V and charges towards 5 V.')
  function record() {
    if (!result) return
    const lines = [`${result.source} · ${result.value} · ${result.detail} · tick ${result.tick}`]
    if (crossing != null)
      lines.push(
        `First A0 ≥ ${atTau.toFixed(6)} V · ${duration(crossing)} · tick ${f.changeTick + crossing}`,
      )
    if (later)
      lines.push(`${late} · ${duration(five)} · A0 ${later.volts.toFixed(6)} V · tick ${later.tick}`)
    log(lines.join('\n'))
  }
  return (
    <section className="chargeGuide readingGuide" aria-label="RC charging experiment">
      <div className="chargeSetup">
        <div className="chargeTime">
          <span>
            R1 {format(r.value, 'Ω')} × C1 {cap.value} µF
          </span>
          <strong>τ = {duration(tau)}</strong>
        </div>
        <div className="chargeCaps" role="group" aria-label="C1 presets">
          {[0.5, 1, 2].map((value) => (
            <button
              key={value}
              aria-pressed={cap.value === value}
              aria-disabled={!!blocked || cap.value === value}
              title={`Set C1 to ${value} µF · pauses and discharges C1`}
              onClick={() => {
                if (blocked || cap.value === value) return
                edit({ ...c, parts: c.parts.map((p) => (p === cap ? { ...p, value } : p)) })
              }}
            >
              {value} µF
            </button>
          ))}
        </div>
      </div>
      <div className="chargeData">
        <div className="chargeReadout" role="status">
          <div className="chargeStamp">
            {label} · {duration(offset)}
            {point && <span>Tick {point.tick}</span>}
          </div>
          {point && result ? (
            <>
              <div>
                Measured A0<strong>{result.value}</strong>
              </div>
              <div>
                Continuous<strong>{point.ideal.toFixed(6)} V</strong>
              </div>
              <div>
                Difference<strong>{gap(point.error)}</strong>
              </div>
              <div>
                R1 towards A0<strong>{format(point.amps, 'A')}</strong>
              </div>
            </>
          ) : (
            <p>{message}</p>
          )}
        </div>
        <div className="chargeActions">
          {/* Keep keyboard focus on the checkpoint while the worker acknowledges it. */}
          {(target || later || pending) && (
            <button
              aria-disabled={!!blocked || (!!later && !f.paused)}
              onClick={() => {
                if (blocked) return
                if (target) stepTo(target.until)
                else if (later && f.paused) mark(later.tick)
              }}
              title={
                pending
                  ? 'Waiting for the bench'
                  : target
                    ? `Advance to tick ${target.until} and pause`
                    : `Mark A0 at tick ${later?.tick}`
              }
            >
              {pending ? 'Updating…' : (target?.label ?? (path.exactFive ? 'Mark 5τ' : 'Mark end'))}
            </button>
          )}
          <button
            title="Set scope CH1 to A0 − GND and mark this measurement"
            disabled={!point || !f.paused}
            onClick={() => point && mark(point.tick)}
          >
            Mark A0
          </button>
          <ReadingLog
            label="Log point"
            title="Add the observed RC point and continuous prediction to lab notes"
            changeTick={f.changeTick}
            record={result ? record : undefined}
          />
        </div>
      </div>
      {point && (
        <>
          <p className="chargeCrossing" role="status">
            {crossing != null
              ? `First sample ≥ ${atTau.toFixed(6)} V: ${duration(crossing)} after discharge.`
              : point.volts < atTau
                ? `Below ${atTau.toFixed(6)} V. Check the next ${duration(capacitorStep)} step.`
                : 'The crossing is outside the retained trace.'}
            {later && (
              <span>
                {late} · {duration(five)} · A0 {later.volts.toFixed(6)} V
              </span>
            )}
          </p>
          <Convergence path={path} point={point} />
        </>
      )}
      <p>Changing C1 pauses the run and discharges it.</p>
    </section>
  )
}
