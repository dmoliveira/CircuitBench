import { useEffect, useState } from 'react'
import {
  Activity,
  Binary,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Gauge,
  Maximize2,
  Minimize2,
  NotebookPen,
  SquareTerminal,
  TriangleAlert,
  Send,
  Clock3,
} from 'lucide-react'
import { profiles, type Circuit, type Topology } from '../../packages/topology'
import type { Frame, Trigger } from '../../packages/runtime'
import type { Lesson } from '../../packages/lessons'
import { channels, vcd, capture, windowAt, type Probe } from '../../packages/instruments'
import { potential } from '../../packages/electrical'
import { download } from './firmware'
import { current } from './Guide'
import { Meter, type MeterProps } from './Meter'
import { readMeter } from './multimeter'
import { mix } from './branches'
import { Scope, tones, probeName, cursorNote } from './Scope'

const tabs = [
  ['Oscilloscope', Activity],
  ['Serial monitor', SquareTerminal],
  ['Logic analyser', Binary],
  ['Multimeter', Gauge],
  ['Diagnostics', TriangleAlert],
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
  const [hex, H] = useState(false),
    [line, L] = useState(''),
    [newline, N] = useState('\n'),
    [edge, Edge] = useState<Trigger['edge']>('rising')
  const [cursor, U] = useState<number[]>([]),
    [saved, V] = useState<Frame>(),
    [refs, Refs] = useState(preset?.probes?.map((p) => p[1]) ?? ['GND', 'GND']),
    [additional, Additional] = useState(() =>
      t.headers
        .map(({ id }) => id)
        .filter((s) => /^(D\d|IO\d)/.test(s) && s !== input && s !== output)
        .sort((x, y) => Number(t.used.has(y)) - Number(t.used.has(x)))
        .slice(0, 6),
    )
  const pins = channels(t)
  const digital = tab === 2
  const window = windowAt(f.cycle, scale * 160000, preset?.anchored)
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
  const bytes = f.serial.map((u) => u.byte)
  const [logged, setLogged] = useState(0)
  useEffect(() => {
    if (!logged) return
    const id = setTimeout(() => setLogged(0), 1600)
    return () => clearTimeout(id)
  }, [logged])
  const { meter, paths } = multimeter
  const loggable = tab === 3 || ((digital || tab === 0) && cursor.length > 0)
  const noCurrent = tab === 3 && meter.current && (!f.cycle || !paths.some((p) => p.id === meter.branch))
  function log() {
    if (tab === 3) {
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
          {tabs.map(([name, Icon], i) => (
            <button
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={tab === i}
              onClick={() => show(i)}
              className={tab === i ? 'active' : ''}
            >
              <Icon />
              <span>{name}</span>
              {i === 4 && f.reading.faults.length > 0 && <em>{f.reading.faults.length}</em>}
            </button>
          ))}
        </div>
        <div className="trayTools">
          {loggable && (
            <button
              className="logReading"
              aria-label="Log reading"
              title="Add reading to lab notes"
              onClick={log}
              disabled={noCurrent}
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
                    value={scale}
                    onChange={(e) => {
                      S(+e.target.value)
                      U([])
                    }}
                  >
                    {[0.001, 0.01, 0.1, 0.5, 1, 5, 10, 20, 50, 100, 200, 500, 1000].map((n) => (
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
                {...{ f, probes, window, saved }}
                anchored={!!preset?.anchored}
                supply={profile.logic}
                initialChannel={preset?.channel ?? (analogue ? 0 : 1)}
                cursors={cursor}
                setCursors={U}
              />
            </div>
          )}
          {tab === 1 && (
            <div className="terminal">
              <div className="terminalTop">
                <span>
                  {c.board === 'uno' ? `${f.baud || '—'} baud · byte events` : 'Teaching model · text'}
                </span>
                <button onClick={() => H(!hex)}>{hex ? 'Show text' : 'Show hex'}</button>
              </div>
              <pre
                ref={(n) => {
                  if (n) n.scrollTop = n.scrollHeight
                }}
              >
                {hex
                  ? bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ')
                  : new TextDecoder().decode(new Uint8Array(bytes)) || 'Waiting for serial output…'}
              </pre>
              {c.board === 'uno' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    send(line + newline)
                    L('')
                  }}
                >
                  <input
                    maxLength={250}
                    aria-label="Serial input"
                    placeholder="Send to RX · try the Serial echo example"
                    value={line}
                    onChange={(e) => L(e.target.value)}
                  />
                  <select aria-label="Line ending" value={newline} onChange={(e) => N(e.target.value)}>
                    <option value="">None</option>
                    <option value={'\n'}>LF</option>
                    <option value={'\r\n'}>CRLF</option>
                  </select>
                  <button disabled={!f.cycle}>
                    <Send />
                    Send
                  </button>
                </form>
              )}
            </div>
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
        </div>
      )}
    </section>
  )
}
