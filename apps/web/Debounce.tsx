import { useMemo, useState } from 'react'
import {
  Binary,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FlaskConical,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  contactCsv,
  contactNote,
  debounce,
  holdTimes,
  type ContactEdge,
} from '../../packages/instruments/debounce'
import type { Frame } from '../../packages/runtime'
import { TraceWave } from './Bus'
import { download } from './firmware'
import { tones } from './Scope'

const pins = ['D2', 'D8', 'ideal']
const decision = {
  changed: 'Switch',
  unchanged: 'Already there',
  short: 'Too short',
  waiting: 'Waiting',
  unknown: 'Input gap',
}
const missing = {
  none: 'No edge',
  multiple: 'Multiple edges',
  opposite: 'Opposite edge',
  coincident: 'Same tick',
  unknown: 'Output gap',
  paired: '',
}
function duration(ticks: number) {
  return ticks < 16000 ? `${ticks / 16} µs` : `${Number((ticks / 16000).toFixed(4))} ms`
}

export function useDebounce(f: Frame, enabled: boolean) {
  const [tick, choose] = useState<number>()
  const [hold, setHold] = useState(20)
  const [zoom, magnify] = useState(false)
  const result = useMemo(
    () => debounce(enabled ? f.trace : [], f.cycle, hold),
    [f.trace, f.cycle, hold, enabled],
  )
  const { intervals } = result
  const index = tick == null ? intervals.length - 1 : intervals.findIndex((e) => e.cycle === tick)
  const edge = intervals[index]
  const note = edge && contactNote(result, edge, f.gap)
  return { tick, choose, hold, setHold, zoom, magnify, result, index, edge, note }
}

function Timing({ edge, mark }: { edge: ContactEdge; mark?: () => void }) {
  const { cycle, input, until, ideal, response, boundary } = edge
  return (
    <>
      <div className="contactRow">
        <strong style={{ color: tones[0] }}>D2 {input ? 'high' : 'low'}</strong>
        <span title={`${until - cycle} ticks`}>
          {boundary === 'end' ? '≥ ' : ''}
          {duration(until - cycle)}
        </span>
        <span>{boundary === 'end' ? 'so far' : boundary === 'gap' ? 'to gap' : 'to next edge'}</span>
      </div>
      <div className="contactRow">
        <strong style={{ color: tones[1] }}>D8 delay</strong>
        <span title={response == null ? undefined : `${response - cycle} ticks`}>
          {response == null ? missing[edge.observed] : duration(response - cycle)}
        </span>
        <button
          title={
            mark
              ? 'Measure D2 to D8 delay in Logic'
              : 'Pause on a single matching D8 edge to mark the delay'
          }
          onClick={mark}
          disabled={!mark}
        >
          <Binary /> Logic
        </button>
      </div>
      <div className="contactRow">
        <strong style={{ color: tones[2] }}>Ideal</strong>
        <span>{ideal == null ? decision[edge.decision] : `Switch ${input ? 'low' : 'high'}`}</span>
        <span title={ideal == null ? undefined : `tick ${ideal}`}>
          {ideal == null ? '—' : `+${duration(ideal - cycle)}`}
        </span>
      </div>
    </>
  )
}

export function Debounce({
  f,
  state,
  mark,
  check,
  replays,
}: {
  f: Frame
  state: ReturnType<typeof useDebounce>
  mark?: () => void
  check?: () => void
  replays: () => void
}) {
  const { result, tick, choose, index, edge, zoom, magnify, hold, setHold } = state
  const { samples, model, actual, predicted, intervals, edited, gaps } = result
  const n = intervals.length
  const counts = [n, actual, predicted]
  const expired = tick != null && !edge
  const last = intervals.at(-1)?.cycle ?? f.cycle
  const first = intervals[0]?.cycle ?? last
  // Fit the complete contact train plus the last decision. Bound a
  // long live recording around the selected edge instead of crushing it.
  const fit = Math.ceil((last - first) / 160000) * 10 + 60
  const span = (zoom ? 10 : Math.min(500, fit)) * 16000
  const centre = edge?.cycle ?? last
  const left = zoom ? centre - 120000 : fit > 500 ? centre - span / 2 : first - 80000
  const start = Math.max(0, Math.min(f.cycle - span, left))
  const w = { start, span, end: Math.min(f.cycle, start + span) }
  const points = intervals.filter((e) => e.cycle >= start && e.cycle <= w.end)
  const warning = [
    edited && 'Since wiring edit',
    f.gap && 'Retained trace only',
    gaps && `${gaps} signal gaps`,
    f.cycle && typeof f.reading.logic.D2 !== 'number' && 'Check D2 bias',
    f.cycle && typeof f.reading.logic.D8 !== 'number' && 'Check D8 drive',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="spiInstrument contactInstrument">
      <div className="spiBar">
        <strong>Debounce</strong>
        <label>
          Ideal hold
          <select
            aria-label="Ideal hold time"
            value={hold}
            onChange={(e) => setHold(Number(e.target.value))}
          >
            {holdTimes.map((ms) => (
              <option key={ms} value={ms}>
                {ms} ms
              </option>
            ))}
          </select>
        </label>
        <div className="spacer" />
        <button onClick={replays} title="Open the five contact replays">
          <BookOpen /> Replays
        </button>
        <button
          disabled={!n}
          title="Export debounce CSV"
          onClick={() => download('debounce.csv', contactCsv(result, f.gap), 'text/csv')}
        >
          <FileDown /> CSV
        </button>
      </div>
      <div className="spiPanels">
        <div className="spiCapture">
          <div className="spiWires" aria-label="Change counts">
            {['D2', 'D8', 'Ideal'].map((label, i) => (
              <span key={label} style={{ color: tones[i] }}>
                {label} <b>{counts[i]}</b>
              </span>
            ))}
          </div>
          {n ? (
            <TraceWave
              f={f}
              w={w}
              traces={{ D2: samples, D8: samples, ideal: model }}
              pins={pins}
              points={points}
              description={`Measured D2: ${n} changes, measured D8: ${actual}, ideal filter: ${predicted}. Choose a D2 change.`}
              highlight={(e) => (e === edge ? 'selected' : undefined)}
              pick={(e) => choose(e.cycle)}
            />
          ) : (
            <div className="spiEmpty">
              <strong>Can one press become many?</strong>
              <span>
                Run and hold the button, or try Replays → 02 Bounce. Compare measured D2 and D8 with the
                ideal filter.
              </span>
            </div>
          )}
        </div>
        <div className="spiData">
          {edge ? (
            <>
              <div className="spiStamp irqPicker">
                <button
                  aria-label="Previous D2 edge"
                  disabled={!index}
                  onClick={() => choose(intervals[index - 1].cycle)}
                >
                  <ChevronLeft />
                </button>
                <select
                  aria-label="D2 change"
                  value={edge.cycle}
                  onChange={(e) => choose(Number(e.target.value))}
                >
                  {intervals.map((e, i) => (
                    <option key={e.cycle} value={e.cycle}>
                      #{i + 1} {e.input ? '↑' : '↓'} · {duration(e.cycle)}
                    </option>
                  ))}
                </select>
                <button
                  aria-label="Next D2 edge"
                  disabled={index === n - 1}
                  onClick={() => choose(intervals[index + 1].cycle)}
                >
                  <ChevronRight />
                </button>
                <button onClick={() => choose(undefined)} disabled={tick == null}>
                  Latest
                </button>
              </div>
              <Timing edge={edge} mark={mark} />
            </>
          ) : (
            <div className="spiEmpty">
              <strong>{expired ? 'Selection expired' : 'Three lanes · change counts'}</strong>
              <span>
                D2 goes low on contact. D8 is the sketch output. Ideal switches after D2 stays at its new
                level for the chosen hold time.
              </span>
              {expired && <button onClick={() => choose(undefined)}>Latest</button>}
            </div>
          )}
        </div>
      </div>
      <div className="spiStatus">
        <span className={warning ? 'fault' : ''}>
          {n > 0 && <time>{span / 16000} ms view · </time>}
          {warning || 'Ideal hold changes only the prediction.'}
        </span>
        {n > 0 && (
          <button
            title={zoom ? 'Fit the contact train' : 'Zoom to 10 ms around this edge'}
            onClick={() => magnify(!zoom)}
          >
            {zoom ? <ZoomOut /> : <ZoomIn />}
            {zoom ? 'Fit' : '10 ms'}
          </button>
        )}
        {check && (
          <button
            aria-label="Check debounce"
            title="Check this circuit against four press patterns"
            onClick={check}
          >
            <FlaskConical /> Check
          </button>
        )}
      </div>
    </div>
  )
}
