import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Download, Printer } from 'lucide-react'
import { lessons } from '../../packages/lessons'
import { download } from './firmware'

// Only unsaved fields live here. They survive closing the worksheet or
// switching lessons, without shadowing successful saves from other tabs.
const pending = new Map<string, string>()
const noteKey = (i: number) => `cb-note-1-${i}`
const markKey = (i: number) => `cb-done-1-${i}`
const number = (i: number) => String(i + 1).padStart(2, '0')

function readNotebook() {
  let temporary = pending.size > 0
  function read(key: string) {
    try {
      return pending.get(key) ?? localStorage.getItem(key) ?? ''
    } catch {
      temporary = true
      return ''
    }
  }
  const pages = lessons.map((_, i) => ({
    text: read(noteKey(i)),
    reviewed: read(markKey(i)) === '1',
  }))
  return { pages, temporary }
}

export default function Notebook({
  num,
  resume,
  start,
}: {
  num: number
  resume?: () => void
  start: (i: number) => void
}) {
  const [page, setPage] = useState(num)
  const [{ pages, temporary }, setBook] = useState(readNotebook)
  const active = useRef<HTMLButtonElement>(null)
  const lesson = lessons[page]
  const { text, reviewed } = pages[page]
  const count = pages.filter((p) => p.reviewed).length
  const hasNotes = pages.some((p) => p.text || p.reviewed)
  const returning = page === num && resume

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

  function update(field: 'text' | 'reviewed', value: string | boolean) {
    const key = field === 'text' ? noteKey(page) : markKey(page)
    const data = typeof value === 'string' ? value : value ? '1' : '0'
    try {
      localStorage.setItem(key, data)
      pending.delete(key)
    } catch {
      pending.set(key, data)
    }
    const next = pages.slice()
    next[page] = { ...pages[page], [field]: value }
    setBook({ pages: next, temporary: pending.size > 0 })
  }

  function exportNotes() {
    const entries = pages.flatMap(({ text, reviewed }, i) =>
      text || reviewed
        ? [
            `Lab ${number(i)} · ${lessons[i].name} · ${reviewed ? 'Reviewed' : 'In progress'}\n${lessons[i].question}\n\n${text}`,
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
            <small>{number(i)}</small>
            {l.name}
            {pages[i].reviewed && <Check aria-label="Reviewed" />}
          </button>
        ))}
      </nav>
      <article key={page}>
        <div className="eyebrow">
          Lab {number(page)} · {lesson.level} · {lesson.hardware ?? 'Uno R3'}
        </div>
        <h2>{lesson.question}</h2>
        <h3>Predict</h3>
        <p>
          Sketch the current path and write down the reading you expect before turning on the supply.
        </p>
        <h3>Build & measure</h3>
        <p>{lesson.test}</p>
        <details>
          <summary>Explain the result</summary>
          <p>{lesson.why}</p>
        </details>
        <h3>Modify</h3>
        <p>{lesson.change}</p>
        {temporary && (
          <p className="temporary" role="status">
            Notes and review marks are temporary. Download your notes before reloading or closing this
            tab.
          </p>
        )}
        <textarea
          aria-label="Lab notes"
          placeholder="My prediction, measurements and conclusions…"
          value={text}
          onChange={(e) => update('text', e.target.value)}
        />
        <div className="printNotes">{text}</div>
        <div className="noteFooter">
          <label>
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => update('reviewed', e.target.checked)}
            />{' '}
            Reviewed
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
          <a href="./CircuitBench.ipynb" download>
            Jupyter notebook ↓
          </a>
          <small>
            {count}/{lessons.length} reviewed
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
