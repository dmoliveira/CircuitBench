import { ArrowLeftRight } from 'lucide-react'
import type { ScopePairs } from '../../packages/instruments/setup'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Topology } from '../../packages/topology'
import { driverExperiment } from './driver'
import { format } from './multimeter'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './driverGuide.css'

export type DriverTools = ReadingTools & {
  pairs: ScopePairs
  marked?: 0 | 1
  mark: (channel: 0 | 1) => void
  swap: (channel: 0 | 1) => void
  restore?: () => void
}
type Props = DriverTools & { c: Circuit; t: Topology; f: Frame; edit: (c: Circuit) => void }

export default function DriverGuide({
  c,
  t,
  f,
  edit,
  pairs,
  marked,
  mark,
  swap,
  restore,
  log,
  stale,
  pending,
}: Props) {
  const { labels, levels, estimate, rounded, resistor, option } = driverExperiment(c, t, f, pairs)
  const blocked = waiting(f, pending, stale)
  const reading = !blocked && option.reading
  const reversed = estimate && estimate.reversed[0] !== estimate.reversed[1]
  const load = resistor?.value
  function record() {
    if (reading) log(`${reading.source} ${reading.value} · ${reading.detail} · tick ${reading.tick}`)
  }
  return (
    <section className="driverGuide readingGuide" aria-label="GPIO voltage drops">
      <div className="driverLeads">
        <p>Tap to mark red (+) and black (−) leads.</p>
        {([0, 1] as const).map((i) => {
          const [pin, ref] = pairs[i]
          const channel = `CH${i + 1}`
          const value = blocked ? '—' : labels[i]
          return (
            <div className="driverChannel" key={i}>
              <button
                aria-label={`Mark ${channel} leads`}
                aria-description={`Positive ${pin} minus negative ${ref}: ${value}`}
                aria-pressed={marked === i}
                title={`Show ${channel} on the bench · ${pin} minus ${ref}`}
                onClick={() => mark(i)}
              >
                <b>{channel}</b>
                <span>
                  <i>+</i>
                  {pin}
                </span>
                <span>
                  <i>−</i>
                  {ref}
                </span>
                <strong>{value}</strong>
              </button>
              <button title={`Swap ${channel} leads`} onClick={() => swap(i)}>
                <ArrowLeftRight />
              </button>
            </div>
          )
        })}
      </div>
      <div className="driverLoad" role="group" aria-label="R1 presets">
        <b>R1</b>
        {[470, 1000, 2000].map((value) => (
          <button
            key={value}
            title={`Set R1 to ${value} Ω · pauses the circuit`}
            aria-pressed={load === value}
            aria-disabled={!resistor || !!blocked || load === value}
            onClick={() => {
              if (!resistor || blocked || load === value) return
              edit({ ...c, parts: c.parts.map((p) => (p === resistor ? { ...p, value } : p)) })
            }}
          >
            {value < 1000 ? `${value} Ω` : `${value / 1000} kΩ`}
          </button>
        ))}
      </div>
      <div className="driverAnswer" role="status">
        {reading ? (
          <>
            <div>
              Scope digits<strong>{rounded}</strong>
            </div>
            <div>
              Full precision<strong>{reading.value}</strong>
            </div>
          </>
        ) : (
          <p>{blocked ?? option.reason}</p>
        )}
      </div>
      <div className="driverActions">
        <button onClick={restore} disabled={!restore} title="Restore both suggested scope channels">
          Reset leads
        </button>
        <ReadingLog
          key={`${load}:${pairs.join()}`}
          changeTick={f.changeTick}
          label="Log driver"
          title="Add R1, signed drops, current and both estimates to lab notes"
          record={reading ? record : undefined}
        />
      </div>
      <details>
        <summary>Why does the sign change?</summary>
        <p>
          The scope subtracts the black lead’s voltage from the red lead’s. Swap them and the sign
          changes. The current still flows the same way.
        </p>
        {!blocked &&
          levels.map(([a, b], i) =>
            a == null || b == null ? null : (
              <p className="driverMath" key={i}>
                CH{i + 1} · {a.toFixed(5)} − {b.toFixed(5)} ≈ {labels[i]}
              </p>
            ),
          )}
        {estimate && reading && (
          <p>
            D8 supplies {format(estimate.current, 'A')} through R1 ({load} Ω).
            {reversed ? ' One pair is reversed, so correct the sign.' : ''}{' '}
            <b>
              {reversed && '−'}R1 × CH2 / CH1 = {reading.value}
            </b>{' '}
            before rounding the voltages.
            {estimate.rounded == null
              ? ' One drop rounds to zero. Use a smaller R1 to resolve it.'
              : ' Compare the two estimates after changing R1.'}
          </p>
        )}
      </details>
    </section>
  )
}
