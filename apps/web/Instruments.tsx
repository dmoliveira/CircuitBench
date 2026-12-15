import { useEffect, useState } from 'react'
import {
  Activity,
  Binary,
  Check,
  Cpu,
  ChevronDown,
  ChevronUp,
  Download,
  Gauge,
  Maximize2,
  Minimize2,
  NotebookPen,
  SquareTerminal,
  Waypoints,
  TriangleAlert,
  Clock3,
} from 'lucide-react'
import { profiles, type Circuit, type Topology } from '../../packages/topology'
import type { Frame, Trigger } from '../../packages/runtime'
import type { Lesson } from '../../packages/lessons'
import {
  channels,
  vcd,
  capture,
  windowAt,
  timeDivisions,
  cursorWindow,
  locateEvent,
  type Probe,
  type Window,
} from '../../packages/instruments'
import { lineNote, serialNote } from '../../packages/instruments/serial'
import { adcMarker, adcNote, conversion } from '../../packages/instruments/adc'
import { potential } from '../../packages/electrical'
import { download } from './firmware'
import { current } from './Guide'
import { Meter, type MeterProps } from './Meter'
import { initialMonitor, Serial, SerialDetails } from './Serial'
import { Adc } from './Adc'
import { Spi, useSpi } from './Spi'
import { readMeter } from './multimeter'
import { mix } from './branches'
import { Scope, tones, probeName, cursorNote } from './Scope'

const tabs = [
  ['Oscilloscope', Activity],
  ['Serial monitor', SquareTerminal],
  ['Logic analyser', Binary],
  ['Multimeter', Gauge],
  ['Diagnostics', TriangleAlert],
  ['ADC samples', Cpu],
  ['SPI decoder', Waypoints],
] as const
type Props = {
  f: Frame
  c: Circuit
  t: Topology
  tab: number
  show: (i: number) => void
  hash: string
  multimeter: MeterProps
  logReading: (text: string) => void
  send: (s: string) => void
  trigger: (request?: Trigger) => void
  armed?: Trigger
  advanced: boolean
  big: boolean
  expand: () => void
  preset?: Lesson['scope']
  select: (p: string) => void
}

export function Instruments({
  f,
  c,
  t,
  tab,
  show,
  hash,
  multimeter,
  logReading,
  send,
  trigger,
  armed,
  advanced,
  big,
  expand,
  preset,
  select,
}: Props) {
  const profile = profiles[c.board],
    analogue = c.board === 'uno' && t.used.has('A0')
  const input = preset?.probes?.[0][0] ?? (analogue ? 'A0' : profile.input),
    output = preset?.probes?.[1][0] ?? (analogue ? '5V' : profile.output)
  const [a, A] = useState(input),
    [b, B] = useState(output),
    [scale, S] = useState(preset?.msPerDiv ?? 100)
  const [monitor, Monitor] = useState(initialMonitor)
  const [adcIndex, chooseAdc] = useState<number>()
  const [edge, Edge] = useState<Trigger['edge']>('rising')
  const [marks, setMarks] = useState<number[]>([]),
    [detail, setDetail] = useState<{ cycle: number; window: Window }>(),
    [saved, V] = useState<Frame>(),
    [refs, Refs] = useState(preset?.probes?.map((p) => p[1]) ?? ['GND', 'GND']),
    [additional, Additional] = useState(
      () =>
        preset?.logic ??
        t.headers
          .map(({ id }) => id)
          .filter((s) => /^(D\d|IO\d)/.test(s) && s !== input && s !== output)
          .sort((x, y) => Number(t.used.has(y)) - Number(t.used.has(x)))
          .slice(0, 6),
    )
  const pins = channels(t)
  const digital = tab === 2
  const base = windowAt(f.cycle, scale * 160000, preset?.anchored)
  const zoomed = f.paused && detail?.cycle === f.cycle ? detail.window : undefined
  const window = zoomed ?? base
  const shift = window.start - base.start
  const cursor = marks.map((n) => n - shift)
  const closer =
    f.paused && !zoomed && f.trace.length ? cursorWindow(base, marks, f.trace[0].cycle) : undefined
  const previous = saved && windowAt(saved.cycle, base.span, preset?.anchored)
  const comparison =
    previous && previous.start + shift <= previous.end
      ? {
          start: previous.start + shift,
          span: window.span,
          end: Math.min(previous.end, previous.start + shift + window.span),
        }
      : undefined
  function setCursors(offsets: number[]) {
    setMarks(offsets.map((n) => n + shift))
    if (!offsets.length) setDetail(undefined)
  }
  const traces = [a, b, ...additional]
  const probes: Probe[] = digital
    ? traces.map((pin) => ({ pin }))
    : [a, b].map((pin, i) => ({ pin, reference: refs[i] }))
  const caught = f.triggered?.pin === b && f.triggered.edge === edge
  const withRefs = !digital && (big || refs.some((pin) => pin !== 'GND'))
  const opts = [...new Set([...pins, ...traces, ...refs])].map((k) => <option key={k}>{k}</option>)
  const volts = (id: string) => potential(f.reading, t, id)
  const value = ({ pin, reference }: Probe) => {
    if (!f.cycle) return '—'
    const v = volts(pin),
      ref = volts(reference ?? 'GND')
    return v == null || ref == null ? 'Z' : (v - ref).toFixed(2)
  }
  const lamp =
    c.parts.find((p) => p.kind === 'led' || p.kind === 'rgb') ??
    c.parts.find((p) => p.kind !== 'dip') ??
    c.parts[0]
  const rgb = lamp?.kind === 'rgb' ? mix(lamp, f.reading) : undefined
  const [logged, setLogged] = useState(0)
  useEffect(() => {
    if (!logged) return
    const id = setTimeout(() => setLogged(0), 1600)
    return () => clearTimeout(id)
  }, [logged])
  const { meter, paths } = multimeter
  const adcTab = tab === 5
  const spiTab = tab === 6
  const spi = useSpi(f, spiTab)
  const spiSamples = spi.word?.samples
  const spiCursor =
    f.paused && spiSamples
      ? locateEvent(f.trace, f.cycle, spiSamples[preset?.anchored ? 7 : 0].cycle, 0.05, preset?.anchored)
      : undefined
  function markSpi() {
    if (!spiSamples || !spiCursor) return
    const { clock, select, mosi, miso } = spi.config
    if (armed && b !== select) trigger()
    A(clock)
    B(select)
    const rest = [...new Set([...additional, a, b, ...pins])].filter(
      (pin) => ![clock, select, mosi, miso].includes(pin),
    )
    Additional([mosi, miso, ...rest.slice(0, 4)])
    const view = windowAt(f.cycle, spiCursor.scale * 160000, preset?.anchored)
    const word = cursorWindow(
      view,
      [spiSamples[0].cycle - view.start, spiSamples[7].cycle - view.start],
      f.trace[0].cycle,
    )
    S(spiCursor.scale)
    setDetail(word ? { cycle: f.cycle, window: word } : undefined)
    setMarks([spiSamples[spi.bit].cycle - view.start])
    show(2)
  }
  const sample = adcTab ? conversion(f, adcIndex) : undefined
  const adcCursor = sample && adcMarker(f, sample, scale, preset?.anchored)
  const loggable =
    adcTab || spiTab || tab === 1 || tab === 3 || ((digital || tab === 0) && cursor.length > 0)
  const serialReading =
    tab === 1 ? (monitor.view === 'Text' ? lineNote(f) : serialNote(f, monitor.selected)) : undefined
  const timing = tab === 1 && monitor.view === 'Timing'
  const byteIndex = monitor.selected == null ? f.serial.length - 1 : monitor.selected - f.serialDropped
  const marker =
    timing && f.paused && f.serial[byteIndex]
      ? locateEvent(f.trace, f.cycle, f.serial[byteIndex].cycle, scale, preset?.anchored)
      : undefined
  const noCurrent = tab === 3 && meter.current && (!f.cycle || !paths.some((p) => p.id === meter.branch))
  function log() {
    if (spiTab) {
      if (!spi.note) return
      logReading(spi.note)
    } else if (adcTab) {
      if (!sample) return
      logReading(adcNote(sample))
    } else if (tab === 1) {
      if (!serialReading) return
      logReading(serialReading)
    } else if (tab === 3) {
      const { display, detail, branch } = readMeter(c, t, f, meter, paths)
      const source = branch ? `${branch.name} · ${detail}` : detail
      logReading(
        f.cycle
          ? `[${f.cycle / 16000} ms] ${source}: ${display}`
          : `[Power off] ${meter.positive} ↔ ${meter.negative}: ${display} · ${detail}`,
      )
    } else logReading(cursorNote(f, window, probes, cursor))
    setLogged((n) => n + 1)
  }
  return (
    <section className="tray">
      <div className="trayNav">
        <div className="trayTabs">
          {tabs.map(([name, Icon], i) =>
            i >= 5 && c.board !== 'uno' ? null : (
              <button
                key={name}
                title={name}
                aria-label={name}
                aria-pressed={tab === i}
                onClick={() => show(i)}
                className={tab === i ? 'active' : ''}
              >
                <Icon />
                <span>{i === 5 ? 'ADC' : i === 6 ? 'SPI' : name}</span>
                {i === 4 && f.reading.faults.length > 0 && <em>{f.reading.faults.length}</em>}
              </button>
            ),
          )}
        </div>
        <div className="trayTools">
          {loggable && (
            <button
              className="logReading"
              aria-label="Log reading"
              title={
                tab === 1
                  ? monitor.view === 'Text'
                    ? 'Log last complete line (ending in LF)'
                    : 'Log the selected transmit byte'
                  : 'Add reading to lab notes'
              }
              onClick={log}
              disabled={
                noCurrent ||
                (tab === 1 && !serialReading) ||
                (adcTab && !sample) ||
                (spiTab && !spi.note)
              }
            >
              {logged ? <Check /> : <NotebookPen />}
              <span aria-live="polite">{logged ? 'Logged' : 'Log reading'}</span>
            </button>
          )}
          <button
            title={digital ? 'Export VCD' : 'Export trace JSON'}
            disabled={!f.trace.length}
            onClick={() =>
              digital
                ? download('logic.vcd', vcd(f.trace, [...new Set(traces)], f.cycle))
                : download(
                    'circuitbench.json',
                    capture(f, c.board, hash, { probes, window, cursors: cursor }),
                    'application/json',
                  )
            }
          >
            <Download />
          </button>
          <button title={big ? 'Reduce instruments' : 'Expand instruments'} onClick={expand}>
            {big ? <Minimize2 /> : <Maximize2 />}
          </button>
          <button
            title={tab < 0 ? 'Show instruments' : 'Collapse instruments'}
            onClick={() => show(tab < 0 ? 0 : -1)}
          >
            {tab < 0 ? <ChevronUp /> : <ChevronDown />}
          </button>
        </div>
      </div>
      {tab >= 0 && (
        <div className="trayBody">
          {(tab === 0 || digital) && (
            <div className="scope">
              <div
                className={`channelControls${digital && big ? ' eight' : ''}${withRefs ? ' differential' : ''}`}
              >
                {traces.slice(0, digital && big ? 8 : 2).map((pin, i) => (
                  <div className="scopeChannel" key={i} style={{ color: tones[i] }}>
                    <b>CH{i + 1}</b>
                    <select
                      aria-label={`Channel ${i + 1}`}
                      value={pin}
                      onChange={(e) => {
                        const next = e.target.value
                        if (i === 0) A(next)
                        else if (i === 1) {
                          if (armed) trigger()
                          B(next)
                        } else {
                          const copy = additional.slice()
                          copy[i - 2] = next
                          Additional(copy)
                        }
                      }}
                    >
                      {opts}
                    </select>
                    {withRefs && (
                      <>
                        <b>−</b>
                        <select
                          aria-label={`Channel ${i + 1} reference`}
                          value={refs[i]}
                          onChange={(e) => {
                            const next = refs.slice()
                            next[i] = e.target.value
                            Refs(next)
                          }}
                        >
                          {opts}
                        </select>
                      </>
                    )}
                  </div>
                ))}
                <label>
                  <Clock3 />
                  <select
                    aria-label="Time per division"
                    value={window.span / 160000}
                    onChange={(e) => {
                      S(+e.target.value)
                      setCursors([])
                    }}
                  >
                    {timeDivisions.map((n) => (
                      <option key={n} value={n}>
                        {n < 1 ? n * 1000 + ' µs' : n + ' ms'}/div
                      </option>
                    ))}
                  </select>
                </label>
                {(advanced || big || armed || caught) && (
                  <div className="trigger">
                    <button
                      title={`Trigger edge: ${edge}. Switch to ${edge === 'rising' ? 'falling' : 'rising'}`}
                      onClick={() => {
                        const next = edge === 'rising' ? 'falling' : 'rising'
                        Edge(next)
                        if (armed) trigger({ pin: b, edge: next })
                      }}
                    >
                      {edge === 'rising' ? '↑' : '↓'}
                    </button>
                    <button
                      className={armed ? 'lit' : caught ? 'caught' : ''}
                      aria-pressed={!!armed}
                      title={armed ? 'Disarm trigger' : `Pause on the next ${edge} logic edge of ${b}`}
                      onClick={() => trigger(armed ? undefined : { pin: b, edge })}
                    >
                      {b} {armed ? 'armed' : caught ? 'caught' : 'trigger'}
                    </button>
                  </div>
                )}
              </div>
              <Scope
                {...{ f, probes, window, saved, comparison, setCursors }}
                zoomed={!!zoomed}
                zoom={
                  zoomed
                    ? () => setDetail(undefined)
                    : closer
                      ? () => setDetail({ cycle: f.cycle, window: closer })
                      : undefined
                }
                supply={profile.logic}
                initialChannel={preset?.channel ?? (analogue ? 0 : 1)}
                cursors={cursor}
              />
            </div>
          )}
          {tab === 1 && (
            <Serial
              f={f}
              uno={c.board === 'uno'}
              state={monitor}
              change={Monitor}
              send={send}
              expanded={big}
              mark={
                marker
                  ? () => {
                      S(marker.scale)
                      setDetail(undefined)
                      setMarks([marker.offset])
                      show(0)
                    }
                  : undefined
              }
            />
          )}
          {tab === 3 && <Meter {...multimeter} {...{ f, c, t }} />}
          {tab === 4 && (
            <div className="diagnostics">
              {f.reading.faults.map((s) => (
                <p className="fault" key={s}>
                  {s}
                </p>
              ))}
              <p>
                {f.error ||
                  (!f.cycle
                    ? 'Power off. Run to check driven nets.'
                    : !f.reading.faults.length
                      ? 'No active electrical warnings.'
                      : '')}
              </p>
              <p>
                {profiles[c.board].engine} · {f.cycle} ticks · {f.trace.length} states{' '}
                {f.gap ? '· earlier events truncated' : ''} · KCL {f.reading.residual.toExponential(2)} A
              </p>
              <p>
                Nominal supply · generic components ·{' '}
                {c.board === 'uno' ? 'instruction boundaries' : 'teaching steps'} · ideal voltage probes
                · serial callbacks
              </p>
            </div>
          )}
          {spiTab ? (
            <Spi f={f} pins={pins} state={spi} mark={spiCursor ? markSpi : undefined} />
          ) : adcTab ? (
            <Adc
              f={f}
              selected={adcIndex}
              choose={chooseAdc}
              expanded={big}
              mark={
                sample && adcCursor
                  ? (interval) => {
                      A(sample.pin)
                      Refs(['GND', refs[1]])
                      S(adcCursor.scale)
                      setDetail(undefined)
                      setMarks(interval ? [adcCursor.hold, adcCursor.ready] : [adcCursor.hold])
                      show(0)
                    }
                  : undefined
              }
            />
          ) : timing || (tab === 1 && !c.parts.length) ? (
            <SerialDetails f={f} index={byteIndex} expand={timing && !big ? expand : undefined} />
          ) : (
            <div className="readouts">
              <div className="eyebrow">
                Live readings {f.gap && <span title="Older events outside display ring">· clipped</span>}
              </div>
              {probes.slice(0, 2).map((p, i) => (
                <button key={i} onClick={() => select(p.pin)}>
                  <i style={{ background: tones[i] }} />
                  {probeName(p)}
                  <strong>
                    {value(p)} <small>V</small>
                  </strong>
                </button>
              ))}
              {lamp && (
                <button onClick={() => select(lamp.id)} title={rgb && `Total current · ${rgb.name}`}>
                  <i />
                  {lamp.id}
                  {rgb && ' ∑'}
                  <strong>
                    {f.cycle ? current(rgb?.sum ?? f.reading.amps[lamp.id]).split(' ')[0] : '—'}{' '}
                    <small>mA</small>
                  </strong>
                </button>
              )}
              {(advanced || big) && (
                <button
                  className="compare"
                  disabled={!f.cycle && !saved}
                  onClick={() => V(saved ? undefined : f)}
                >
                  {saved ? 'Clear reference' : 'Pin reference trace'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
