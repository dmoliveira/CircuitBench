import { useRef, useState, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { draftLimit } from '../../packages/schema/library'
import type { Starters } from './Examples'
import { panel } from './panel'

const Examples = panel('lab examples', () => import('./Examples'))

export function SaveGuide({ resetProbes }: { resetProbes: () => void }) {
  return (
    <details className="saveGuide">
      <summary>What survives a reload?</summary>
      <p>
        <b>Autosave</b> keeps the {draftLimit} most recent drafts in this browser. <b>Save in browser</b>{' '}
        pins a separate snapshot. Neither sends work to a teacher.
      </p>
      <p>
        Both reopen with power off. Wiring, sketch, undo history, meter probes, selected scope channels
        and time base return. Run again for a fresh trace. Notes are shared by lesson in this browser.
      </p>
      <p>
        <b>Export .cbench</b> to take the circuit, program and eligible replay with you. Download notes
        and traces separately.
      </p>
      <button onClick={resetProbes}>Restore suggested probes</button>
    </details>
  )
}

// Keep focus and the query in the dialog itself. A phone can then open
// its keyboard on the original tap, even while both lists are in flight.
export function ProjectLibrary({ children, ...starters }: Starters & { children: ReactNode }) {
  const [query, search] = useState('')
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="projectLibrary">
      <div className="modalBody projectForm">
        <button
          className="jumpToExamples"
          onClick={() => {
            input.current?.focus({ preventScroll: true })
            input.current?.scrollIntoView({ block: 'start' })
          }}
        >
          Find a lab ↓
        </button>
        {children}
      </div>
      <section className="examplePicker" aria-label="Lab examples">
        <div className="search">
          <Search />
          <input
            ref={input}
            id="starterSearch"
            aria-label="Find a lab or starter"
            placeholder="Lab number, title or starter…"
            maxLength={80}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {query && (
            <button
              title="Clear search"
              onClick={() => {
                search('')
                input.current?.focus()
              }}
            >
              <X />
            </button>
          )}
        </div>
        <Examples {...starters} query={query} />
      </section>
    </div>
  )
}
