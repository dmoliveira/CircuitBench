import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Check, Download, FlaskConical, Pipette, Play } from 'lucide-react'
import type { Attempt, Change, LampCheck as Result } from '../../packages/lessons/checkLamp'
import type { CheckSummary } from '../../packages/lessons/lamp'
import type { ProbeAction } from './Diagnostics'
import { debounceWindow } from '../../packages/lessons/contacts'
import type { CheckRequest } from '../../packages/lessons/experiment.worker'
import type { Circuit } from '../../packages/topology'
import { download, type Program } from './firmware'
import { format } from './multimeter'
import { appendReading } from './notes'
import { useExperiment } from './useExperiment'

function delay(e: Change) {
  if (e.response == null) return '—'
  const ticks = e.response - (e.settled ?? e.applied)
  return ticks < 16000 ? `${ticks / 16} µs` : `${(ticks / 16000).toFixed(4)} ms`
}
function path(a: Attempt) {
  if (a.goal === 'reject') return 'D8 stayed low · lamp off'
  return ['D8', ...a.through, 'GND'].join(' → ')
}
function unexpected(a: Attempt, led: string) {
  const e = a.unexpected
  return e
    ? `Unexpected D8 ${e.output} · ${led} ${e.amps == null ? 'unknown' : format(e.amps, 'A')}`
    : ''
}
function Pattern({ attempt: a, led, replay }: { attempt: Attempt; led: string; replay?: () => void }) {
  return (
    <section className="pattern">
      <h3>
        {a.name}
        <b className={a.issue ? 'retry' : ''}>{a.issue ? 'Needs repair' : 'Passed'}</b>
      </h3>
      {a.scheduleMs.length > 0 && (
        <table aria-label={a.name}>
          <thead>
            <tr>
              <th>Input</th>
              <th>D2</th>
              <th>D8</th>
              <th>{led}</th>
              <th>Delay</th>
            </tr>
          </thead>
          <tbody>
            {a.scheduleMs.map((ms, i) => {
              const e = a.changes[i]
              if (!e)
                return (
                  <tr key={ms} className="skipped">
                    <th scope="row">
                      {i % 2 ? 'Release' : 'Press'} <span>{ms} ms</span>
                    </th>
                    <td colSpan={4}>Skipped · test stopped</td>
                  </tr>
                )
              return (
                <tr key={e.ms}>
                  <th scope="row">
                    {e.down ? 'Press' : 'Release'} <span>{e.ms} ms</span>
                  </th>
                  <td>{e.input}</td>
                  <td>{e.output}</td>
                  <td>{format(e.amps, 'A')}</td>
                  <td
                    title={
                      e.response == null ? undefined : `${e.settled ?? e.applied} → ${e.response} ticks`
                    }
                  >
                    {delay(e)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {a.issue ? <p className="retry">{a.issue}</p> : <p className="checkPath">{path(a)}</p>}
      {a.unexpected && <p className="retry">{unexpected(a, led)}</p>}
      {replay && (
        <div className="checkReplay">
          <span>
            {a.contacts?.length} contact {a.contacts?.length === 1 ? 'change' : 'changes'} tested
          </span>
          <button aria-label={`Replay ${a.name} on my bench`} onClick={replay}>
            <Play /> Replay here
          </button>
        </div>
      )}
    </section>
  )
}

function Results({
  result,
  program,
  lesson,
  replay,
  probe,
}: {
  result: Exclude<Result, { unavailable: string }>
  program: Program
  lesson: number
  replay?: (i: number) => void
  probe: ProbeAction
}) {
  const [logged, setLogged] = useState('')
  const { attempts, button, led } = result
  const passed = attempts.filter((a) => !a.issue).length
  const summary = `${passed}/${attempts.length} patterns passed`
  const fault = attempts.find((a) => a.fault)?.fault
  const open = fault?.code === 'OPEN_RETURN'
  const log = () => {
    const note = [
      `${replay ? 'Debounce' : 'Button & LED'} check · ${summary} · Uno R3 · 16 MHz`,
      `HEX SHA-256: ${program.hash}`,
      ...attempts.flatMap((a) => [
        `${a.name}: ${a.issue ?? path(a)}`,
        ...(a.unexpected ? [unexpected(a, led)] : []),
        ...a.changes.map(
          (e) =>
            `${e.ms} ms · ${button} ${e.down ? 'press' : 'release'} at ${e.applied}${e.settled == null ? '' : `, settled at ${e.settled}`} · D2 ${e.input} · D8 ${e.output}${e.response == null ? '' : ` at ${e.response}`} · ${led} ${format(e.amps, 'A')} · delay ${delay(e)}`,
        ),
        ...a.scheduleMs.slice(a.changes.length).map((ms) => `${ms} ms · Skipped · test stopped`),
      ]),
    ].join('\n')
    setLogged(
      appendReading(lesson, note)
        ? 'Temporary notes · download from Notebook before reloading.'
        : 'Logged to lab notes',
    )
  }
  function save() {
    const kind = replay ? 'debounce-check' : 'lamp-check'
    const report = {
      schema: `circuitbench.${kind}/1`,
      delayWindow: replay ? debounceWindow : undefined,
      board: 'uno',
      clockHz: 16000000,
      engine: 'avr8js-0.21.1',
      build: import.meta.env.CB_REVISION,
      hexSha256: program.hash,
      passed,
      ...result,
    }
    download(`CircuitBench-${kind}.json`, JSON.stringify(report, null, 2), 'application/json')
  }
  return (
    <>
      <div className="checkSummary">
        <strong role="status" className={passed === attempts.length ? '' : 'retry'}>
          {passed === attempts.length ? <Check /> : <FlaskConical />}
          {summary}
        </strong>
        <span>
          Uno R3 · {program.name} · HEX {program.hash.slice(0, 12)}
        </span>
      </div>
      {replay ? (
        <p>
          Aim for one D8 edge {debounceWindow.minMs}–{debounceWindow.maxMs} ms after each sustained
          change on D2. Ignore the short tap. Delay starts at the last contact change. <b>Replay here</b>{' '}
          restarts your circuit and replaces its recording.
        </p>
      ) : (
        <p>
          Two fresh starts with {button} released. A press should pull D2 low, then D8 should rise and
          light {led}. On release the light should go out.
        </p>
      )}
      <div className="patterns">
        {attempts.map((a, i) => (
          <Pattern key={a.name} attempt={a} led={led} replay={replay && (() => replay(i))} />
        ))}
      </div>
      {fault && (
        <button
          className="action locateFault"
          onClick={() => probe(open ? [fault.pins[1], 'GND'] : fault.pins, fault.branch)}
        >
          <Pipette /> Locate {led} {open ? 'cathode' : 'leads'} on bench
        </button>
      )}
      <details>
        <summary>Timing, current limits and executable</summary>
        <p>
          Input times are requests from reset. At 16 MHz, 16 ticks equal 1 µs. A dash means no measured
          response in the test window.
        </p>
        {replay && (
          <p>
            Each pattern starts with {button} released. We check every reversal and watch until 100 ms
            after the last release request. A failed pattern stops at the first problem. The timing
            window allows for the Uno clock and polling. The two 19.5 ms presses in 05 depend on clock
            phase and are for exploration.
          </p>
        )}
        <p>
          D8 must be low by 20 ms.{' '}
          {replay
            ? 'Extra output edges fail the pattern.'
            : 'It must follow each clean contact change within 2 ms, without extra edges. Delay starts at the applied contact change.'}{' '}
          Each accepted press must drive over 1 µA through the LED with a resistor in its path, within
          the 20 mA teaching range. A separate solve with D8 disconnected must leave the LED dark (≤1
          nA), as must a release. A passing light test shows one conducting path.
        </p>
        <p>
          AVR8js · SHA-256 of the tested HEX: <code>{program.hash}</code>. The check tests the
          executable, not its association with source code.
        </p>
      </details>
      <div className="checkActions">
        <button onClick={log} disabled={!!logged}>
          <BookOpen />
          Log check
        </button>
        <button onClick={save}>
          <Download />
          Check JSON
        </button>
        <span role="status">{logged}</span>
      </div>
    </>
  )
}

// Main simulation, input log and undo history stay in their original state.
// A worker can be cancelled even if an imported sketch never finishes setup.
export default function LampCheck({
  circuit,
  program,
  lesson,
  stale,
  replay,
  checked,
  probe,
}: {
  circuit: Circuit
  program: Program
  lesson: number
  stale: boolean
  replay?: (i: number) => void
  checked: (summary: CheckSummary | undefined) => void
  probe: ProbeAction
}) {
  const mode = replay ? 'debounce' : 'immediate'
  const request = useMemo<CheckRequest | undefined>(
    () =>
      stale ? undefined : { kind: 'lamp', circuit, image: program.image, hash: program.hash, mode },
    [circuit, program, stale, mode],
  )
  const result = useExperiment(request)
  useEffect(() => {
    if (!result) return
    if ('unavailable' in result) return checked(undefined)
    checked({
      passed: result.attempts.filter((a) => !a.issue).length,
      total: result.attempts.length,
      issue: result.attempts.find((a) => a.issue)?.issue,
      repair: result.repair,
    })
  }, [checked, result])
  return (
    <div className="checkSheet">
      {stale ? (
        <p role="status">
          Source changed. In Code, rebuild, import a new HEX or restore the example before checking.
        </p>
      ) : !result ? (
        <p role="status">
          Running {replay ? 'four' : 'two'} press patterns on separate copies of your circuit…
        </p>
      ) : 'unavailable' in result ? (
        <p role="status">Check unavailable. {result.unavailable}</p>
      ) : (
        <Results {...{ result, program, lesson, replay, probe }} />
      )}
    </div>
  )
}
