import { useMemo, useState } from 'react'
import { BookOpen, ChevronLeft, ChevronRight, Download, Play } from 'lucide-react'
import { debounce, holdTimes, type ContactCapture } from '../../packages/instruments/debounce'
import type { Experiment } from '../../packages/lessons/classroom'
import { contactPatterns, contactSchedule } from '../../packages/lessons/contacts'
import type { SwitchRequest } from '../../packages/lessons/experiment.worker'
import type { Circuit } from '../../packages/topology'
import { current } from './branches'
import { ContactWave, decision, duration, IdealHold } from './ContactWave'
import { contactFirmware, download, type Program } from './firmware'
import { appendReading } from './notes'
import { useExperiment } from './useExperiment'
import './switchComparison.css'

export type SwitchSelection = { pattern: number; edge?: number; hold: number }
export type SwitchStudy = SwitchSelection & { programs: [Program, Program] }
type Props = {
  study: SwitchStudy
  circuit: Circuit
  hash: string
  lesson: number
  replay: (key: 'bounce' | 'debounce', experiment: Experiment) => void
}

const keys = ['bounce', 'debounce'] as const

function reading(capture: ContactCapture, index: number, led: string) {
  const edge = capture.intervals[index]
  const { cycle, response, ideal } = edge
  const sample = capture.samples.filter((s) => s.cycle === response).at(-1)
  const amps = sample?.values[led in sample.bits ? `I:part:${led}` : led] ?? undefined
  const ticks = response == null ? undefined : response - cycle
  const delay = ticks == null ? 'No edge' : duration(ticks)
  const held = `${edge.boundary === 'end' ? '≥' : ''}${edge.until - cycle}`
  return { edge, held, delay, ticks, amps, prediction: ideal ?? decision[edge.decision] }
}

function prompt(pattern: number) {
  switch (pattern) {
    case 0:
      return 'Both sketches see a clean press. How much longer does the second take to switch?'
    case 2:
      return 'After the reversals stop, does D2 stay low long enough for the second sketch?'
    case 3:
      return 'Count rising edges. Which sketch reports the two presses without extra flashes?'
    case 4:
      return 'Compare low ticks at #1 and #3. Did both 19.5 ms presses span 20 counts of millis()?'
    default:
      return 'At #7 the contact settles. How much delay does filtering add?'
  }
}

export default function SwitchComparison({ study, circuit, lesson, hash, replay }: Props) {
  const { programs } = study
  const [pattern, change] = useState(study.pattern)
  const [hold, setHold] = useState(study.hold)
  const [selected, choose] = useState(study.edge)
  const [message, notify] = useState('')
  const schedule = contactPatterns[pattern]
  const requested = useMemo(() => contactSchedule(schedule), [schedule])
  const index = selected ?? requested.length / schedule.ms.length - 1
  const request = useMemo<SwitchRequest>(() => {
    const build = ({ image, hash }: Program) => ({ image, hash })
    return { kind: 'switches', circuit, pattern, builds: [build(programs[0]), build(programs[1])] }
  }, [circuit, pattern, programs])
  const result = useExperiment(request)
  // Adjusting the ideal threshold only re-evaluates the two retained traces.
  const pair = result && 'trials' in result ? result : undefined
  const captures = useMemo(() => pair?.trials.map((t) => debounce(t.trace, t.cycle, hold)), [pair, hold])
  const led = circuit.parts.find((p) => p.kind === 'led')?.id ?? ''
  const rows = captures?.map((c) => reading(c, index, led))
  const start = requested[0].cycle - 5 * 16000
  // Fix the time axis across hold sweeps, including the slowest prediction.
  const end = requested.at(-1)!.cycle + (Math.max(...holdTimes) + 5) * 16000
  const w = { start, end, span: end - start }
  function select(i: number) {
    notify('')
    choose(i)
  }
  function log() {
    if (!rows || !captures) return
    const lines = rows.map(({ edge, held, delay, prediction, amps }, i) => {
      const c = captures[i]
      const at = edge.response == null ? 'no edge' : `tick ${edge.response} (+${delay})`
      return `${programs[i].name}.hex · ${programs[i].hash.slice(0, 12)} · D2 ${c.intervals.length} changes · D8 ${c.actual} · Ideal ${c.predicted} at ${hold} ms\nD2 tick ${edge.cycle} (${edge.input ? 'high' : 'low'} for ${held} ticks) → D8 ${at} · LED ${current(amps)} · Ideal ${prediction}`
    })
    const text = [
      `${schedule.name} · copies · #${index + 1} requested at tick ${requested[index].cycle}`,
      ...lines,
    ]
    notify(
      appendReading(lesson, text.join('\n'))
        ? 'Temporary notes · download from Notebook before reloading.'
        : 'Logged to lab notes',
    )
  }
  function save() {
    if (!captures) return
    const lines = [
      'pattern,firmware,hex_sha256,edge,requested_tick,d2_tick,d2,until_tick,boundary,d8_tick,delay_ticks,led_A,hold_ticks,ideal_decision,ideal_tick',
    ]
    for (const [i, c] of captures.entries()) {
      c.intervals.forEach((edge, j) => {
        const { ticks, amps } = reading(c, j, led)
        lines.push(
          [
            pattern + 1,
            programs[i].name,
            programs[i].hash,
            j + 1,
            requested[j].cycle,
            edge.cycle,
            edge.input,
            edge.until,
            edge.boundary,
            edge.response,
            ticks,
            amps,
            c.hold,
            edge.decision,
            edge.ideal,
          ].join(','),
        )
      })
    }
    download(`switches-0${pattern + 1}.csv`, lines.join('\n') + '\n', 'text/csv;charset=utf-8')
  }
  return (
    <div className="checkSheet switchComparison">
      <p className="switchIntro">
        <b>Bench: {contactFirmware(hash)}</b> · <span>Two fresh starts on </span>copies of your wiring.
      </p>
      <div className="switchChoices">
        <label>
          Pattern
          <select
            value={pattern}
            onChange={(e) => {
              change(Number(e.target.value))
              choose(undefined)
              notify('')
            }}
          >
            {contactPatterns.map(({ name }, i) => (
              <option value={i} key={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <IdealHold
          hold={hold}
          set={(ms) => {
            notify('')
            setHold(ms)
          }}
        />
        {captures && (
          <strong className="switchCounts">
            D8 changes · {captures[0].actual} vs {captures[1].actual}
          </strong>
        )}
      </div>
      <p className="switchHint" role="status">
        {!result
          ? 'Running both sketches…'
          : 'unavailable' in result
            ? result.unavailable
            : prompt(pattern)}
      </p>
      {pair && captures && rows && (
        <>
          <div className="switchPair">
            <div className="switchPlots">
              {captures.map((c, i) => (
                <section key={keys[i]} aria-label={programs[i].name}>
                  <h3>
                    <span>
                      {programs[i].name} · {i ? '20 millis() counts' : 'raw polling'}
                    </span>
                    <button
                      aria-label={`Replay ${programs[i].name} copy`}
                      onClick={() =>
                        replay(keys[i], {
                          name: `${schedule.name} · ${programs[i].name}`,
                          build: () => pair.replay,
                        })
                      }
                    >
                      <Play /> Replay copy
                    </button>
                  </h3>
                  <ContactWave
                    capture={c}
                    w={w}
                    index={index}
                    choose={select}
                    label={programs[i].name}
                  />
                </section>
              ))}
              <small>
                {start / 16000}–{end / 16000} ms · D2 &amp; D8 measured · Ideal predicted
              </small>
            </div>
            <div className="switchValues">
              <div className="switchPicker">
                <button
                  aria-label="Previous request"
                  disabled={!index}
                  onClick={() => select(index - 1)}
                >
                  <ChevronLeft />
                </button>
                <select
                  aria-label="Contact request"
                  value={index}
                  onChange={(e) => select(Number(e.target.value))}
                >
                  {requested.map((e, j) => (
                    <option key={e.cycle} value={j}>
                      #{j + 1} {e.value ? '↓' : '↑'} · {e.cycle / 16000} ms
                    </option>
                  ))}
                </select>
                <button
                  aria-label="Next request"
                  disabled={index === requested.length - 1}
                  onClick={() => select(index + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              <p>Requested at tick {requested[index].cycle}</p>
              <table aria-label="Measured and predicted responses">
                <thead>
                  <tr>
                    <th>Change #{index + 1}</th>
                    {programs.map((p) => (
                      <th key={p.name} title={p.hash}>
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th>D2 tick</th>
                    {rows.map(({ edge }, i) => (
                      <td key={i}>{edge.cycle}</td>
                    ))}
                  </tr>
                  <tr>
                    <th>{rows[0].edge.input ? 'High' : 'Low'} ticks</th>
                    {rows.map(({ held }, i) => (
                      <td key={i}>{held}</td>
                    ))}
                  </tr>
                  <tr>
                    <th>D8 tick</th>
                    {rows.map(({ edge }, i) => (
                      <td key={i}>{edge.response ?? 'No edge'}</td>
                    ))}
                  </tr>
                  <tr className="switchMeasured">
                    <th>D8 delay</th>
                    {rows.map(({ delay }, i) => (
                      <td key={i}>{delay}</td>
                    ))}
                  </tr>
                  <tr>
                    <th>LED at edge</th>
                    {rows.map(({ amps }, i) => (
                      <td key={i}>{current(amps)}</td>
                    ))}
                  </tr>
                  <tr className="switchIdeal">
                    <th>Ideal tick</th>
                    {rows.map(({ prediction }, i) => (
                      <td key={i}>{prediction}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
              <p>
                16 ticks = 1 µs. Each Uno applies requests at its next instruction boundary. D8 delay
                starts at the measured D2 edge.
              </p>
            </div>
          </div>
          <details>
            <summary>Reading the three lanes</summary>
            <p>
              The counts include rising and falling edges. D2 falls on contact. D8 comes from the sketch.
              Ideal switches after D2 stays steady for the selected hold. Changing that time only updates
              the prediction.
            </p>
            <p>
              High or low ticks count how long D2 held that level. Divide by 16,000 for milliseconds. ≥
              means the recording ended first. No edge means D8 stayed steady over that interval, so
              there is no edge current to report. Replay copy opens that sketch and pattern in a fresh
              project.
            </p>
          </details>
          <div className="checkActions">
            <button onClick={log} disabled={!!message}>
              <BookOpen /> Log comparison
            </button>
            <button onClick={save}>
              <Download /> Export CSV
            </button>
            <span role="status">{message}</span>
          </div>
        </>
      )}
    </div>
  )
}
