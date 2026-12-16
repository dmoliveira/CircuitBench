import { ChevronRight } from 'lucide-react'
import type { Frame } from '../../packages/runtime/frame'
import type { Part } from '../../packages/topology'
import { current } from './branches'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import { rgbReading } from './rgb'
import './mixGuide.css'

export type MixTools = ReadingTools & { measure: (branch: string) => void }
type Props = MixTools & {
  part: Part
  parts: Part[]
  f: Frame
  select: (id: string) => void
}

export default function MixGuide({ part, parts, f, measure, select, pending, stale, log }: Props) {
  const { channels, sum, name, floating, ready, all, option } = rgbReading(part, parts, f)
  const blocked = waiting(f, pending, stale)
  const show = ready && !blocked
  const reading = !blocked && option.reading
  const message =
    blocked ?? option.reason ?? (floating ? `Shared cathode floating at ${part.pins[1]}.` : undefined)
  function record() {
    if (!reading) return
    log(`${reading.source} ${reading.value} · ${all} · tick ${reading.tick}`)
  }
  return (
    <section className="mixGuide readingGuide" aria-label={`${part.id} currents`}>
      <button className="kv" onClick={() => select(part.id)} title={`Inspect ${part.id}`}>
        {part.id}
        <strong>
          {show ? name : !f.cycle && !blocked ? 'Power off' : '—'}
          <ChevronRight />
        </strong>
      </button>
      <div className="mixChannels" role="group" aria-label="Measure a branch · share of total current">
        {channels.map((ch) => {
          const amps = f.reading.amps[ch.id]
          const share = show && sum > 0 ? (100 * amps) / sum : undefined
          return (
            <button
              key={ch.id}
              onClick={() => measure(ch.id)}
              title={`Measure ${ch.label} current · ${ch.from} → ${ch.to}`}
              aria-description="Percentage of total current. Open this branch in the multimeter."
            >
              <b>{ch.label}</b>
              <strong>{show ? current(amps) : '—'}</strong>
              <span>{share == null ? '—' : `${share.toFixed(1)}%`}</span>
              <i aria-hidden="true">
                <i style={{ width: `${share ?? 0}%` }} />
              </i>
            </button>
          )
        })}
      </div>
      <div className="mixSum">
        <span title="Sum of the three currents before rounding">
          Total <strong>{show ? current(sum) : '—'}</strong>
        </span>
        <ReadingLog
          label="Log currents"
          title="Add the switches, three currents and total to lab notes"
          changeTick={f.changeTick}
          record={reading ? record : undefined}
        />
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  )
}
