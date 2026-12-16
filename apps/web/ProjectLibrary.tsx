import { useRef, useState, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import type { Starters } from './Examples'
import { panel } from './panel'

const Examples = panel('lab examples', () => import('./Examples'))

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
