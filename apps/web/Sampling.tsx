import { useMemo, useState } from 'react'
import { BookOpen, Download, Minus, Play, Plus } from 'lucide-react'
import { glyph, scanNote } from '../../packages/instruments/greenhouse'
import type { TimingRequest } from '../../packages/lessons/experiment.worker'
import {
  openAt,
  pulseLimit,
  pulseOrigin,
  timingCircuit,
  type Comparison,
  type Pulse,
  type Trial,
} from '../../packages/lessons/sampling'
import { pack } from '../../packages/schema/project'
import type { Circuit } from '../../packages/topology'
import { download, firmware, type Program } from './firmware'
import { delayed } from './greenhouseGap'
import { appendReading } from './notes'
import { useExperiment } from './useExperiment'
import './sampling.css'

const programs = [firmware('greenhouse', 'uno'), delayed]
const labels = ['Original', '160 µs wait']
const presets = [
  { label: 'Early', offset: 100 * 16, width: 100 * 16 },
  { label: 'Middle', offset: 190 * 16, width: 100 * 16 },
  { label: 'Late', offset: 300 * 16, width: 150 * 16 },
  { label: 'Wide', offset: 100 * 16, width: 350 * 16 },
  { label: 'Edge', offset: 2226, width: 1792 },
]
type Results = Exclude<Comparison, { unavailable: string }>
type Props = {
  c: Circuit
  inputs: Record<string, number>
  lesson: number
  replay: (program: Program, circuit: Circuit, trial: Trial, name: string) => void
}

function Adjust({
  label,
  ticks,
  min,
  set,
}: {
  label: string
  ticks: number
  min: number
  set: (ticks: number) => void
}) {
  const value = `${ticks / 16} µs`
  return (
    <div className="pulseAdjust">
      <span>{label}</span>
      <button title={`${label} −1 tick`} disabled={ticks === min} onClick={() => set(ticks - 1)}>
        <Minus />
      </button>
      <b>{value}</b>
      <button title={`${label} +1 tick`} disabled={ticks === pulseLimit} onClick={() => set(ticks + 1)}>
        <Plus />
      </button>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={`${value}, ${ticks} ticks`}
        min={min}
        max={pulseLimit}
        value={ticks}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </div>
  )
}

function overlap(t: Trial) {
  const { light, heat } = t.scans[3]
  const during = [light, heat].filter((s) => openAt(t, s.cycle))
  return during.length ? during.map((s) => s.pin).join(' + ') : 'neither'
}

function explanation(result?: Results) {
  if (!result) return 'Running both sketches from reset…'
  for (const [i, t] of result.trials.entries()) {
    const { light, heat } = t.scans[3]
    if (t.applied[0].cycle === t.applied[1].cycle)
      return `${labels[i]}: both switch changes landed on one tick. No hold falls between them.`
    if (t.applied.some(({ cycle }) => cycle === light.cycle || cycle === heat.cycle))
      return `${labels[i]}: a switch and a hold share a tick. The ADC reads first. Compare the exact ticks below.`
  }
  const [original, delayed] = result.trials.map(overlap)
  return original === delayed
    ? `Both sketches sampled ${original === 'neither' ? 'neither input' : original} while DS1 was open. Can you make just one catch the pulse?`
    : `While DS1 was open, the original sampled ${original} and the delayed sketch sampled ${delayed}. Try moving the pulse to reverse the result.`
}

function Lane({
  i,
  pulse,
  trial,
  span,
  play,
  save,
}: {
  i: number
  pulse: Pulse
  trial?: Trial
  span: number
  play: () => void
  save: () => void
}) {
  const s = trial?.scans[3]
  // While the worker runs, preview the requested interval without any
  // readings. Once it finishes use this boot's actual instruction boundaries.
  const open = trial ? trial.applied[0].cycle - pulseOrigin : pulse.offset
  const close = trial ? trial.applied[1].cycle - pulseOrigin : pulse.offset + pulse.width
  const position = (t: number) => `${(t * 100) / span}%`
  const divisions = span / ((span <= 600 * 16 ? 100 : 200) * 16)
  const holds = s ? [s.light, s.heat] : []
  return (
    <section className="pulseLane" aria-label={labels[i]}>
      <h3>
        <strong>{labels[i]}</strong>
        <span>{s && `${(s.heat.cycle - s.light.cycle) / 16} µs gap`}</span>
        <b>{trial ? `Held while open: ${overlap(trial)}` : 'Measuring…'}</b>
      </h3>
      <div
        className="pulsePlot"
        aria-hidden="true"
        style={{ backgroundSize: `${100 / divisions}% 100%` }}
      >
        <div className="pulseBand" style={{ left: position(open), width: position(close - open) }} />
        {s &&
          [s.light.cycle, s.heat.cycle, s.tick].map((tick, j) => (
            <span key={j} style={{ left: position(tick - pulseOrigin) }}>
              {['A4', 'A5', 'D8'][j]}
            </span>
          ))}
        {Array.from({ length: divisions + 1 }, (_, j) => (
          <i key={j} style={{ left: `${(j * 100) / divisions}%` }}>
            {(j * span) / (16 * divisions)}
          </i>
        ))}
      </div>
      <div className="pulseReading">
        <div>
          {holds.map((v) => (
            <span key={v.pin}>
              {v.pin} <b>{v.voltage == null ? `fallback ${v.code}` : v.code}</b>
            </span>
          ))}
          {s && trial && (
            <>
              <span>
                GPIO <b>{glyph(s.high)}</b>
              </span>
              <span className={s.high !== s.lit ? 'retry' : ''}>
                DIS1{' '}
                <b>
                  {trial.scans
                    .slice(3)
                    .map((r) => glyph(r.lit))
                    .join(' → ')}
                </b>
              </span>
            </>
          )}
        </div>
        <div>
          <button disabled={!trial} onClick={play} title={`Replay ${labels[i]} in a new project`}>
            <Play /> Replay copy
          </button>
          <button disabled={!trial} onClick={save} title={`Download ${programs[i].name}.cbench`}>
            <Download /> .cbench
          </button>
        </div>
      </div>
    </section>
  )
}

function TickTable({ result }: { result: Results }) {
  const { requested, trials } = result
  const rows = [
    ['Open DS1', ...trials.map((t) => t.applied[0].cycle)],
    ['Close DS1', ...trials.map((t) => t.applied[1].cycle)],
    ['A4 hold', ...trials.map((t) => t.scans[3].light.cycle)],
    ['A5 hold', ...trials.map((t) => t.scans[3].heat.cycle)],
    ['D8 update', ...trials.map((t) => t.scans[3].tick)],
  ]
  return (
    <>
      <p>
        Requests: open at {requested[0].cycle}, close at {requested[1].cycle}. The Uno applies each
        change on an instruction boundary. On a tie, the ADC holds the voltage first.
      </p>
      <table aria-label="Applied ticks from reset">
        <thead>
          <tr>
            <th>Tick from reset</th>
            {labels.map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, a, b]) => (
            <tr key={label}>
              <th>{label}</th>
              <td>{a}</td>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        16 ticks = 1 µs. The only source change is <code>delayMicroseconds(160)</code> before reading A5.
        Earlier loops also take longer, so A4 can move too. D8 toggles after the segment writes. A
        floating ADC pin uses a fallback code. GPIO is the pin pattern at scan 4. DIS1 shows the
        current-derived digits at scans 4, 5 and 6. A dash means no definite reading.
      </p>
    </>
  )
}

export default function Sampling({ c, inputs, lesson, replay }: Props) {
  const [circuit] = useState(() => timingCircuit(c, inputs))
  const [pulse, set] = useState<Pulse>(presets[2])
  const [message, notify] = useState('')
  const request = useMemo<TimingRequest>(() => {
    const build = ({ image, hash }: Program) => ({ image, hash })
    return { kind: 'timing', circuit, pulse, builds: [build(programs[0]), build(programs[1])] }
  }, [circuit, pulse])
  const result = useExperiment(request)
  const measured = result && 'trials' in result ? result : undefined
  const { offset, width } = pulse
  // Keep a common scale, including the last applied edge and the D8 marker.
  const span = Math.max(3, Math.ceil((offset + width + 16) / 3200)) * 3200
  function change(next: Pulse) {
    notify('')
    set(next)
  }
  const name = (i: number) => `${programs[i].name} · ${offset / 16} + ${width / 16} µs`
  async function save(i: number, trial: Trial) {
    const { image, source, name: file } = programs[i]
    try {
      const data = await pack({
        key: 'greenhouse',
        name: name(i),
        schema: 2,
        lesson,
        circuit,
        image,
        source,
        events: trial.applied,
        end: trial.end,
      })
      download(`${file}.cbench`, data, 'application/zip')
    } catch (error) {
      notify(String(error))
    }
  }
  function report() {
    if (!measured) return
    const data = {
      schema: 'circuitbench.sampling/1',
      clockHz: 16000000,
      originTick: pulseOrigin,
      requested: measured.requested,
      trials: measured.trials.map((t, i) => ({
        program: programs[i].name,
        hexSha256: programs[i].hash,
        ...t,
      })),
    }
    download('sampling.json', JSON.stringify(data, null, 2) + '\n', 'application/json')
  }
  function log() {
    if (!measured) return
    const lines = measured.trials.map(
      (t, i) =>
        `${programs[i].name}: DS1 open ${t.applied[0].cycle} → ${t.applied[1].cycle} · ${scanNote(t.scans[3])}`,
    )
    const temporary = appendReading(
      lesson,
      [`DS1 requested at 80 ms + ${offset / 16} µs for ${width / 16} µs`, ...lines].join('\n'),
    )
    notify(temporary ? 'Temporary notes · download from Notebook before reloading.' : 'Logged in Lab 29')
  }
  return (
    <div className="checkSheet sampling">
      <div className="pulseIntro">
        <strong>Which sketch catches the outage?</strong>
        <p>
          Both DS1 switches open briefly on copies of your circuit. Move the pulse across scan 4. Each
          hold captures one sensor voltage.
        </p>
      </div>
      <div className="pulseControls">
        <div className="pulsePresets" role="group" aria-label="Pulse presets">
          {presets.map((p) => (
            <button
              key={p.label}
              aria-pressed={p.offset === offset && p.width === width}
              onClick={() => change(p)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <Adjust
          label="Start after 80 ms"
          ticks={offset}
          min={0}
          set={(offset) => change({ offset, width })}
        />
        <Adjust label="Pulse width" ticks={width} min={1} set={(width) => change({ offset, width })} />
      </div>
      {result && 'unavailable' in result ? (
        <p role="status">{result.unavailable}</p>
      ) : (
        <>
          <div className="pulseLegend">
            <span>DS1 open</span>
            <span>A4 light</span>
            <span>A5 heat</span>
            <span>D8 update</span>
            <small>µs after 80 ms</small>
          </div>
          <div aria-busy={!measured} className="pulsePair">
            {programs.map((p, i) => {
              const trial = measured?.trials[i]
              return (
                <Lane
                  key={p.name}
                  {...{ i, pulse, trial, span }}
                  play={() => trial && replay(p, circuit, trial, name(i))}
                  save={() => trial && save(i, trial)}
                />
              )
            })}
          </div>
          <p role="status" className="pulseHint">
            {explanation(measured)}
          </p>
          <details>
            <summary>Exact ticks and sampling order</summary>
            {measured && <TickTable result={measured} />}
          </details>
          <div className="checkActions">
            <button onClick={log} disabled={!measured || !!message}>
              <BookOpen /> Log comparison
            </button>
            <button onClick={report} disabled={!measured}>
              <Download /> Timing JSON
            </button>
            <span role="status">{message}</span>
          </div>
        </>
      )}
    </div>
  )
}
