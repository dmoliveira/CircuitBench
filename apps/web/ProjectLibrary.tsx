import { useRef, useState, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { draftLimit } from '../../packages/schema/library'
import { ticksPerSecond, type ReplayIssue } from '../../packages/runtime/replay'
import type { Project } from '../../packages/schema/project'
import type { Starters } from './Examples'
import { download } from './firmware'
import { downloadProject, type Recording } from './workspace'
import { panel } from './panel'

const Examples = panel('lab examples', () => import('./Examples'))
const ReplayDetails = panel('replay details', () => import('./ReplayDetails'))

const reasons: Record<ReplayIssue, string> = {
  duration: 'The recording exceeded 30 simulated minutes.',
  events: 'The recording exceeded 4,096 input changes.',
  serial: 'Serial input was queued during this run.',
  rewired: 'The circuit changed after power on.',
}

export function ReplayUnavailable({ issue }: { issue: ReplayIssue }) {
  return (
    <p>
      {reasons[issue]} You can still save the circuit and sketch. Reset and run again to start a new
      recording.
    </p>
  )
}

export function ReplayControl({
  capture,
  image,
  imageHash,
  stale,
  replay,
}: {
  capture: Recording
  image: string
  imageHash: string
  stale: boolean
  replay: () => void
}) {
  const [open, show] = useState(false)
  const { events, end } = capture
  const duration =
    end < ticksPerSecond / 1000
      ? `${end} ${end === 1 ? 'tick' : 'ticks'}`
      : `${(end / ticksPerSecond).toFixed(3)} s`
  return (
    <>
      <button className="action" disabled={stale} onClick={replay}>
        Replay from reset · {events.length} {events.length === 1 ? 'event' : 'events'} · {duration}
      </button>
      <details className="saveGuide" onToggle={(e) => show(e.currentTarget.open)}>
        <summary>Replay details</summary>
        {open && <ReplayDetails capture={capture} image={image} imageHash={imageHash} />}
      </details>
    </>
  )
}

export type Leaving = { project: Project; kind: 'sketch' | 'circuit'; proceed: () => void }

export function UnsavedWork({ project, kind, cancel, proceed }: Leaving & { cancel: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, notify] = useState('')
  async function rescue() {
    setBusy(true)
    try {
      await downloadProject(project)
      notify('Downloaded .cbench project. Open the next project when ready.')
    } catch (err) {
      notify(`Could not export: ${err instanceof Error ? err.message : 'Invalid project'}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="modalBody replaceSource">
      <p>
        Opening another project will replace <b>{project.name || 'this bench'}</b>. A local save has not
        been confirmed. Export a copy to keep the wiring, sketch and eligible replay.
      </p>
      <div className="examples">
        <button onClick={cancel}>Go back</button>
        <button disabled={busy} onClick={rescue}>
          Export .cbench
        </button>
        {kind === 'sketch' && (
          <button onClick={() => download('Sketch.ino', project.source)}>Download source</button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      <button className="action danger" disabled={busy} onClick={proceed}>
        Open anyway
      </button>
    </div>
  )
}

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
        and traces separately. Use <b>Notebook → One-page result</b> to share selected measurements.
        Download the result before closing this tab.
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
