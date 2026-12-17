import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Download, Printer, X } from 'lucide-react'
import { labNumber, lessons } from '../../packages/lessons'
import { profiles } from '../../packages/topology'
import { BenchThumb } from './BenchThumb'
import { download } from './firmware'
import { circuitIdentity, inventory } from './inventory'
import {
  blankResult,
  limits,
  measurements,
  observe,
  openResult,
  pairedReadings,
  saveResult,
  type Bench,
  type Observation,
  type Result,
} from './results'
import { useDigest } from './useRevision'
import paperStyle from './resultPaper.css?inline'
import './result.css'

type Props = Bench & {
  num: number
  build: string
  firmware: string
  imageHash: string
  stale: boolean
  pending: boolean
  worksheet: () => void
  resume: () => void
}

function unavailable({ stale, f, pending, imageHash }: Props, revision: string) {
  if (stale) return 'Review the edited sketch before capturing another reading.'
  if (f.error) return 'Resolve the simulation error before capturing a reading.'
  if (pending) return 'Waiting for the updated bench…'
  if (revision === 'unavailable' || imageHash === 'unavailable')
    return 'Could not verify the circuit or firmware revision.'
  if (revision === '…' || imageHash === '…') return 'Checking revisions…'
}

function Reading({ item, index }: { item: Observation; index: number }) {
  const { circuit, tick } = item
  const profile = profiles[circuit.board]
  return (
    <section className="resultReading" aria-label={`Measurement ${index ? 'B' : 'A'}`}>
      <div className="resultSource">
        <b>{index ? 'B' : 'A'}</b> {item.source}
      </div>
      <div className="resultValue">{item.value}</div>
      <div>{item.detail}</div>
      <div>{tick ? `${profile.teaching ? 'Teaching tick' : 'Tick'} ${tick}` : 'Power off'}</div>
      <div className="resultBuild">
        <BenchThumb preview={circuit} />
        <div>
          <b>
            {profile.name} · {profile.logic} V
          </b>
          <div>{inventory(circuit)}</div>
        </div>
      </div>
      <div>{item.engine}</div>
      <div>
        Firmware · {item.firmware} <code title={item.imageHash}>{item.imageHash.slice(0, 12)}</code>
      </div>
      <div>
        Circuit revision · <code title={item.revision}>{item.revision.slice(0, 12)}</code>
      </div>
      <div>Build · {item.build}</div>
    </section>
  )
}

export default function ResultSheet(props: Props) {
  const { num, c, imageHash, build, reference, worksheet, resume } = props
  const lesson = lessons[num]
  const title = `Lab ${labNumber(num)} · ${lesson.name}`
  const [{ draft, temporary }, setDraft] = useState(() => openResult(num, c.board))
  const { prediction, readings, explanation } = draft
  const [source, choose] = useState('')
  const [preview, show] = useState(false)
  const [clearing, confirm] = useState(false)
  const [removed, undo] = useState<Result>()
  const top = useRef<HTMLButtonElement>(null)
  const paper = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    top.current?.focus({ preventScroll: true })
    top.current?.closest('dialog')?.scrollTo(0, 0)
  }, [preview])

  const identity = useMemo(() => circuitIdentity(c), [c])
  const revision = useDigest(identity)
  const other = reference?.circuit ?? props.divider?.before?.c
  const otherIdentity = useMemo(() => other && circuitIdentity(other), [other])
  const otherRevision = useDigest(otherIdentity)
  const blocked = unavailable(props, revision)
  const options = !blocked && readings.length < 2 && !preview ? measurements(props) : []
  const selected = options.find((item) => item.source === source) ?? options[0]
  const sameWiring = props.filter || props.latency || props.printing || props.shifting
  const pair =
    !blocked && !readings.length && (sameWiring || otherRevision.length === 64) && pairedReadings(props)
  const ready = !!(prediction.trim() && readings.length && explanation.trim())

  function change(next: Result, removable = false) {
    undo(removable ? draft : undefined)
    confirm(false)
    setDraft(saveResult(num, next))
  }
  function capture() {
    if (!selected?.reading) return
    const item = observe(selected.reading, selected.circuit ?? c, revision, props, build)
    change({ ...draft, readings: [...readings, item] })
  }
  function capturePair() {
    if (!pair) return
    change({
      ...draft,
      readings: pair.items.map(({ reading, circuit }) =>
        circuit === c || sameWiring
          ? observe(reading, circuit, revision, props, build)
          : observe(reading, circuit, otherRevision, reference ?? props, build),
      ),
    })
  }
  function exportPage() {
    // Export only the static preview. React has escaped the learner's text.
    // No live controls, other worksheets, imported filenames or scripts.
    if (!paper.current || !ready) return
    download(
      `CircuitBench-Lab-${labNumber(num)}-result.html`,
      `<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CircuitBench · Lab ${labNumber(num)} result</title>
<style>body{margin:0}@media screen{body{background:#e8eeeb}}${paperStyle}</style>
<body>${paper.current.outerHTML}</body></html>`,
      'text/html;charset=utf-8',
    )
  }
  function field(name: keyof typeof limits, label: string, prompt: string) {
    return (
      <label className="resultField">
        <b>{label}</b>
        <small>
          {draft[name].length} / {limits[name]}
        </small>
        <textarea
          rows={name === 'prediction' ? 2 : 3}
          aria-label={label}
          placeholder={prompt}
          value={draft[name]}
          maxLength={limits[name]}
          onChange={(e) => change({ ...draft, [name]: e.target.value })}
        />
      </label>
    )
  }
  return (
    <div className="resultSheet">
      <style>{paperStyle}</style>
      <div className="resultBar">
        <button ref={top} onClick={preview ? () => show(false) : worksheet}>
          <ArrowLeft /> {preview ? 'Edit result' : 'Worksheet'}
        </button>
        {preview ? (
          <>
            <button onClick={() => window.print()}>
              <Printer /> Print / PDF
            </button>
            <button className="nextResult" onClick={exportPage}>
              <Download /> Download HTML
            </button>
          </>
        ) : (
          <button onClick={resume}>
            Back to lab <ArrowRight />
          </button>
        )}
      </div>
      {!preview && (
        <div className="resultEditor">
          <div className="resultStart">
            <div>
              <div className="eyebrow">{title}</div>
              <h3>{lesson.question}</h3>
              <p className={temporary ? 'fault' : ''}>
                {temporary
                  ? 'Temporary draft. Download before reloading or closing this tab.'
                  : 'Draft in this tab. Download before closing.'}{' '}
                Nothing is submitted automatically.
              </p>
            </div>
            {field('prediction', 'My prediction', lesson.predict ?? 'What do you expect to measure?')}
          </div>
          <b>Measurements</b>
          {pair && (
            <div className="resultCapture pairedCapture">
              <div>
                <b>{pair.title}</b>
                <p>{pair.detail}</p>
              </div>
              <button className="nextResult" onClick={capturePair}>
                {pair.action}
              </button>
            </div>
          )}
          {readings.length < 2 && (
            <div className="resultCapture">
              {blocked ? (
                <p role="status">{blocked}</p>
              ) : (
                <>
                  <div>
                    {options.length > 1 ? (
                      <select
                        aria-label="Measurement source"
                        value={selected.source}
                        onChange={(e) => choose(e.target.value)}
                      >
                        {options.map(({ source }) => (
                          <option key={source}>{source}</option>
                        ))}
                      </select>
                    ) : (
                      <b>{selected.source}</b>
                    )}
                    {selected.reading ? (
                      <p>
                        <strong>{selected.reading.value}</strong> · {selected.reading.detail}
                      </p>
                    ) : (
                      <p role="status">{selected.reason}</p>
                    )}
                  </div>
                  <button className="nextResult" onClick={capture} disabled={!selected.reading}>
                    Capture {readings.length ? 'B' : 'A'}
                  </button>
                </>
              )}
            </div>
          )}
          {readings.length === 1 ? (
            <p>Optional: go back to the lab, change one thing, then capture B to compare.</p>
          ) : !readings.length && lesson.key === 'button' && !props.press && !blocked ? (
            <p>To capture the LED current, run the lab, hold SW1 and release. Then return here.</p>
          ) : null}
          <div className="resultList" aria-live="polite">
            {readings.map((item, i) => (
              <div key={i}>
                <Reading item={item} index={i} />
                <button
                  title={`Remove measurement ${i ? 'B' : 'A'}`}
                  onClick={() =>
                    change({ ...draft, readings: readings.filter((r) => r !== item) }, true)
                  }
                >
                  <X />
                </button>
                {item.circuit.board !== c.board ? (
                  <small>Carried from Lab 01</small>
                ) : revision.length === 64 &&
                  (item.revision !== revision ||
                    item.imageHash !== imageHash ||
                    item.build !== build) ? (
                  <small>Captured on a different revision</small>
                ) : null}
              </div>
            ))}
          </div>
          {field(
            'explanation',
            'My explanation',
            'What caused the result? How did it compare with your prediction?',
          )}
          <div className="resultEnd">
            {removed ? (
              <button onClick={() => change(removed)}>Undo removal</button>
            ) : clearing ? (
              <>
                <button onClick={() => confirm(false)}>Cancel</button>
                <button onClick={() => change(blankResult, true)}>Clear this result</button>
              </>
            ) : (
              <button
                disabled={!prediction && !explanation && !readings.length}
                onClick={() => confirm(true)}
              >
                Clear draft
              </button>
            )}
            <button className="nextResult" disabled={!ready} onClick={() => show(true)}>
              Preview result <ArrowRight />
            </button>
          </div>
          <p>
            {ready
              ? 'Print or download just this result. Personal notes and reading marks stay private.'
              : 'Add a prediction, one measurement and an explanation to preview and export.'}
          </p>
        </div>
      )}
      <div className={preview ? '' : 'resultPrintOnly'}>
        <article className="resultPaper" ref={paper}>
          <div className="resultHead">
            <b>CircuitBench</b>
            {ready ? 'Simulation result' : 'Draft · incomplete'}
          </div>
          <h1>{title}</h1>
          <div>{lesson.question}</div>
          <h2>My prediction</h2>
          <p dir="auto">{prediction}</p>
          <h2>Measurements</h2>
          <div className="resultList">
            {readings.map((item, i) => (
              <Reading key={i} item={item} index={i} />
            ))}
          </div>
          <h2>My explanation</h2>
          <p dir="auto">{explanation}</p>
          <div className="resultKey">
            SHA-256 prefixes identify each circuit and loaded program (Uno HEX or C3 teaching sketch).
            Circuit revisions cover the board, parts, values and wiring. Inputs can change between
            readings.
          </div>
        </article>
      </div>
    </div>
  )
}
