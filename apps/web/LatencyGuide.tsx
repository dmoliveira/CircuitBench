import { RotateCw } from 'lucide-react'
import { latencyClass, latencyStarts, type Experiment } from '../../packages/lessons/classroom'
import {
  latencyPath,
  latencyReading,
  latencyTable,
  type LatencyHistory,
  type LatencyReading,
} from '../../packages/lessons/latency'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Part, Topology } from '../../packages/topology'
import { current, voltage } from './branches'
import { latencyResult } from './latency'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import { elapsed } from './Scope'
import './latencyGuide.css'

export type LatencyTools = ReadingTools & {
  standard: boolean
  before: LatencyHistory
  restart: (trial: Experiment, sw: Part, before: LatencyHistory) => void
  mark: (r: LatencyReading) => void
  inspect: (index: number) => void
}

function status(r: LatencyReading) {
  const state = r.unwritten
    ? `${r.unwritten} startup ${r.unwritten === 1 ? 'byte' : 'bytes'} left to write`
    : r.rise < r.lastLF + r.frameCycles
      ? 'last frame still sending (estimate)'
      : 'startup drained (estimate)'
  return `At D8 ↑: ${state}. At D: D8 ${voltage(r.volts)}.`
}

export default function LatencyGuide({
  c,
  t,
  f,
  standard,
  pending,
  stale,
  before,
  restart,
  mark,
  inspect,
  log,
}: LatencyTools & { c: Circuit; t: Topology; f: Frame }) {
  const path = latencyPath(c, t)
  const blocked = waiting(f, pending, stale)
  if (!path || !standard)
    return (
      <p className="latencyIssue" role="status">
        {blocked ??
          (!path
            ? 'Check S1 from D2 to GND and D8 → resistor → LED1 → GND. Restore the starter or Undo.'
            : 'Use the ButtonLamp starter to compare startup timings.')}
      </p>
    )
  const { reason, reading } = blocked ? { reason: blocked } : latencyReading(f)
  const table = latencyTable(before, reading)
  const busy = !!blocked || !!(f.cycle && !f.paused)
  function record() {
    if (!reading) return
    const r = latencyResult(reading)
    log(
      `${r.source} · ${r.value} · ${r.detail} · S1 ticks ${reading.close}–${reading.open} · ${reading.unwritten} startup writes left at rise`,
    )
  }
  return (
    <section className="latencyGuide readingGuide" aria-label="Serial delay experiment">
      <p className="latencyIntro">1 ms closure · replaces recording</p>
      <table aria-label="Delay and LED current at the first D of DOWN">
        <thead>
          <tr>
            <th>Close at</th>
            <th>D8 ↑ → D</th>
            <th>LED at D</th>
          </tr>
        </thead>
        <tbody>
          {latencyStarts.map(({ ms }, i) => {
            const r = !blocked && table[ms]
            return (
              <tr key={ms} aria-current={reading?.ms === ms}>
                <th scope="row">
                  <button
                    aria-label={`Restart with S1 at ${ms} ms`}
                    aria-disabled={busy}
                    onClick={() => {
                      if (busy) return
                      const earlier = { ...table }
                      delete earlier[ms]
                      restart(latencyClass.experiments[i], path.sw, earlier)
                    }}
                  >
                    <RotateCw /> {ms} ms
                  </button>
                </th>
                <td>
                  {r ? elapsed(r.write - r.rise) : '—'}
                  {r && r !== reading && <small>Earlier</small>}
                </td>
                <td>{r ? current(r.amps) : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p role="status">
        {reading &&
          !reading.ms &&
          `Manual · ${elapsed(reading.write - reading.rise)} · ${current(reading.amps)}. `}
        {reading ? status(reading) : reason}
      </p>
      <div className="latencyActions">
        <button
          disabled={!reading}
          onClick={() => reading && inspect(reading.index)}
          title="Select the D in DOWN in Serial timing"
        >
          Inspect D
        </button>
        <button
          disabled={!reading}
          onClick={() => reading && mark(reading)}
          title="Restore D2 and D8 to ground and mark D8 rise and the UART write"
        >
          Mark delay
        </button>
        <ReadingLog
          label="Log delay"
          title="Add both timestamps and LED current to lab notes"
          changeTick={f.changeTick}
          record={reading ? record : undefined}
        />
      </div>
      <details>
        <summary>Why can UP appear too soon?</summary>
        <p>
          READY and UP include two carriage returns and two line feeds: 11 bytes. Serial shows each
          register write. Sending its bits takes more time. The last line feed can already be visible
          while its frame is still going out.
        </p>
        {reading && (
          <>
            <p>
              <b>Measured</b> · S1 closed at tick {reading.close}. D8 rose at {reading.rise} and fell at{' '}
              {reading.fall}. The D in DOWN (byte #{reading.index + 1}) was written at {reading.write},{' '}
              {reading.write - reading.rise} ticks after the rise.
            </p>
            <p>
              <b>Estimated end of startup</b> · First UP line feed at tick {reading.lastLF} + one 8N1
              frame ({reading.frameCycles / 16} µs) = tick {reading.lastLF + reading.frameCycles}. D8
              rose {elapsed(Math.abs(reading.rise - reading.lastLF - reading.frameCycles))}{' '}
              {reading.rise < reading.lastLF + reading.frameCycles ? 'before' : 'after'} that estimate.
              The trace records writes, not wire edges.
            </p>
          </>
        )}
      </details>
    </section>
  )
}
