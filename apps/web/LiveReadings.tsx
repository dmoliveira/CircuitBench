import { potential } from '../../packages/electrical'
import { displayReading } from '../../packages/electrical/display'
import { measure, series, type Probe, type Window } from '../../packages/instruments'
import type { Lesson } from '../../packages/lessons'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Topology } from '../../packages/topology'
import { isDigit } from '../../packages/topology/digit'
import { driverLabel, levelLabel, mix } from './branches'
import { probeName, tones } from './Scope'

type Props = {
  c: Circuit
  t: Topology
  f: Frame
  starting: boolean
  probes: Probe[]
  window: Window
  across?: NonNullable<Lesson['scope']>['across']
  branch?: string
  period?: string
  compact: boolean
  select: (id: string) => void
  saved?: Frame
  compare?: () => void
}

function unit(value: number | null | undefined, symbol: string, digits: number) {
  if (value == null || !Number.isFinite(value)) return 'Unknown'
  const rounded = value.toFixed(digits)
  return (
    <>
      {+rounded === 0 ? (0).toFixed(digits) : rounded} <small>{symbol}</small>
    </>
  )
}

function describe(f: Frame, pin: string) {
  const driver = f.drive[pin]
  const bit = f.reading.logic[pin]
  const info = [driver != null && driverLabel(driver), bit != null && levelLabel(bit)].filter(Boolean)
  return info.length ? `${pin} · ${info.join(' · ')}` : pin
}

export function LiveReadings({
  c,
  t,
  f,
  starting,
  probes,
  window,
  across,
  branch,
  period,
  compact,
  select,
  saved,
  compare,
}: Props) {
  const part = branch
    ? c.parts.find((p) => p.id === branch)
    : (c.parts.find((p) => p.kind === 'led' || p.kind === 'rgb' || isDigit(p.kind)) ??
      c.parts.find((p) => p.kind !== 'dip') ??
      c.parts[0])
  const group =
    part?.kind === 'rgb'
      ? mix(part, f.reading)
      : part && isDigit(part.kind)
        ? displayReading(part, f.reading)
        : undefined
  const off = starting ? 'Starting…' : f.error ? 'Unknown' : !f.cycle ? 'Power off' : undefined
  // On Blink, keep D8, LED current and the actual observed period together.
  // The differential LED voltage is still available in the first scope lane.
  const clock = period && across && probes.find((p) => p.pin === period && p.reference === 'GND')
  const pulse = clock && measure(series(f.trace, window, clock), window).pulse
  return (
    <div className={`readouts${compact ? ' liveStrip' : ''}`} role="group" aria-label="Live readings">
      <div className="eyebrow">
        Live readings{' '}
        {f.gap && <span title="Older states are outside the capture history">· recent only</span>}
      </div>
      {probes.slice(0, 2).map((p, i) => {
        const following = across?.channel === i
        if (following && clock) return null
        const { pin, reference = 'GND' } = p
        const positive = potential(f.reading, t, pin),
          negative = potential(f.reading, t, reference)
        const owner = following ? across.part : undefined
        const differential = reference !== 'GND'
        const label = owner ? `${owner} ΔV` : probeName(p)
        const reason = differential
          ? `${pin} minus ${reference}${owner ? ` · voltage across ${owner}` : ''}`
          : `${describe(f, pin)} · ${['5V', '3V3'].includes(pin) ? 'supply' : 'voltage'} relative to GND`
        return (
          <button key={i} onClick={() => select(owner ?? pin)} title={reason}>
            <span>
              <i style={{ background: tones[i] }} />
              {label}
            </span>
            <strong>
              {off ??
                (positive == null || negative == null
                  ? 'Floating'
                  : unit(positive - negative, 'V', differential ? 3 : 2))}
            </strong>
          </button>
        )
      })}
      {!part && branch && (
        <div className="liveMissing">
          {branch}
          <strong>Removed</strong>
        </div>
      )}
      {part && (
        <button
          onClick={() => select(part.id)}
          title={group ? `Total current · ${group.name}` : `Branch current through ${part.id}`}
        >
          <span>
            <i />
            {part.id}
            {group && ' ∑'}
          </span>
          <strong>{off ?? unit((group?.sum ?? f.reading.amps[part.id]) * 1000, 'mA', 3)}</strong>
        </button>
      )}
      {clock && (
        <div
          className="livePeriod"
          title={`Time between two ${period} rising edges in the scope window`}
        >
          Period
          <strong>
            {off ?? (pulse ? unit((pulse.next - pulse.rise) / 16000, 'ms', 2) : 'Need 2 rises')}
          </strong>
        </div>
      )}
      {compare && (
        <button className="compare" disabled={!f.cycle && !saved} onClick={compare}>
          {saved ? 'Clear reference' : 'Pin reference trace'}
        </button>
      )}
    </div>
  )
}
