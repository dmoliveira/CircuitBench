import { useEffect, useState } from 'react'
import { BookOpen, Check, Download, FlaskConical } from 'lucide-react'
import type { Attempt, Change, LampCheck as Result } from '../../packages/lessons/checkLamp'
import type { CheckRequest } from '../../packages/lessons/checkLamp.worker'
import type { Circuit } from '../../packages/topology'
import { download, type Program } from './firmware'
import { format } from './multimeter'
import { appendReading } from './notes'

function delay(e: Change) {
  return e.response == null ? '—' : `${(e.response - e.applied) / 16} µs`
}
function path(a: Attempt) {
  return ['D8', ...a.through, 'GND'].join(' → ')
}
function Pattern({ attempt: a, led }: { attempt: Attempt; led: string }) {
  return (
    <section className="pattern">
      <h3>
        {a.name}
        <b className={a.issue ? 'retry' : ''}>{a.issue ? 'Review' : 'Passed'}</b>
      </h3>
      {a.changes.length > 0 && (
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
            {a.changes.map((e) => (
              <tr key={e.ms}>
                <th scope="row">
                  {e.down ? 'Press' : 'Release'} <span>{e.ms} ms</span>
                </th>
                <td>{e.input}</td>
                <td>{e.output}</td>
                <td>{format(e.amps, 'A')}</td>
                <td title={e.response == null ? undefined : `${e.applied} → ${e.response} ticks`}>
                  {delay(e)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {a.issue ? <p className="retry">{a.issue}</p> : <p className="checkPath">{path(a)}</p>}
    </section>
  )
}

function Results({
  result,
  program,
  lesson,
}: {
  result: Exclude<Result, { unavailable: string }>
  program: Program
  lesson: number
}) {
  const [logged, setLogged] = useState('')
  const { attempts, button, led } = result
  const passed = attempts.filter((a) => !a.issue).length
  const summary = `${passed}/${attempts.length} patterns passed`
  const log = () => {
    const note = [
      `Button & LED check · ${summary} · Uno R3 · 16 MHz`,
      `HEX SHA-256: ${program.hash}`,
      ...attempts.flatMap((a) => [
        `${a.name}: ${a.issue ?? path(a)}`,
        ...a.changes.map(
          (e) =>
            `${e.ms} ms · ${button} ${e.down ? 'press' : 'release'} at ${e.applied} · D2 ${e.input} · D8 ${e.output}${e.response == null ? '' : ` at ${e.response}`} · ${led} ${format(e.amps, 'A')} · delay ${delay(e)}`,
        ),
      ]),
    ].join('\n')
    setLogged(
      appendReading(lesson, note)
        ? 'Temporary notes · download from Notebook before reloading.'
        : 'Logged to lab notes',
    )
  }
  function save() {
    const report = {
      schema: 'circuitbench.lamp-check/1',
      board: 'uno',
      clockHz: 16000000,
      hexSha256: program.hash,
      passed,
      ...result,
    }
    download('CircuitBench-lamp-check.json', JSON.stringify(report, null, 2), 'application/json')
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
      <p>
        Two fresh starts with {button} released. A press should pull D2 low, then D8 should rise and
        light {led}. On release the light should go out.
      </p>
      <div className="patterns">
        {attempts.map((a) => (
          <Pattern key={a.name} attempt={a} led={led} />
        ))}
      </div>
      <details>
        <summary>Timing, current limits and executable</summary>
        <p>
          Input times are requests from reset. Delay runs from the applied contact change to the measured
          D8 edge. At 16 MHz, 16 ticks equal 1 µs. A dash means no qualifying edge.
        </p>
        <p>
          D8 must be low by 20 ms and follow each clean contact change within 2 ms, without extra edges.
          Each press must drive over 1 µA through the LED with a resistor in its path, within the 20 mA
          teaching range. A separate solve with D8 disconnected must leave the LED dark (≤1 nA), as must
          a release. The table shows one conducting path per pass.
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
export function LampCheck({
  circuit,
  program,
  lesson,
  stale,
}: {
  circuit: Circuit
  program: Program
  lesson: number
  stale: boolean
}) {
  const [result, setResult] = useState<Result>()
  useEffect(() => {
    if (stale) return
    setResult(undefined)
    const worker = new Worker(new URL('../../packages/lessons/checkLamp.worker.ts', import.meta.url), {
      type: 'module',
    })
    function stop() {
      clearTimeout(timeout)
      worker.terminate()
    }
    function finish(data: Result) {
      stop()
      setResult(data)
    }
    const timeout = setTimeout(
      () => finish({ unavailable: 'Check timed out. Reduce unrelated switching and try again.' }),
      15000,
    )
    worker.onmessage = ({ data }: MessageEvent<Result>) => finish(data)
    worker.onerror = () =>
      finish({ unavailable: 'Could not load the check. Reconnect and reload the bench.' })
    worker.postMessage({ circuit, image: program.image, hash: program.hash } satisfies CheckRequest)
    return stop
  }, [circuit, program, stale])
  return (
    <div className="checkSheet">
      {stale ? (
        <p role="status">
          Source changed. In Code, rebuild, import a new HEX or restore the example before checking.
        </p>
      ) : !result ? (
        <p role="status">Running two press patterns on separate copies of your circuit…</p>
      ) : 'unavailable' in result ? (
        <p role="status">Check unavailable. {result.unavailable}</p>
      ) : (
        <Results {...{ result, program, lesson }} />
      )}
    </div>
  )
}
