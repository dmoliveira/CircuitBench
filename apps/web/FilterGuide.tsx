import { useMemo } from 'react'
import type { Pulse } from '../../packages/instruments/measurement'
import {
  filterExperiment,
  filterModel,
  filterPath,
  type FilterReading,
} from '../../packages/lessons/filter'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Topology } from '../../packages/topology'
import { duration, gap } from './charging'
import { filterDifference, filterResult } from './filter'
import { Presets } from './Presets'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './filterGuide.css'

export type FilterTools = ReadingTools & {
  standard: boolean
  before?: Frame
  stepTo: (until: number) => void
  mark: (pulse: Pulse) => void
}
type Props = FilterTools & {
  c: Circuit
  t: Topology
  f: Frame
  set: (id: string, value: number) => void
}

function Row({ name, r, active }: { name: string; r?: FilterReading; active: boolean }) {
  return (
    <tr aria-current={active} title={r && `Ticks ${r.pulse.rise} to ${r.pulse.next}`}>
      <th scope="row">
        {name}
        {!active && r && <small>Earlier</small>}
      </th>
      <td>{r?.mean.toFixed(3) ?? '—'}</td>
      <td>
        {r?.peakToPeak.toFixed(3) ?? '—'}
        {r && <i style={{ width: `${Math.min(100, r.peakToPeak * 20)}%` }} />}
      </td>
      <td>{r?.rms.toFixed(3) ?? '—'}</td>
    </tr>
  )
}

export default function FilterGuide({
  c,
  t,
  f,
  before,
  pending,
  stale,
  standard,
  set,
  stepTo,
  mark,
  log,
}: Props) {
  const path = useMemo(() => filterPath(c, t), [c, t])
  const blocked = waiting(f, pending, stale)
  const experiment = useMemo(
    () => (path && standard ? filterExperiment(path, f, before) : undefined),
    [path, standard, f, before],
  )
  if (!path || !experiment)
    return (
      <p className="filterIssue" role="status">
        {blocked ??
          (!path
            ? 'Check D9 → R1 → R2 → A1 → C1 → GND. S1 goes across R2 and RV1 feeds A0. Reconnect the starter or Undo.'
            : 'Use the Dial starter to compare A1 with the PWM timing on D9.')}
      </p>
    )
  const { setup, reason } = experiment
  const { wiper, tau, runMs } = setup
  const reading = !blocked ? experiment.reading : undefined
  const closed = !blocked ? experiment.closed : undefined
  const open = !blocked ? experiment.open : undefined
  const model = !blocked && filterModel(setup)
  const message =
    blocked ??
    reason ??
    (closed && open
      ? filterDifference(closed, open)
      : `Settled. ${setup.closed ? 'Open' : 'Close'} S1 and run again to compare.`)
  const busy = !!blocked || !!(f.cycle && !f.paused)
  function record() {
    if (!reading) return
    const r = filterResult(reading)
    log(`${r.source} · ${r.value} · ${r.detail} to tick ${r.tick} · A0 code ${reading.code}`)
  }
  return (
    <section className="filterGuide readingGuide" aria-label="PWM filter experiment">
      <div className="filterControl">
        <div>
          <b>RV1 · {wiper}%</b>
          <span>τ {duration(tau)}</span>
        </div>
        <Presets
          part={path.dial}
          value={wiper}
          set={(id, value) => {
            if (wiper !== value) set(id, value)
          }}
        />
        <button
          aria-disabled={busy}
          onClick={() => {
            if (!busy) stepTo(f.cycle + runMs * 16000)
          }}
          title={`Advance ${runMs} ms and pause to check settling`}
        >
          Run {runMs} ms &amp; pause
        </button>
      </div>
      <div className="filterData">
        <table aria-label="Measured A1 voltages by S1 position">
          <thead>
            <tr>
              <th>A1 · V</th>
              <th>Mean</th>
              <th>Vpp</th>
              <th>RMS</th>
            </tr>
          </thead>
          <tbody>
            <Row name="Closed" r={closed} active={setup.closed} />
            <Row name="Open" r={open} active={!setup.closed} />
          </tbody>
        </table>
        <p role="status">{message}</p>
        <div className="filterActions">
          <button
            title="Set D9 and A1 to ground reference at 1 ms/div and mark the measured period"
            disabled={!reading}
            onClick={() => reading && mark(reading.pulse)}
          >
            Mark cycle
          </button>
          <ReadingLog
            label="Log A1"
            title="Add one full period of measured A1 statistics to lab notes"
            changeTick={f.changeTick}
            record={reading ? record : undefined}
          />
        </div>
      </div>
      <details>
        <summary>Why wait for two cycles?</summary>
        <p>
          The dial sets A0. The sketch reads it about every 50 ms and sends pulses on D9. A1 measures the
          capacitor voltage. Opening S1 adds R2, so C1 charges and discharges more slowly.
        </p>
        <p>
          Wait at least 10 time constants (τ), then compare two whole pulses. We keep the last cycle only
          if the mean and peak-to-peak ripple (Vpp) each change by at most 2 mV. RMS is the square root
          of the average squared voltage.
        </p>
        {closed && open && (
          <p>
            The comparison shows the effect of opening S1. Δmean is open minus closed, before rounding.
          </p>
        )}
        {model && (
          <p>
            <b>Continuous prediction</b> · A0 code {setup.sample?.code} gives a mean of{' '}
            {model.mean.toFixed(3)} V and {model.ripple.toFixed(3)} Vpp. The simulator charges C1 in
            small time steps.
          </p>
        )}
        {reading && (
          <p>
            <b>Measured D9</b> · High for {reading.pulse.fall - reading.pulse.rise} of{' '}
            {reading.pulse.next - reading.pulse.rise} ticks. Larger change in A1 mean or Vpp:{' '}
            {(reading.drift * 1000).toFixed(3)} mV. Mark the cycle to inspect both traces.
          </p>
        )}
        {reading?.fit && (
          <p>
            <b>Fit from A1</b> · The voltages at three D9 edges give τ ≈ {duration(reading.fit.up)} up
            and {duration(reading.fit.down)} down. The time steps can make the fit slightly slower than
            the circuit prediction. Subtracting the mean leaves{' '}
            {gap(Math.sqrt(Math.max(0, reading.rms ** 2 - reading.mean ** 2)))} RMS of ripple.
          </p>
        )}
      </details>
    </section>
  )
}
