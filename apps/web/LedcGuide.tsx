import { dutyPresets } from '../../packages/board-c3'
import { ledcExperiment, nextPwmEdge } from '../../packages/lessons/ledc'
import { ticksPerSecond } from '../../packages/runtime/clock'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit } from '../../packages/topology'
import { current, voltage } from './branches'
import { ledcResult, pulseTimes } from './ledc'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './ledcGuide.css'

export type LedcTools = ReadingTools & {
  source: string
  load: (source: string) => void
  stepTo: (tick: number) => void
  mark: (start: number, end: number) => void
}

export default function LedcGuide({
  c,
  f,
  source,
  load,
  stepTo,
  mark,
  pending,
  stale,
  log,
}: LedcTools & { c: Circuit; f: Frame }) {
  const blocked = waiting(f, pending, stale)
  const busy = !!blocked || !!(f.cycle && !f.paused)
  const selected = dutyPresets.find((p) => p.source === source)
  const { reading, reason } = blocked ? { reason: blocked } : ledcExperiment(c, f)
  const result = reading && ledcResult(reading)
  const timer = !blocked && f.ledc
  const edge = busy ? undefined : nextPwmEdge(f)
  const live =
    !f.cycle || blocked ? '—' : f.reading.volts.IO4 == null ? 'Floating' : voltage(f.reading.volts.IO4)
  const setting =
    timer && timer.activeSinceTick !== undefined
      ? `${timer.resolutionBits}-bit · ${timer.duty}`
      : selected
        ? `8-bit · ${selected.code}`
        : 'Sketch'
  function record() {
    if (reading && result)
      log(
        `${result.source} · ${result.value} · ${result.detail} · ${reading.start}–${reading.end} · IO4 now ${live} at tick ${f.cycle}`,
      )
  }
  return (
    <section className="ledcGuide readingGuide" aria-label="IO4 PWM experiment">
      <div className="ledcControls">
        <div>
          <b>1 kHz presets reset the run</b>
          <span>{setting}</span>
        </div>
        <div role="group" aria-label="8-bit duty presets">
          {dutyPresets.map(({ source, code }) => (
            <button
              key={code}
              disabled={busy}
              aria-label={`Load duty ${code}`}
              title={`Load an 8-bit, 1 kHz sketch with duty code ${code}`}
              aria-pressed={selected?.code === code}
              onClick={() => {
                if (selected?.code !== code) load(source)
              }}
            >
              {code}
            </button>
          ))}
        </div>
        <div className="ledcStep">
          <button
            aria-disabled={busy}
            onClick={() => {
              if (!busy) stepTo(f.cycle + (8 * ticksPerSecond) / 1000)
            }}
          >
            Step 8 ms
          </button>
          <button
            aria-disabled={edge == null}
            title={
              edge == null
                ? 'Step with a pulsed code first'
                : `Step to the next scheduled IO4 edge at tick ${edge}`
            }
            onClick={() => {
              if (edge != null) stepTo(edge)
            }}
          >
            Next edge
          </button>
        </div>
      </div>
      <div className="ledcMeasured">
        <strong role="status">{reason ?? result?.value}</strong>
        <dl>
          <div>
            <dt>IO4 now</dt>
            <dd aria-live={f.paused ? 'polite' : 'off'}>{live}</dd>
          </div>
          <div>
            <dt>IO4 mean</dt>
            <dd>{voltage(reading?.mean)}</dd>
          </div>
          <div>
            <dt>LED1 mean</dt>
            <dd>{current(reading?.meanAmps)}</dd>
          </div>
        </dl>
        <div className="ledcActions">
          <button disabled={!reading} onClick={() => reading && mark(reading.start, reading.end)}>
            {reading && !reading.hz ? 'Mark level' : 'Mark cycle'}
          </button>
          <ReadingLog
            label="Log PWM"
            title="Add the measured IO4 interval to lab notes"
            changeTick={f.cycle}
            record={reading ? record : undefined}
          />
        </div>
        {reading && (
          <p>
            {reading.hz && <span className="pulseTimes">{pulseTimes(reading)}</span>}
            {reading.hz
              ? `High ${reading.high}/${reading.end - reading.start} ticks`
              : 'No measured period'}{' '}
            · <span className="peak">peak {voltage(reading.peak)}</span>
            {reading.meanAmps == null && ' · LED1 missing'}
            {timer &&
              timer.pending &&
              ` · Next code ${timer.pending.duty} at tick ${timer.pending.cycle}`}
          </p>
        )}
      </div>
    </section>
  )
}
