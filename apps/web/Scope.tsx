import { useRef, useState, type PointerEvent } from 'react'
import { X, ZoomIn, ZoomOut } from 'lucide-react'
import type { Frame } from '../../packages/runtime'
import {
  intervalStats,
  measure,
  precedingEdges,
  readAt,
  series,
  signal,
  type Probe,
  type Window,
} from '../../packages/instruments'
import { voltage } from './branches'

export const tones = [
  '#ffc05e',
  '#61caff',
  '#8be6c1',
  '#e798bc',
  '#c1b1fd',
  '#8ed3eb',
  '#eee6cf',
  '#ff916e',
]
export const probeName = ({ pin, reference }: Probe) =>
  reference && reference !== 'GND' ? `${pin}−${reference}` : pin

export const elapsed = (cycles: number, digital = false) => {
  if (cycles === 0) return '0 ms'
  if (cycles < 16) return `${cycles * 62.5} ns`
  // Preserve individual 62.5 ns ticks in short logic measurements.
  if (digital && cycles < 16000 && cycles % 4) return `${cycles / 16} µs`
  if (cycles < 16000) return `${(cycles / 16).toFixed(2)} µs`
  return `${(cycles / 16000).toFixed(3)} ms`
}

function volts(n: number) {
  const magnitude = Math.abs(n)
  if (magnitude < 1e-9) return '0.000 V'
  if (magnitude < 0.001) return `${(n * 1e6).toFixed(1)} µV`
  if (magnitude < 0.1) return `${(n * 1000).toFixed(2)} mV`
  return voltage(n)
}

export function cursorNote(f: Frame, w: Window, probes: Probe[], cursors: number[]) {
  const points = probes.map((probe) => series(f.trace, w, probe))
  const rows = cursors.map((offset, i) => {
    const t = w.start + offset
    const readings = probes
      .map((probe, j) => {
        const value = readAt(points[j], w, t)
        if (value === undefined) return
        return `${probeName(probe)} ${probe.reference && typeof value === 'number' ? voltage(value) : value}`
      })
      .filter(Boolean)
    return `${i ? 'B' : 'A'} [${t / 16000} ms] ${readings.join(' · ') || 'Not recorded'}`
  })
  if (cursors.length === 2) {
    rows.push(`Δt ${elapsed(Math.abs(cursors[1] - cursors[0]), !probes[0].reference)}`)
    probes.forEach((probe, i) => {
      if (!probe.reference) return
      const s = intervalStats(points[i], w, cursors)
      if (s)
        rows.push(
          `${probeName(probe)} · Mean ${volts(s.mean)} · Vpp ${volts(s.peakToPeak)} · RMS ${volts(s.rms)}`,
        )
    })
  }
  return rows.join('\n')
}

// Fit both visible traces on a shared scale. Round outwards so the axis
// labels represent the plotted limits, even when zooming into small ripple.
function fitScale(range: { low: number; high: number }, other?: typeof range) {
  const low = Math.min(range.low, other?.low ?? Infinity)
  const high = Math.max(range.high, other?.high ?? -Infinity)
  if (high - low < 0.001) return
  const step = [500, 200, 100, 50, 20, 10, 5, 2, 1].find((s) => 4 * s <= (high - low) * 1000) ?? 1
  const bottom = (Math.floor((low * 1000) / step) * step) / 1000
  const top = (Math.ceil((high * 1000) / step) * step) / 1000
  return { bottom, top }
}

function frequency(period: number) {
  const hz = 16e6 / period
  if (hz >= 1000) return `${Number((hz / 1000).toPrecision(4))} kHz`
  return `${Number(hz.toPrecision(4))} Hz`
}

type Props = {
  f: Frame
  idleHint?: string
  probes: Probe[]
  window: Window
  comparison?: Window
  zoomed: boolean
  zoom?: () => void
  supply: number
  periodPin?: string
  saved?: Frame
  initialChannel: number
  cursors: number[]
  setCursors: (offsets: number[]) => void
}

export function Scope({
  f,
  idleHint,
  probes,
  window: w,
  comparison,
  zoomed,
  zoom,
  supply,
  periodPin,
  saved,
  initialChannel,
  cursors,
  setCursors,
}: Props) {
  const [channel, choose] = useState(initialChannel)
  const [fits, setFits] = useState<string[]>([])
  const active = channel < probes.length ? channel : initialChannel
  const grid = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointer: number; index: number; before: number[] } | undefined>(undefined)
  const digital = !probes[0].reference
  const paired = !digital && cursors.length === 2
  const lanes = probes.map((probe, i) => {
    const points = series(f.trace, w, probe)
    const previous = saved && comparison && series(saved.trace, comparison, probe)
    const stats = paired ? intervalStats(points, w, cursors) : undefined
    const visible = stats && f.paused && measure(points, w).range
    const bounds =
      visible && fitScale(visible, previous && comparison && measure(previous, comparison).range)
    const key = `${i}:${probeName(probe)}`
    const fit = bounds && fits.includes(key) ? bounds : undefined
    const bipolar = !digital && probe.reference !== 'GND'
    const height = 100 / probes.length
    const overRange = (data: typeof points) =>
      data.some(({ value }) => typeof value === 'number' && Math.abs(value) > supply + 1e-6)
    const range = supply < 5 && (overRange(points) || (previous && overRange(previous))) ? 5 : supply
    const gain =
      height * (fit ? 0.68 / (fit.top - fit.bottom) : digital ? 0.58 : (bipolar ? 0.36 : 0.68) / range)
    const zero = fit ? (i + 0.83) * height + fit.bottom * gain : (i + (bipolar ? 0.5 : 0.83)) * height
    return { probe, points, previous, zero, gain, bipolar, range, stats, key, fit, canFit: !!bounds }
  })
  const { points, probe } = lanes[active]
  const { pulse, mean, range, edges, edgeSpan } = measure(points, w)
  const period = pulse && pulse.next - pulse.rise
  const time = (offset: number) => w.start + offset
  const preceding = f.paused && cursors.length === 1 ? precedingEdges(points, w, time(cursors[0])) : {}
  const recorded = w.end - w.start
  const end = (100 * recorded) / w.span
  const clipped = Math.max(0, (f.trace[0]?.cycle ?? 0) - w.start)
  const x = (offset: number) => (1000 * offset) / w.span
  const clamp = (offset: number) => Math.round(Math.max(0, Math.min(w.span, offset)))

  function position(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const raw = ((e.clientX - r.left) / r.width) * w.span
    if (e.altKey) return clamp(raw)
    // Snap to known edges and graticule marks, never a screen-pixel estimate
    // of a transition. Alt or the keyboard permits fine positioning.
    let nearest = raw,
      distance = ((e.pointerType === 'touch' ? 7 : 4) * w.span) / r.width
    function consider(offset: number) {
      const d = Math.abs(offset - raw)
      if (offset >= 0 && d < distance) {
        nearest = offset
        distance = d
      }
    }
    consider((Math.round((10 * raw) / w.span) * w.span) / 10)
    consider(recorded)
    for (let i = 1; i < points.length; i++) {
      if (points[i].bit !== points[i - 1].bit) consider(points[i].cycle - w.start)
    }
    return clamp(nearest)
  }

  function mark(next: number[]) {
    if (next.length < 2) setFits([])
    setCursors(next)
    grid.current?.focus({ preventScroll: true })
  }
  function reading(i: number) {
    const data = lanes[i].points
    const a = readAt(data, w, time(cursors[0]))
    if (cursors.length === 1) return typeof a === 'number' && !digital ? voltage(a) : (a ?? '—')
    const b = readAt(data, w, time(cursors[1]))
    if (!digital) return typeof a === 'number' && typeof b === 'number' ? volts(b - a) : '—'
    return `${a ?? '—'}→${b ?? '—'}`
  }
  return (
    <div className={`screen${lanes.some((l) => l.fit) ? ' hasFit' : ''}`}>
      <div
        className="scopeGrid"
        ref={grid}
        role="group"
        tabIndex={0}
        aria-label="Trace cursors"
        aria-description="Click or drag to place A and B. Arrows move the last cursor, Shift moves one tick, Enter starts another cursor, Escape clears."
        onPointerDown={(e) => {
          if (!f.cycle || e.button !== 0 || !e.isPrimary) return
          const offset = position(e)
          const tolerance = ((e.pointerType === 'touch' ? 14 : 7) * w.span) / e.currentTarget.clientWidth
          const hit = cursors.findIndex((n) => Math.abs(n - offset) < tolerance)
          const next = hit >= 0 || cursors.length < 2 ? cursors.slice() : []
          const index = hit < 0 ? next.length : hit
          drag.current = { pointer: e.pointerId, index, before: cursors }
          e.currentTarget.setPointerCapture(e.pointerId)
          next[index] = offset
          mark(next)
        }}
        onPointerMove={(e) => {
          if (drag.current?.pointer !== e.pointerId) return
          const next = cursors.slice()
          next[drag.current.index] = position(e)
          setCursors(next)
        }}
        onPointerCancel={() => {
          if (drag.current) setCursors(drag.current.before)
          drag.current = undefined
        }}
        onLostPointerCapture={() => {
          drag.current = undefined
        }}
        onKeyDown={(e) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape', 'Enter'].includes(e.key)) return
          e.stopPropagation()
          e.preventDefault()
          if (!f.cycle) return
          if (e.key === 'Escape') {
            drag.current = undefined
            return mark([])
          }
          const last = cursors.at(-1) ?? 0
          const step = e.shiftKey ? 1 : Math.max(1, Math.round(w.span / 100))
          if (e.key === 'Enter')
            return mark(cursors.length === 1 ? [last, clamp(last + w.span / 10)] : [0])
          const next =
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? recorded
                : clamp(last + (e.key === 'ArrowRight' ? step : -step))
          setCursors([...cursors.slice(0, -1), next])
        }}
      >
        <svg preserveAspectRatio="none" viewBox="0 0 1000 100" aria-hidden="true">
          {lanes.map(({ points, previous, zero, gain, fit, stats }, i) => (
            <g key={i} fill="none" stroke={tones[i]} strokeDasharray="5 5">
              <line
                x1="0"
                y1={zero - (fit?.bottom ?? 0) * gain}
                x2="1000"
                y2={zero - (fit?.bottom ?? 0) * gain}
                opacity=".42"
                vectorEffect="non-scaling-stroke"
              />
              {stats && (
                <line
                  x1={x(cursors[0])}
                  x2={x(cursors[1])}
                  y1={zero - stats.mean * gain}
                  y2={zero - stats.mean * gain}
                  strokeDasharray="2 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {previous && comparison && (
                <path
                  d={signal(previous, comparison, zero, gain)}
                  opacity=".5"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              <path
                d={signal(points, w, zero, gain)}
                strokeDasharray="none"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
          {cursors.length === 2 && (
            <rect
              x={x(Math.min(...cursors))}
              width={x(Math.abs(cursors[1] - cursors[0]))}
              height="100"
              fill="#d4f9ff10"
            />
          )}
          {cursors.map((offset, i) => (
            <line
              key={i}
              x1={x(offset)}
              x2={x(offset)}
              y1="0"
              y2="100"
              stroke="white"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {lanes.map(({ probe, points, zero, gain, bipolar, range, fit }, i) => (
          <div key={i} className="laneLabels">
            <span
              className="axis"
              style={{ color: tones[i], top: `${zero - gain * (fit?.bottom ?? 0)}%` }}
            >
              {digital && typeof points.at(-1)?.bit === 'string' && <b>{points.at(-1)?.bit} </b>}
              {digital ? probe.pin : `${fit?.bottom ?? 0} V`} ▸
            </span>
            {!digital && (
              <span className="axis" style={{ top: `${zero - gain * (fit?.top ?? range)}%` }}>
                {fit?.top ?? range} V
              </span>
            )}
            {bipolar && !fit && (
              <span className="axis" style={{ top: `${zero + gain * range}%` }}>
                −{range} V
              </span>
            )}
          </div>
        ))}
        {!!f.cycle && end < 100 && (
          <div className="uncaptured" style={{ left: `${end}%` }}>
            {end < 60 && !saved && 'Not recorded'}
          </div>
        )}
        {clipped > 0 && (
          <div
            className="uncaptured"
            style={{ left: 0, width: `${Math.min(100, (clipped * 100) / w.span)}%` }}
          >
            {clipped > w.span * 0.4 && (f.gap ? 'Outside history' : 'Not recorded')}
          </div>
        )}
        {cursors.map((offset, i) => (
          <span
            className="cursorTag"
            key={i}
            style={{
              left: `${x(offset) / 10}%`,
              ...(i && Math.abs(offset - cursors[0]) < w.span * 0.06 ? { top: 'auto', bottom: -3 } : {}),
            }}
          >
            {i ? 'B' : 'A'}
          </span>
        ))}
      </div>
      <div className="timeAxis">
        {[0, 2, 4, 5, 6, 8, 10].map((i) => (
          <span key={i} style={{ left: `${i * 10}%` }}>
            {Number((time((i * w.span) / 10) / 16000).toFixed(3))} ms
          </span>
        ))}
      </div>
      {cursors.length > 0 ? (
        <div className="cursor" role="status">
          <strong
            title={cursors.map((offset, i) => `${i ? 'B' : 'A'}: ${time(offset)} ticks`).join(' · ')}
          >
            {cursors.length === 1
              ? `A ${elapsed(time(cursors[0]))}`
              : `Δt ${elapsed(Math.abs(cursors[1] - cursors[0]), digital)}`}
          </strong>
          {(digital && active > 1 ? [active, 0, 1] : [0, 1]).map((i) => (
            <span key={i} style={{ color: tones[i] }}>
              {!digital && cursors.length === 2 && 'Δ'}
              {probeName(probes[i])} {reading(i)}
            </span>
          ))}
          {(['rising', 'falling'] as const).map((edge) => {
            const tick = preceding[edge]
            if (tick == null) return null
            return (
              <button
                key={edge}
                className="edgeCursor"
                title={`Measure from previous ${edge} edge of ${probe.pin}`}
                onClick={() => mark([tick - w.start, cursors[0]])}
              >
                {edge === 'rising' ? '↑' : '↓'} {probe.pin}
              </button>
            )
          })}
          {zoom && (
            <button
              className="cursorZoom"
              title={zoomed ? 'Restore timebase' : 'Zoom to cursors'}
              onClick={zoom}
            >
              {zoomed ? <ZoomOut /> : <ZoomIn />}
            </button>
          )}
          <button title="Clear cursors" onClick={() => mark([])}>
            <X />
          </button>
        </div>
      ) : (
        <div
          className="measurements"
          title={
            pulse
              ? 'Last complete low → high → low → high cycle in view. Pause to mark T or High.'
              : 'Visible capture · event values held between transitions'
          }
        >
          <select
            aria-label="Measure channel"
            value={active}
            onChange={(e) => choose(+e.target.value)}
            style={{ color: tones[active] }}
          >
            {probes.map((p, i) => (
              <option key={i} value={i}>
                {probeName(p)}
              </option>
            ))}
          </select>
          {!f.cycle ? (
            <span>{idleHint ?? 'Run or step to capture'}</span>
          ) : pulse && period ? (
            <>
              <strong>{frequency(period)}</strong>
              <span>
                Duty <strong>{((100 * (pulse.fall - pulse.rise)) / period).toFixed(1)}%</strong>
              </span>
              <button
                title="Mark one period"
                disabled={!f.paused}
                onClick={() => mark([pulse.rise - w.start, pulse.next - w.start])}
              >
                T <strong>{elapsed(period)}</strong>
              </button>
              <button
                title="Mark high time"
                disabled={!f.paused}
                onClick={() => mark([pulse.rise - w.start, pulse.fall - w.start])}
              >
                High <strong>{elapsed(pulse.fall - pulse.rise)}</strong>
              </button>
              {digital && <span>{edges} edges</span>}
            </>
          ) : probe.pin === periodPin && probe.reference === 'GND' && range && edges <= 3 ? (
            <>
              <strong>
                {edges} {edges === 1 ? 'edge' : 'edges'}
              </strong>
              <span title="A period needs two rising edges with a falling edge between them. A steady level has no measured period.">
                {recorded < w.span
                  ? 'Run longer · need two rises'
                  : !edges && range.low === range.high
                    ? 'Steady in view · no period'
                    : 'Widen the timebase · need two rises'}
              </span>
            </>
          ) : edgeSpan ? (
            <>
              <span>
                <strong>{edges} edges</strong>
              </span>
              <button
                title="Mark first and last edges"
                disabled={!f.paused}
                onClick={() => mark(edgeSpan.map((t) => t - w.start))}
              >
                First → last <strong>{elapsed(edgeSpan[1] - edgeSpan[0])}</strong>
              </button>
            </>
          ) : digital ? (
            <>
              <span>
                Logic <strong>{readAt(points, w, w.end) ?? '—'}</strong>
              </span>
              <span>
                {edges} {edges === 1 ? 'edge' : 'edges'}
              </span>
            </>
          ) : range ? (
            <>
              {range.low === range.high ? (
                <strong>{voltage(range.high)}</strong>
              ) : (
                <>
                  <span>
                    Min <strong>{voltage(range.low)}</strong>
                  </span>
                  <span>
                    Max <strong>{voltage(range.high)}</strong>
                  </span>
                  {mean !== undefined && (
                    <span>
                      Mean <strong>{voltage(mean)}</strong>
                    </span>
                  )}
                </>
              )}
              {probe.reference === 'GND' && (
                <span>
                  {edges} {edges === 1 ? 'edge' : 'edges'}
                </span>
              )}
            </>
          ) : (
            <span>{readAt(points, w, w.end) === 'Z' ? 'Floating · Z' : 'No samples in view'}</span>
          )}
        </div>
      )}
      {paired && (
        <div className="intervalStats" role="group" aria-label="Voltages between cursors">
          {lanes.map(({ probe, key, stats, fit, canFit }, i) => (
            <div key={key} style={{ color: tones[i] }}>
              <b title={probeName(probe)}>{probeName(probe)}</b>
              {stats ? (
                <>
                  <span title="Time-weighted average between cursors · dotted line">
                    Mean <b>{volts(stats.mean)}</b>
                  </span>
                  <span title="Peak to peak · maximum minus minimum">
                    Vpp <b>{volts(stats.peakToPeak)}</b>
                  </span>
                  <span title="Root mean square, including DC">
                    RMS <b>{volts(stats.rms)}</b>
                  </span>
                  <button
                    title={
                      fit ? `Restore ${probeName(probe)} scale` : `Fit ${probeName(probe)} vertically`
                    }
                    aria-pressed={!!fit}
                    disabled={!canFit}
                    onClick={() => setFits(fit ? fits.filter((k) => k !== key) : [...fits, key])}
                  >
                    {fit ? 'Reset' : 'Fit'}
                  </button>
                </>
              ) : (
                <span>{cursors[0] === cursors[1] ? 'Separate cursors' : 'Incomplete interval'}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
