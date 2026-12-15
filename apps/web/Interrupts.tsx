import { useMemo, useState } from 'react'
import { Binary, BookOpen, ChevronLeft, ChevronRight, FileDown } from 'lucide-react'
import {
  interruptCsv,
  interruptNote,
  interruptTiming,
  markers,
  methodNames,
  methods,
  responseDelay,
  workSetting,
  type Method,
} from '../../packages/instruments/interrupts'
import { completeLines } from '../../packages/instruments/serial'
import type { Frame } from '../../packages/runtime'
import { TraceWave } from './Bus'
import { download } from './firmware'
import { tones } from './Scope'

const pins = ['D2', 'D3', 'D11', 'D10', 'D12']
const labels = ['A', 'B', 'ISR', 'Poll', 'Read']

export function useInterrupts(f: Frame, enabled: boolean) {
  const [tick, choose] = useState<number>()
  const [zoom, magnify] = useState(false)
  const result = useMemo(
    () => interruptTiming(enabled ? f.trace : [], f.cycle),
    [enabled, f.trace, f.cycle],
  )
  const { intervals } = result
  const index = tick === undefined ? intervals.length - 1 : intervals.findIndex((e) => e.cycle === tick)
  const edge = intervals[index]
  const note = edge && interruptNote(result, edge, f.gap)
  return { result, tick, choose, zoom, magnify, index, edge, note }
}

export function Interrupts({
  f,
  state,
  replays,
  mark,
}: {
  f: Frame
  state: ReturnType<typeof useInterrupts>
  replays: () => void
  mark?: (m: Method) => void
}) {
  const { result, tick, choose, zoom, magnify, index, edge } = state
  const { intervals, polls, gaps, fault, readsInterrupted } = result
  const lastLine = completeLines(f, 1)[0]?.text
  const setting = workSetting(f.reading.logic)
  const n = intervals.length
  const retained = f.gap ? 'Retained · ' : ''
  const expired = tick !== undefined && !edge
  // Fit a single click or the longer aliasing experiment. During a live
  // run keep a bounded window around the selected input, even while idle.
  const span = zoom
    ? 1600
    : n && intervals[n - 1].cycle - intervals[0].cycle > 16 * 16000
      ? 64 * 16000
      : 24 * 16000
  const centre = edge?.cycle ?? f.cycle
  const start = Math.max(
    0,
    Math.min(f.cycle - span, centre - Math.round(span * (zoom ? 0.3 : tick === undefined ? 0.8 : 0.5))),
  )
  const w = { start, span, end: Math.min(f.cycle, start + span) }
  const points = intervals.filter((e) => e.cycle >= start && e.cycle <= w.end)
  const warning =
    fault ||
    (expired
      ? 'That edge has left the trace. Choose Latest.'
      : gaps
        ? `${gaps} input gaps. Pairing restarts after each gap.`
        : '')
  return (
    <div className="spiInstrument irqInstrument">
      <div className="spiBar">
        <strong>Interrupts</strong>
        <span title="Delay selected by the present D4 and D5 levels">
          {setting === undefined ? 'D4/D5' : `${setting} ms set`}
        </span>
        <span className="readCount">{readsInterrupted ? 'D12 gap' : `${polls.length} reads`}</span>
        <output title="Last complete Serial line">{lastLine && `TX · ${lastLine}`}</output>
        <div className="spacer" />
        <button onClick={replays} title="Open the six notebook replays">
          <BookOpen /> Replays
        </button>
        <button
          title="Export interrupt timing CSV"
          disabled={!n}
          onClick={() => download('interrupts.csv', interruptCsv(intervals, f.gap), 'text/csv')}
        >
          <FileDown /> CSV
        </button>
      </div>
      <div className="spiPanels">
        <div className="spiCapture">
          <div className="spiWires">
            {pins.map((pin, i) => (
              <span key={pin} style={{ color: tones[i] }}>
                {labels[i]} <b>{pin}</b>
              </span>
            ))}
          </div>
          {f.cycle ? (
            <TraceWave
              f={f}
              w={w}
              pins={pins}
              points={points}
              description="A, B, interrupt marker, polling marker and foreground reads. Pick an input change."
              highlight={(e) => (e === edge ? 'selected' : 'related')}
              pick={(e) => choose(e.cycle)}
            />
          ) : (
            <div className="spiEmpty">
              <strong>One turn, two counters</strong>
              <span>Step 1 ms, then tap CW. Or open Replays to compare six recorded turns.</span>
            </div>
          )}
        </div>
        <div className="spiData">
          {edge ? (
            <>
              <div className="spiStamp irqPicker">
                <button
                  aria-label="Previous input change"
                  disabled={!index}
                  onClick={() => choose(intervals[index - 1].cycle)}
                >
                  <ChevronLeft />
                </button>
                <select
                  aria-label="Input change"
                  value={edge.cycle}
                  onChange={(e) => choose(Number(e.target.value))}
                >
                  {intervals.map((e, i) => (
                    <option key={e.cycle} value={e.cycle}>
                      #{i + 1} · {e.before} → {e.after}
                    </option>
                  ))}
                </select>
                <button
                  aria-label="Next input change"
                  disabled={index === n - 1}
                  onClick={() => choose(intervals[index + 1].cycle)}
                >
                  <ChevronRight />
                </button>
                <button disabled={tick === undefined} onClick={() => choose(undefined)}>
                  Latest
                </button>
                <button title="Change interrupt time window" onClick={() => magnify(!zoom)}>
                  {zoom ? '100 µs' : `${span / 16000} ms`}
                </button>
              </div>
              {methods.map((m) => (
                <div className="irqRow" key={m}>
                  <strong style={{ color: tones[pins.indexOf(markers[m])] }}>
                    {methodNames[m]} {markers[m]}
                  </strong>
                  <span title="Input intervals with one marker / all input changes">
                    {result[m]}/{n}
                  </span>
                  <span
                    title={edge[m].tick !== undefined ? `${edge[m].tick - edge.cycle} ticks` : undefined}
                  >
                    {responseDelay(edge, m)}
                  </span>
                  <button
                    title={`Measure ${methodNames[m]} delay in Logic`}
                    disabled={!mark || edge[m].tick === undefined}
                    onClick={() => mark?.(m)}
                  >
                    <Binary /> Logic
                  </button>
                </div>
              ))}
            </>
          ) : (
            <div className="spiEmpty">
              <strong>{expired ? 'Selection expired' : 'Can the loop miss a whole click?'}</strong>
              <span>
                D12 toggles on every read. D10 and D11 toggle only when polling or the interrupt handler
                sees a new pair.
              </span>
              {expired && <button onClick={() => choose(undefined)}>Latest</button>}
            </div>
          )}
        </div>
      </div>
      <div className="spiStatus">
        <span className={warning ? 'fault' : ''}>
          {retained}
          {warning ||
            (edge
              ? `One marker before the next change or capture end · ${edge.readGap ? 'D12 uncertain' : `${edge.reads} D12 ${edge.reads === 1 ? 'read' : 'reads'} here`}`
              : 'BusyTurns · Red LED: polling. Green LED: interrupt service routine (ISR).')}
        </span>
        {edge && <time title={`Input: ${edge.cycle} ticks`}>{edge.cycle / 16000} ms</time>}
        {lastLine && (
          <output className="shortTx" title="Last complete Serial line">
            TX · {lastLine}
          </output>
        )}
      </div>
    </div>
  )
}
