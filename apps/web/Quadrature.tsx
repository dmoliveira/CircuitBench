import { useMemo, useState } from 'react'
import { Binary, ChevronLeft, ChevronRight, FileDown } from 'lucide-react'
import type { Frame } from '../../packages/runtime'
import {
  quadrature,
  phaseCsv,
  phaseNote,
  signed,
  unoPhases,
} from '../../packages/instruments/quadrature'
import { TraceWave } from './Bus'
import { download } from './firmware'
import { tones } from './Scope'

const stableTicks = 16000
export function useQuadrature(f: Frame, enabled: boolean, uno: boolean) {
  const [config, configure] = useState(uno ? unoPhases : { a: 'IO5', b: 'IO4' })
  const [hold, setHold] = useState(0)
  const [tick, choose] = useState<number>()
  const [detail, zoom] = useState(false)
  const [raw, stable] = useMemo(() => {
    const trace = enabled ? f.trace : []
    return [quadrature(trace, f.cycle, config), quadrature(trace, f.cycle, config, stableTicks)]
  }, [enabled, f.trace, f.cycle, config])
  const capture = hold ? stable : raw
  const { edges } = capture
  const index = tick === undefined ? edges.length - 1 : edges.findIndex((e) => e.cycle === tick)
  const edge = edges[index]
  const note = edge && phaseNote(config, edge, hold, f.gap)
  return {
    config,
    configure,
    raw,
    stable,
    capture,
    hold,
    setHold,
    detail,
    zoom,
    tick,
    choose,
    index,
    edge,
    note,
  }
}

export function Quadrature({
  f,
  pins,
  state,
  mark,
}: {
  f: Frame
  pins: string[]
  state: ReturnType<typeof useQuadrature>
  mark?: () => void
}) {
  const { config, configure, capture, hold, setHold, tick, choose, index, edge, detail, zoom } = state
  const { edges, gaps, skips, pending, total, fault } = capture
  const options = [...new Set([...pins, config.a, config.b])].map((pin) => (
    <option key={pin}>{pin}</option>
  ))
  const first = Math.max(0, Math.min(index - 1, edges.length - 4))
  // Keep a selected edge visible across new frames. Signal paths are the
  // measured wires, even with the stable filter on; only markers are filtered.
  const span = (detail ? 2 : 20) * 16000
  const centre = edge?.cycle ?? f.cycle
  const start = Math.max(0, Math.round(centre - span * (tick === undefined ? 0.8 : 0.5)))
  const w = { start, span, end: Math.min(start + span, f.cycle) }
  const visible = edges.filter((e) => e.cycle >= start && e.cycle <= w.end)
  const direction = !edge?.delta ? 'SKIP' : edge.delta > 0 ? 'CW' : 'CCW'
  const prior = edges[index - 1]
  const interval = prior && prior.gaps === edge.gaps ? (edge.cycle - prior.cycle) / 16 : undefined
  const warning =
    fault ??
    (tick !== undefined && !edge
      ? 'This edge has left the trace. Choose Latest.'
      : skips || gaps
        ? `${skips} ambiguous jumps · ${gaps} signal gaps. Unknown motion excluded.`
        : '')
  return (
    <div className="spiInstrument phaseInstrument">
      <div className="spiBar">
        <strong>Encoder</strong>
        {[0, stableTicks].map((n) => (
          <button
            key={n}
            aria-pressed={hold === n}
            onClick={() => {
              setHold(n)
              choose(undefined)
            }}
          >
            {n ? '1 ms stable' : 'Raw'} <b>{(n ? state.stable : state.raw).edges.length}</b>
          </button>
        ))}
        <output>
          {f.gap ? 'Retained · ' : ''}
          {signed(total)} net steps · {signed(total / 4)} {Math.abs(total) === 4 ? 'click' : 'clicks'}
        </output>
        <div className="spacer" />
        <button
          title="Export encoder CSV"
          disabled={!edges.length}
          onClick={() => download('encoder.csv', phaseCsv(config, edges, hold, f.gap), 'text/csv')}
        >
          <FileDown />
          CSV
        </button>
      </div>
      <div className="spiPanels">
        <div className="spiCapture">
          <div className="spiWires">
            {(['a', 'b'] as const).map((key, i) => (
              <label key={key} style={{ color: tones[i] }}>
                {key.toUpperCase()}
                <select
                  aria-label={`Encoder ${key.toUpperCase()}`}
                  value={config[key]}
                  onChange={(e) => {
                    configure({ ...config, [key]: e.target.value })
                    choose(undefined)
                  }}
                >
                  {options}
                </select>
              </label>
            ))}
          </div>
          {edge ? (
            <TraceWave
              f={f}
              w={w}
              pins={[config.a, config.b]}
              points={visible}
              description={`Measured A and B, ${span / 16000} ms window. Select a transition below.`}
              highlight={(point) => (point === edge ? 'selected' : 'related')}
              pick={(point) => choose(point.cycle)}
            />
          ) : (
            <div className="spiEmpty">
              <strong>
                {!f.cycle
                  ? 'Which contact closes first?'
                  : `A:B = ${f.reading.logic[config.a] ?? 'Z'}${f.reading.logic[config.b] ?? 'Z'}`}
              </strong>
              <span>
                {!f.cycle
                  ? 'Press Step beside Run, then turn the knob one click.'
                  : 'Waiting for a change on A or B. Both wires need a defined level.'}
              </span>
            </div>
          )}
        </div>
        <div className="spiData">
          {edge ? (
            <>
              <div className="spiStamp">
                <strong>
                  {edge.before} → {edge.after} · {direction}
                </strong>
                <span>Σ {signed(edge.total)} steps</span>
                <button disabled={tick === undefined} onClick={() => choose(undefined)}>
                  Latest
                </button>
              </div>
              <div className="spiWords">
                <button
                  aria-label="Previous transition"
                  disabled={!index}
                  onClick={() => choose(edges[index - 1].cycle)}
                >
                  <ChevronLeft />
                </button>
                {edges.slice(first, first + 4).map((e, i) => (
                  <button
                    key={e.cycle}
                    aria-pressed={e === edge}
                    aria-label={`Transition ${first + i + 1}: ${e.before} to ${e.after}`}
                    onClick={() => choose(e.cycle)}
                  >
                    {e.after} {e.delta ? (e.delta > 0 ? '↻' : '↺') : '×'}
                  </button>
                ))}
                <button
                  aria-label="Next transition"
                  disabled={index === edges.length - 1}
                  onClick={() => choose(edges[index + 1].cycle)}
                >
                  <ChevronRight />
                </button>
              </div>
              <div className="spiStamp">
                {index + 1}/{edges.length} · tick {edge.cycle}
                <button title="Change encoder time window" onClick={() => zoom(!detail)}>
                  {detail ? '2' : '20'} ms
                </button>
                <button title="Mark transition in Logic analyser" disabled={!mark} onClick={mark}>
                  <Binary /> Logic
                </button>
              </div>
            </>
          ) : (
            <div className="spiEmpty">
              <strong>Clockwise · 11 → 01 → 00 → 10 → 11</strong>
              <span>
                Read A first, B second. Each pair changes by one bit. Reverse the order to turn
                counterclockwise.
              </span>
              {tick !== undefined && <button onClick={() => choose(undefined)}>Latest</button>}
            </div>
          )}
        </div>
      </div>
      <div className="spiStatus">
        <span className={warning ? 'fault' : ''}>
          {f.gap && 'Retained only · '}
          {warning ||
            (pending
              ? 'Waiting for 1 ms of stability.'
              : hold
                ? 'Raw wires · markers show the start of each stable level.'
                : 'Four steps per click. Enable Bounce to compare raw and stable counts.')}
        </span>
        {edge && (
          <time>
            {edge.cycle / 16000} ms {interval !== undefined && `· Δ ${interval} µs`}
          </time>
        )}
      </div>
    </div>
  )
}
