import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Download, FileText, Play, Printer } from 'lucide-react'
import { labNumber, lessons } from '../../packages/lessons'
import { boardLabel } from '../../packages/topology'
import type { Experiment } from '../../packages/lessons/classroom'
import { download } from './firmware'
import { conflictingNote, readNotebook, resolveNote, saveNote } from './notes'
import { ReadingFigure } from './ReadingFigure'

export default function Notebook({
  num,
  resume,
  result,
  start,
  contactTest,
}: {
  num: number
  resume?: () => void
  result: () => void
  start: (i: number, experiment?: Experiment) => void
  contactTest?: { program: string; unavailable?: string; run: (experiment: Experiment) => void }
}) {
  const [page, setPage] = useState(num)
  const [reuse, setReuse] = useState(false)
  const [{ pages, temporary }, setBook] = useState(readNotebook)
  const active = useRef<HTMLButtonElement>(null)
  const lesson = lessons[page]
  const pack = lesson.classroom
  const { text, readByMe } = pages[page]
  const other = conflictingNote(page)
  const count = pages.filter((p) => p.readByMe).length
  const hasNotes = pages.some((p) => p.text || p.readByMe)
  const returning = page === num && resume
  const custom = returning && lesson.contacts && contactTest
  const apply = custom && reuse && !custom.unavailable ? custom : undefined

  useEffect(() => {
    // The parent opens a native dialog after mount. Wait for its first
    // layout, including changes between the left rail and the mobile strip.
    const button = active.current!
    const observer = new ResizeObserver(() => {
      button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
    observer.observe(button.parentElement!)
    observer.observe(button)
    return () => observer.disconnect()
  }, [page])

  function update(field: 'text' | 'readByMe', value: string | boolean) {
    const next = pages.slice()
    next[page] = { ...pages[page], [field]: value }
    setBook({ pages: next, temporary: saveNote(page, field, value, text) })
  }

  function exportNotes() {
    const entries = pages.flatMap(({ text, readByMe }, i) =>
      text || readByMe
        ? [
            `Lab ${labNumber(i)} · ${lessons[i].name}${readByMe ? ' · Read by me' : ''}\n${lessons[i].question}\n\n${text}`,
          ]
        : [],
    )
    download(
      'CircuitBench-notes.txt',
      `CircuitBench · Lab notes\n\n${entries.join('\n\n─────\n\n')}\n`,
      'text/plain;charset=utf-8',
    )
  }

  return (
    <div className="notebook">
      <nav aria-label="Lab lessons">
        <div className="eyebrow">Experiments</div>
        {lessons.map((l, i) => (
          <button
            key={i}
            ref={page === i ? active : undefined}
            aria-current={page === i ? 'page' : undefined}
            className={page === i ? 'active' : ''}
            onClick={() => setPage(i)}
          >
            <small>{labNumber(i)}</small>
            {l.name}
            {pages[i].readByMe && <Check aria-label="Read by me" />}
          </button>
        ))}
      </nav>
      <article key={page}>
        <div className="eyebrow">
          Lab {labNumber(page)} · {lesson.name} · {lesson.level} · {boardLabel(lesson.board ?? 'uno')}
        </div>
        <h2>{lesson.question}</h2>
        {returning && (
          <button className="resultLink" onClick={result}>
            <FileText /> One-page result <ArrowRight />
          </button>
        )}
        <h3>Predict</h3>
        <p>
          {lesson.predict ??
            'Sketch the current path and write down the reading you expect before turning on the supply.'}
        </p>
        <h3>Build & measure</h3>
        <p>{lesson.test}</p>
        {page === 0 && (
          <a className="buildFromNotebook" href="?lab=1&build=1" target="_blank" rel="noopener">
            Build from a blank board · 7 steps in a new tab ↗
          </a>
        )}
        {pack && (
          <section className="challenge" aria-label="Replay challenge">
            <h3>Replay challenge</h3>
            <p>{pack.prompt}</p>
            {custom && (
              <div className="reuseCircuit">
                <label>
                  <input
                    type="checkbox"
                    checked={!!apply}
                    disabled={!!custom.unavailable}
                    onChange={(e) => setReuse(e.target.checked)}
                  />
                  Use my circuit and HEX
                </label>
                <p>
                  {custom.unavailable ??
                    (apply
                      ? `Restart ${custom.program} with this pattern. Replaces the recording and keeps your wiring and undo history.`
                      : 'Select to test your own wiring or a different sketch.')}
                </p>
              </div>
            )}
            <div className="cases">
              {pack.experiments.map((experiment) => (
                <button
                  key={experiment.name}
                  aria-label={`Replay ${experiment.name}`}
                  onClick={() => (apply ? apply.run(experiment) : start(page, experiment))}
                >
                  <Play aria-hidden="true" />
                  {experiment.name}
                </button>
              ))}
            </div>
            <p>{!apply && 'Each replay opens a fresh circuit. '}Your notes stay on this page.</p>
            {pack.zip && pack.pdf && (
              <div className="noteFiles">
                <a href={pack.zip}>Classroom pack (ZIP) ↓</a>
                <a href={pack.pdf}>Worksheet &amp; key (PDF) ↓</a>
              </div>
            )}
          </section>
        )}
        <details>
          <summary>Explain the result</summary>
          <p>{lesson.why}</p>
          {lesson.figure && <ReadingFigure figure={lesson.figure} />}
        </details>
        <h3>Modify</h3>
        <p>{lesson.change}</p>
        {temporary && other === undefined && (
          <p className="temporary" role="status">
            Some notes or reading marks are temporary. Download your notes before reloading or closing
            this tab.
          </p>
        )}
        {!temporary && (
          <p className="noteStorage">
            Shared by all projects for this lesson in this browser. Download before replacing earlier
            notes.
          </p>
        )}
        <textarea
          aria-label="Lab notes"
          placeholder="My prediction, measurements and conclusions…"
          value={text}
          onChange={(e) => update('text', e.target.value)}
        />
        {other !== undefined && (
          <section className="noteConflict temporary" aria-label="Unsaved note">
            <p role="alert">
              Another tab changed this note. Your edit is temporary. Save both versions or download yours
              before leaving.
            </p>
            <b>Saved in this browser</b>
            <div tabIndex={0}>{other || 'Empty note'}</div>
            <button onClick={() => setBook(resolveNote(page, 'both'))}>Save both versions</button>
            <button onClick={() => setBook(resolveNote(page, 'saved'))}>Discard my edit</button>
          </section>
        )}
        <div className="printNotes">{text}</div>
        <div className="noteFooter">
          <label>
            <input
              type="checkbox"
              checked={readByMe}
              aria-description="A reading mark for this worksheet. Circuit checks run separately."
              onChange={(e) => update('readByMe', e.target.checked)}
            />{' '}
            Read by me
          </label>
          <button title="Print worksheet" onClick={() => window.print()}>
            <Printer />
          </button>
          <button className="run" onClick={returning || (() => start(page))}>
            {returning ? 'Back to lab' : 'Open lab'}
            <ArrowRight />
          </button>
        </div>
        <div className="noteFiles">
          <a href="./notebook/" target="_blank" rel="noopener">
            Find a lesson ↗
          </a>
          <a href="./CircuitBench.ipynb" download>
            Jupyter notebook ↓
          </a>
          <small>
            {count}/{lessons.length} marked as read
          </small>
          <button disabled={!hasNotes} onClick={exportNotes}>
            <Download />
            Download notes
          </button>
        </div>
      </article>
    </div>
  )
}
