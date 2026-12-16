import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Check, Download, FlaskConical, Pipette, Play } from 'lucide-react'
import { teachingExample } from '../../packages/board-c3/examples'
import type { Attempt, Change, LampCheck as Result } from '../../packages/lessons/checkLamp'
import type { CheckSummary } from '../../packages/lessons/lamp'
import type { ProbeAction } from './Diagnostics'
import { debounceWindow } from '../../packages/lessons/contacts'
import type { CheckRequest } from '../../packages/lessons/experiment.worker'
import { profiles, type Board, type Circuit } from '../../packages/topology'
import { download, type Program } from './firmware'
import { voltage } from './branches'
import { format } from './multimeter'
import { appendReading } from './notes'
import { useExperiment } from './useExperiment'

function delay(e: Change, teaching: boolean) {
  if (e.response == null) return '—'
  const ticks = e.response - (e.settled ?? e.applied)
  if (teaching) return String(ticks)
  return ticks < 16000 ? `${ticks / 16} µs` : `${(ticks / 16000).toFixed(4)} ms`
}
function path(a: Attempt, output: string) {
  if (a.goal === 'reject') return `${output} stayed low · lamp off`
  return [output, ...a.through, 'GND'].join(' → ')
}
function unexpected(a: Attempt, led: string, output: string) {
  const e = a.unexpected
  return e
    ? `Unexpected ${output} ${e.output} · ${led} ${e.amps == null ? 'unknown' : format(e.amps, 'A')}`
    : ''
}
function Pattern({
  attempt: a,
  board,
  led,
  replay,
}: {
  attempt: Attempt
  board: Board
  led: string
  replay?: () => void
}) {
  const { input, output, teaching } = profiles[board]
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
              <th>{input}</th>
              <th>{output}</th>
              <th>{led}</th>
              <th>{teaching ? 'Ticks' : 'Delay'}</th>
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
                  <td>
                    {e.output}
                    {teaching && <small>{voltage(e.outputVolts)}</small>}
                  </td>
                  <td>{format(e.amps, 'A')}</td>
                  <td
                    title={
                      e.response == null ? undefined : `${e.settled ?? e.applied} → ${e.response} ticks`
                    }
                  >
                    {delay(e, teaching)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {a.issue ? <p className="retry">{a.issue}</p> : <p className="checkPath">{path(a, output)}</p>}
      {a.unexpected && <p className="retry">{unexpected(a, led, output)}</p>}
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
  hash,
  lesson,
  replay,
  probe,
}: {
  result: Exclude<Result, { unavailable: string }>
  program: Program
  hash: string
  lesson: number
  replay?: (i: number) => void
  probe: ProbeAction
}) {
  const [logged, setLogged] = useState('')
  const { attempts, button, led, board, openReturn } = result
  const profile = profiles[board]
  const { input, output, teaching } = profile
  const exercise = teaching && teachingExample(program.image)
  const passed = attempts.filter((a) => !a.issue).length
  const summary = `${passed}/${attempts.length} patterns passed`
  const engine = `${profile.short} · ${profile.engine}`
  const image = teaching ? 'Teaching sketch' : 'HEX'
  const fault = attempts.find((a) => a.fault)?.fault
  const open = fault?.code === 'OPEN_RETURN'
  const describe = (e: Change) =>
    `${e.ms} ms · ${button} ${e.down ? 'press' : 'release'} at ${e.applied}${e.settled == null ? '' : `, settled at ${e.settled}`} · ${input} ${e.input} · ${output} ${e.output}${e.response == null ? '' : ` at ${e.response}`}${teaching ? ` · ${voltage(e.outputVolts)}` : ''} · ${led} ${format(e.amps, 'A')} · delay ${delay(e, teaching)}${teaching && e.response != null ? ' teaching ticks' : ''}`
  const log = () => {
    const note = [
      `${replay ? 'Debounce' : 'Button & LED'} check · ${summary} · ${engine}`,
      `${image} SHA-256: ${hash}`,
      ...attempts.flatMap((a) => [
        `${a.name}: ${a.issue ?? path(a, output)}`,
        ...(a.unexpected ? [unexpected(a, led, output)] : []),
        ...a.changes.map(describe),
        ...a.scheduleMs.slice(a.changes.length).map((ms) => `${ms} ms · Skipped · test stopped`),
      ]),
      ...(openReturn
        ? [`Open return on a copy without ${openReturn.wire}: ${describe(openReturn.change)}`]
        : []),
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
      target: profile.target,
      engine: profile.traceEngine,
      engineVersion: profile.version,
      input,
      output,
      build: import.meta.env.CB_REVISION,
      ...(teaching
        ? { timeBase: profile.timeBase, ticksPerMs: 16000, sourceSha256: hash }
        : { clockHz: 16000000, hexSha256: hash }),
      passed,
      ...result,
    }
    const file = `CircuitBench-${teaching ? 'C3-' : ''}${kind}.json`
    download(file, JSON.stringify(report, null, 2), 'application/json')
  }
  return (
    <>
      <div className="checkSummary">
        <strong role="status" className={passed === attempts.length ? '' : 'retry'}>
          {passed === attempts.length ? <Check /> : <FlaskConical />}
          {summary}
        </strong>
        <span>
          {engine} · {teaching ? 'Sketch' : `${program.name} · HEX`} {hash.slice(0, 12)}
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
          Two fresh starts with {button} released. A press should pull {input} low, then {output} should
          rise and light {led}. On release the light should go out.{' '}
          {teaching && 'Ticks show simulated delay, not native C3 speed.'}
        </p>
      )}
      {exercise && passed < attempts.length && (
        <p className="retry">
          <b>{exercise.name}</b> has a different goal. {exercise.response} This check expects the
          original button response within 2 ms. Use Code → Restore example to try it.
        </p>
      )}
      <div className="patterns">
        {attempts.map((a, i) => (
          <Pattern
            key={a.name}
            attempt={a}
            board={board}
            led={led}
            replay={replay && (() => replay(i))}
          />
        ))}
      </div>
      {openReturn && (
        <details className="returnTest">
          <summary>What if the return jumper {openReturn.wire} were open?</summary>
          <p>
            We repeated the press at {openReturn.change.ms} ms on a copy without {openReturn.wire} (
            {openReturn.pins.join(' → ')}). Your bench still has the wire.
          </p>
          <div>
            {[attempts[0].changes[0], openReturn.change].map((e, i) => (
              <div key={i}>
                <b>{i ? 'Open return' : 'Your circuit'}</b>
                <span>
                  {input} low · {output} high
                </span>
                <span>
                  {output} {voltage(e.outputVolts)}
                </span>
                <strong>
                  {led} {format(e.amps, 'A')}
                </strong>
              </div>
            ))}
          </div>
          <p>The output still goes high. Without a path back to ground, the LED stays dark.</p>
        </details>
      )}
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
          Input times are requests from reset.{' '}
          {teaching
            ? '16,000 teaching ticks equal one simulated ms. A zero means the next poll ran on the contact tick.'
            : 'At 16 MHz, 16 ticks equal 1 µs.'}{' '}
          A dash means no measured response in the test window.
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
          {output} must be low by 20 ms.{' '}
          {replay
            ? 'Extra output edges fail the pattern.'
            : 'It must follow each clean contact change within 2 ms, without extra edges. Delay starts at the applied contact change.'}{' '}
          Each accepted press must drive over 1 µA through the LED with a resistor in its path, within
          the 20 mA teaching range. A separate solve with {output} disconnected must leave the LED dark
          (≤1 nA), as must a release. A passing light test shows one conducting path.
        </p>
        <p>
          {profile.engine} · SHA-256 of the tested {image}: <code>{hash}</code>.
          {!teaching && ' The check tests the executable, not its association with source code.'}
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
  hash,
  lesson,
  stale,
  replay,
  checked,
  probe,
}: {
  circuit: Circuit
  program: Program
  hash: string
  lesson: number
  stale: boolean
  replay?: (i: number) => void
  checked: (summary: CheckSummary | undefined) => void
  probe: ProbeAction
}) {
  const mode = replay ? 'debounce' : 'immediate'
  const profile = profiles[circuit.board]
  const request = useMemo<CheckRequest | undefined>(
    () =>
      stale || hash === '…' || hash === 'unavailable'
        ? undefined
        : { kind: 'lamp', circuit, image: program.image, hash, mode },
    [circuit, program, hash, stale, mode],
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
          Source changed. In Code,{' '}
          {profile.teaching ? 'apply the teaching sketch' : 'rebuild, import a new HEX'} or restore the
          example before checking.
        </p>
      ) : hash === 'unavailable' ? (
        <p role="status">Check unavailable. Could not verify the sketch revision.</p>
      ) : !result ? (
        <p role="status">
          Running {replay ? 'four' : 'two'} press patterns on separate copies of your circuit…
        </p>
      ) : 'unavailable' in result ? (
        <p role="status">
          {profile.engine} · Check unavailable. {result.unavailable}
        </p>
      ) : (
        <Results {...{ result, program, hash, lesson, replay, probe }} />
      )}
    </div>
  )
}
