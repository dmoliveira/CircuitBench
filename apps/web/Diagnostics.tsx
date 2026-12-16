import { Binary, BookOpen, Cable, Cpu, FlaskConical, Gauge, Pipette } from 'lucide-react'
import type { Frame } from '../../packages/runtime'
import { profiles, type Circuit, type Topology } from '../../packages/topology'
import {
  buttonSequence,
  findingKey,
  type Finding,
  type groupFindings,
} from '../../packages/instruments/diagnostics'
import { potential } from '../../packages/electrical'
import {
  checkStatus,
  lampResult,
  paths,
  type CheckSummary,
  type LampTrial,
} from '../../packages/lessons/lamp'
import { format } from './multimeter'

type Groups = ReturnType<typeof groupFindings>
export type ProbeAction = (pins: [string, string], branch?: string, current?: boolean) => void

function source(d: Finding) {
  switch (d.code) {
    case 'SAME_STRIP':
    case 'SHARED_NET':
    case 'OPEN_CONTACT':
      return 'Wiring check'
    case 'IC_STATE':
    case 'DUPLICATE_ADDRESS':
      return 'IC state'
    case 'ADC_FLOATING':
      return `ADC hold · tick ${d.sampleTick} · floating`
    case 'BUS_NO_ACK':
      return `Clock 9 · tick ${d.sampleTick} · ${d.pins[0]} high${d.volts == null ? '' : ` at ${format(d.volts, 'V')}`}`
    default:
      return 'Circuit model'
  }
}

function question(d: Finding) {
  switch (d.code) {
    case 'SAME_STRIP':
    case 'SHARED_NET':
      return 'Power off with the probes in place. Do they read 0 Ω?'
    case 'OPEN_RETURN':
      return 'Compare each lead with GND. A floating lead has no defined voltage.'
    case 'REVERSE_BIAS':
      return 'Measure anode minus cathode. Which end is at the higher voltage?'
    case 'DRIVE_CONFLICT':
      return 'Disable one driver and repeat. X means the digital level is uncertain.'
    case 'FLOATING_INPUT':
      return 'What sets the voltage when the switch opens? Try a pull-up.'
    case 'CURRENT_RANGE':
      return 'Increase the series resistance and compare the current.'
    case 'DUPLICATE_ADDRESS':
      return 'Compare the two address straps and choose distinct addresses.'
    case 'BUS_NO_ACK':
      return 'A high ninth bit cannot identify the cause. Inspect the address on the wires.'
    case 'IC_STATE':
      return 'Compare the live pins with the chip state. A transfer error can outlast the edge.'
  }
}

// Both the panel and notebook describe the same displayed frame. Historical
// samples keep their own timestamps even if a repair has changed the live pin.
export function investigation(
  c: Circuit,
  t: Topology,
  f: Frame,
  groups: Groups,
  wanted: string,
  trial?: LampTrial,
  lampLesson = false,
) {
  const group =
    groups.find((g) => [g.main, ...g.related].some((d) => findingKey(d) === wanted)) ?? groups[0]
  const d = group?.main
  const hint = d && (d.advisory ?? question(d))
  const sequence = buttonSequence(c, f)
  const answer = trial && lampResult(c, t, f, trial)
  const result =
    trial?.choice &&
    answer &&
    `${trial.choice === answer.path ? 'Correct.' : `You chose ${paths[trial.choice]}. The readings show: ${paths[answer.path]}.`} ${answer.reason}`
  const prompt =
    trial && !trial.choice
      ? answer
        ? 'Which path matches the readings?'
        : 'Waiting for the 100 ms press. Let the replay finish.'
      : undefined
  const pins: [string, string] | undefined =
    d?.pins ?? (sequence ? [sequence.lamp.pins[0], sequence.lamp.pins[1]] : undefined)
  const branch = d ? d.branch : sequence?.lamp.id
  const amperes = branch && f.reading.amps[branch]
  const facts =
    pins?.map((pin, i) => {
      const value = potential(f.reading, t, pin)
      const lead =
        sequence?.lamp.id === branch && sequence?.lamp.pins[i] === pin ? (i ? 'Cathode ' : 'Anode ') : ''
      return { pin, text: `${lead}${pin} ${value == null ? 'floating' : format(value, 'V')}` }
    }) ?? []
  const current = typeof amperes === 'number' ? `${branch} ${format(amperes, 'A')}` : undefined
  const load = trial && c.parts.find((p) => p.kind === 'resistor')
  const loadReading =
    load && f.reading.amps[load.id] != null && `${load.id} ${format(f.reading.amps[load.id], 'A')}`
  const rows = sequence?.rows.map((r) => [
    String(r.tick),
    format(r.contact, 'A'),
    String(r.input),
    String(r.output),
    format(r.lamp, 'A'),
  ])
  const headings = sequence && [
    'Tick',
    sequence.contact,
    sequence.input,
    sequence.output,
    sequence.lamp.id,
  ]
  const pair = sequence?.pair
  const delay = pair && `${sequence.input} ↓ to ${sequence.output} ↑ · ${pair[1] - pair[0]} ticks`
  // In the released state the anode may be too low to forward bias the LED.
  // A floating cathode is still observable, even with no active warning.
  const cathode = lampLesson && sequence?.lamp.pins[1]
  const floating = cathode && f.reading.volts[cathode] === null && !prompt && !d
  const contact =
    lampLesson &&
    sequence &&
    !trial &&
    c.parts.find((p) => p.id === sequence.contact && p.kind === 'button')
  const state = contact ? ` ${contact.id} ${f.inputs[contact.id] ? 'pressed' : 'released'}.` : ''
  const status =
    f.error ||
    prompt ||
    (!f.cycle
      ? 'Power off. Run to check driven nets.'
      : (d?.message ??
        (floating
          ? `No active electrical warnings right now.${state} The LED return at ${cathode} is floating. Test a press to check the path.`
          : `No active electrical warnings right now.${state}`)))
  const note =
    pins &&
    [
      `[Tick ${f.cycle}] ${profiles[c.board].engine} · ${d ? `${d.code} · ${source(d)}` : 'Diagnostics'}`,
      trial?.name,
      trial?.choice && `My diagnosis: ${paths[trial.choice]}`,
      result,
      status,
      d?.advisory,
      ...(group?.related.map((other) => other.message) ?? []),
      `Voltages vs GND: ${facts.map((p) => p.text).join(' · ')}`,
      [current, loadReading].filter(Boolean).join(' · '),
      ...(headings && rows
        ? [
            'Observed order · firmware causation not established',
            headings.join(' | '),
            ...rows.map((r) => r.join(' | ')),
            delay,
          ]
        : []),
    ]
      .filter(Boolean)
      .join('\n')
  return {
    d,
    group,
    hint,
    trial,
    ready: !!answer,
    result,
    groups,
    status,
    rows,
    headings,
    pair,
    delay,
    pins,
    branch,
    current,
    facts,
    load,
    loadReading,
    note,
  }
}

export function Diagnostics({
  c,
  f,
  view,
  choose,
  setTrial,
  replays,
  checkCircuit,
  lastCheck,
  probe,
  mark,
  clock,
  hold,
}: {
  c: Circuit
  f: Frame
  view: ReturnType<typeof investigation>
  choose: (key: string) => void
  setTrial: (trial: LampTrial) => void
  replays: () => void
  checkCircuit?: () => void
  lastCheck?: CheckSummary
  probe: ProbeAction
  mark?: () => void
  clock?: () => void
  hold?: () => void
}) {
  const { d, group, groups, hint, status, rows, headings, delay, pins, branch, current, facts, trial } =
    view
  const { load, loadReading } = view
  return (
    <div className="diagnostics">
      <div className="diagnosisGrid">
        <div className="finding" data-code={d?.code}>
          <div className="diagMeta">
            {trial && <b>{trial.name}</b>}
            {trial && (
              <button title="Open the four notebook replays" onClick={replays}>
                <BookOpen />
                Replays
              </button>
            )}
            {checkCircuit && (
              <button onClick={checkCircuit}>
                <FlaskConical /> Check repair
              </button>
            )}
            {groups.length > 1 && (
              <select
                value={findingKey(d)}
                aria-label="Diagnostic"
                onChange={(e) => choose(e.target.value)}
              >
                {groups.map(({ main }, i) => (
                  <option key={findingKey(main)} value={findingKey(main)}>
                    {i + 1}/{groups.length} · {main.message}
                  </option>
                ))}
              </select>
            )}
            <span>{d ? source(d) : profiles[c.board].engine}</span>
          </div>
          <p className={f.error || (d && !d.advisory) ? 'fault' : 'diagClear'}>{status}</p>
          {checkCircuit && (
            <p className="versionCheck">
              Functional check · {lastCheck ? checkStatus(lastCheck) : 'Not checked on this version'}
              {lastCheck?.issue && <span>{lastCheck.issue}</span>}
            </p>
          )}
          {pins && (
            <>
              <div className="diagFacts">
                <span>Tick {f.cycle} · vs GND</span>
                {facts.map(({ pin, text }) =>
                  pin === 'GND' ? null : (
                    <button
                      key={pin}
                      title={`Probe ${pin} against ground`}
                      onClick={() => probe([pin, 'GND'], branch)}
                    >
                      {text}
                    </button>
                  ),
                )}
                {current && <strong>{current}</strong>}
                {loadReading && <strong>{loadReading}</strong>}
              </div>
              <div className="diagActions">
                {clock && (
                  <button onClick={clock}>
                    <Cable />
                    Inspect clock 9
                  </button>
                )}
                {hold && (
                  <button onClick={hold}>
                    <Cpu />
                    Inspect sample
                  </button>
                )}
                <button onClick={() => probe(pins, branch)}>
                  <Pipette />
                  Probe {pins[0]} − {pins[1]}
                </button>
                {branch && current && (
                  <button onClick={() => probe(pins, branch, true)}>
                    <Gauge />
                    {branch} current
                  </button>
                )}
                {load && (
                  <button onClick={() => probe([load.pins[0], load.pins[1]], load.id, true)}>
                    <Gauge />
                    {load.id} current
                  </button>
                )}
              </div>
              {trial && !trial.choice && view.ready && (
                <div className="diagnoseLamp" role="group" aria-label="Choose a diagnosis">
                  {(Object.keys(paths) as (keyof typeof paths)[]).map((choice) => (
                    <button key={choice} onClick={() => setTrial({ ...trial, choice })}>
                      {paths[choice]}
                    </button>
                  ))}
                </div>
              )}
              {view.result && (
                <p className="diagnosisResult" role="status">
                  {view.result}
                </p>
              )}
              {hint && <p>{hint}</p>}
              {group?.related.length > 0 && (
                <details>
                  <summary>{group.related.length} related on this net</summary>
                  {group.related.map((item) => (
                    <button
                      key={findingKey(item)}
                      onClick={() => probe(item.pins, item.branch, !!item.branch)}
                    >
                      {item.message}
                    </button>
                  ))}
                </details>
              )}
            </>
          )}
        </div>
        {headings && rows && (
          <div className="observation">
            <div className="diagMeta">
              <span>Observed order · timing alone does not prove cause</span>
              {delay && (
                <button
                  onClick={mark}
                  disabled={!mark}
                  title={
                    mark
                      ? 'Place both cursors on Logic'
                      : f.paused
                        ? 'Outside the available Logic window'
                        : 'Pause to mark both edges'
                  }
                >
                  <Binary />
                  {delay}
                </button>
              )}
            </div>
            <table aria-label="Recent electrical changes">
              <thead>
                <tr>
                  {headings.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row[0]} className={view.pair?.includes(+row[0]) ? 'paired' : ''}>
                    {row.map((cell, i) => (
                      <td key={i}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="diagnosticModel">
        {profiles[c.board].engine} · {f.cycle} ticks · {f.trace.length} states{' '}
        {f.gap ? '· older events outside history' : ''} · KCL {f.reading.residual.toExponential(2)} A
        {' · '}
        Nominal supply · generic components ·{' '}
        {c.board === 'uno' ? 'instruction boundaries' : 'teaching steps'} · ideal voltage probes · serial
        callbacks
      </p>
    </div>
  )
}
