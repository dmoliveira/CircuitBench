import { useState } from 'react'
import {
  Activity,
  Binary,
  ChevronDown,
  ChevronUp,
  Download,
  Gauge,
  Maximize2,
  Minimize2,
  SquareTerminal,
  TriangleAlert,
  Send,
  Clock3,
} from 'lucide-react'
import { profiles, type Circuit, type Topology } from '../../packages/topology'
import type { Frame } from '../../packages/runtime'
import { channels, signal, vcd, capture } from '../../packages/instruments'
import { potential } from '../../packages/electrical'
import { download } from './firmware'
import { voltage, current } from './Guide'
import { mix } from './branches'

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
  probe: string
  setProbe: (p: string) => void
  send: (s: string) => void
  trigger: (s: string) => void
  advanced: boolean
  big: boolean
  expand: () => void
  rc: boolean
  pwm: boolean
  select: (p: string) => void
}

export function Instruments({
  f,
  c,
  t,
  tab,
  show,
  hash,
  probe,
  setProbe,
  send,
  trigger,
  advanced,
  big,
  expand,
  rc,
  pwm,
  select,
}: Props) {
  const profile = profiles[c.board],
    analogue = c.board === 'uno' && t.used.has('A0')
  const input = analogue ? 'A0' : profile.input,
    output = pwm ? 'D9' : analogue ? '5V' : profile.output
  const [a, A] = useState(input),
    [b, B] = useState(output),
    [ref, R] = useState('GND'),
    [scale, S] = useState(rc ? 0.5 : pwm ? 1 : 100)
  const [hex, H] = useState(false),
    [line, L] = useState(''),
    [newline, N] = useState('\n'),
    [arm, T] = useState(false)
  const [cursor, U] = useState<number[]>([]),
    [saved, V] = useState<Frame>()
  const pins = channels(t)
  const digital = tab === 2,
    span = scale * 160000,
    start = rc ? 0 : Math.max(0, f.cycle - span)
  const traces = digital
    ? [...new Set([a, b, ...t.headers.filter((s) => /^(D\d|IO\d)/.test(s.id)).map((s) => s.id)])].slice(
        0,
        8,
      )
    : [a, b]
  const opts = pins.map((k) => <option key={k}>{k}</option>)
  const volts = (id: string) => potential(f.reading, t, id)
  const plus = volts(probe),
    minus = volts(ref)
  const value = (id: string) => (!f.cycle ? '—' : volts(id) == null ? 'Z' : volts(id)!.toFixed(2))
  const lamp =
    c.parts.find((p) => p.kind === 'led' || p.kind === 'rgb') ??
    c.parts.find((p) => p.kind !== 'dip') ??
    c.parts[0]
  const rgb = lamp?.kind === 'rgb' ? mix(lamp, f.reading) : undefined
  const bytes = f.serial.map((u) => u.byte)
  const tones = ['#ffc05e', '#61caff', '#8be6c1', '#e798bc', '#c1b1fd', '#8ed3eb', '#eee6cf', '#ff916e']
  const path = (samples: Frame['trace'], id: string, i: number, from: number) =>
    signal(
      samples,
      id,
      from,
      span,
      ((i + 0.83) * 100) / traces.length,
      58 / traces.length,
      Math.max(3.3, profile.logic),
      digital,
    )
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
          <button
            title={digital ? 'Export VCD' : 'Export trace JSON'}
            disabled={!f.trace.length}
            onClick={() =>
              digital
                ? download('logic.vcd', vcd(f.trace, traces))
                : download('circuitbench.json', capture(f, c.board, hash), 'application/json')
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
              <div className="channelControls">
                {[a, b].map((pin, i) => (
                  <label key={i} style={{ color: tones[i] }}>
                    <b>CH{i + 1}</b>
                    <select
                      aria-label={`Channel ${i + 1}`}
                      value={pin}
                      onChange={(e) => (i ? B : A)(e.target.value)}
                    >
                      {opts}
                    </select>
                  </label>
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
                {(advanced || big) && (
                  <button
                    className={arm ? 'lit' : ''}
                    title="Pause on the next rising edge of channel two"
                    onClick={() => {
                      trigger(arm ? '' : b)
                      T(!arm)
                    }}
                  >
                    ↑ {b} {arm ? 'armed' : 'trigger'}
                  </button>
                )}
              </div>
              <div className="screen">
                <div
                  className="scopeGrid"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect()
                    U([...(cursor.length < 2 ? cursor : []), (e.clientX - r.left) / r.width])
                  }}
                >
                  <svg preserveAspectRatio="none" viewBox="0 0 1000 100">
                    {traces.map((id, i) => {
                      const base = ((i + 0.83) * 100) / traces.length
                      return (
                        <g key={i}>
                          <line
                            x1="0"
                            y1={base}
                            x2="1000"
                            y2={base}
                            stroke={tones[i]}
                            opacity=".42"
                            strokeDasharray="5 5"
                            vectorEffect="non-scaling-stroke"
                          />
                          {saved && (
                            <path
                              d={path(saved.trace, id, i, rc ? 0 : Math.max(0, saved.cycle - span))}
                              fill="none"
                              stroke={tones[i]}
                              opacity=".5"
                              strokeDasharray="4 4"
                              strokeWidth="1.5"
                              vectorEffect="non-scaling-stroke"
                            />
                          )}
                          <path
                            d={path(f.trace, id, i, start)}
                            fill="none"
                            stroke={tones[i]}
                            strokeWidth="2"
                            vectorEffect="non-scaling-stroke"
                          />
                        </g>
                      )
                    })}
                    {cursor.map((x, i) => (
                      <line
                        key={i}
                        x1={x * 1000}
                        x2={x * 1000}
                        y1="0"
                        y2="100"
                        stroke="white"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </svg>
                  {traces.map((name, i) => (
                    <span
                      key={i}
                      className="axis"
                      style={{ color: tones[i], top: `${(100 * (i + 0.83)) / traces.length}%` }}
                    >
                      {digital ? name : '0 V'} ▸
                    </span>
                  ))}
                  {!digital &&
                    [0, 1].map((i) => (
                      <span key={i} className="axis" style={{ top: `${12.5 + i * 50}%` }}>
                        {profile.logic} V
                      </span>
                    ))}
                  {cursor.length > 0 && (
                    <span className="cursor">
                      {cursor.length === 2
                        ? `Δ ${(Math.abs(cursor[1] - cursor[0]) * span) / 16000} ms`
                        : `${((start + cursor[0] * span) / 16000).toFixed(4)} ms`}
                    </span>
                  )}
                </div>
                <div className="timeAxis">
                  {Array.from({ length: 6 }, (_, i) => (
                    <span key={i}>{Number((start / 16000 + i * scale * 2).toFixed(3))} ms</span>
                  ))}
                </div>
              </div>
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
          {tab === 3 && (
            <div className="meter">
              <div className="lcd">
                {f.cycle
                  ? plus == null || minus == null
                    ? 'Floating'
                    : voltage(plus - minus)
                  : t.net(probe) === t.net(ref)
                    ? 'Connected'
                    : 'Open'}
              </div>
              <label>
                +
                <select
                  value={probe}
                  aria-label="Positive probe"
                  onChange={(e) => setProbe(e.target.value)}
                >
                  {Object.keys(t.holes).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                −
                <select value={ref} aria-label="Negative probe" onChange={(e) => R(e.target.value)}>
                  {Object.keys(t.holes).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <small>
                {f.cycle ? 'Ideal differential voltage' : 'Continuity · metal strips and jumpers'}
              </small>
            </div>
          )}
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
            {[a, b].map((pin, i) => (
              <button key={i} onClick={() => select(pin)}>
                <i style={{ background: tones[i] }} />
                {pin}
                <strong>
                  {value(pin)} <small>V</small>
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
