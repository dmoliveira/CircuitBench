import { useLayoutEffect, useRef, useState } from 'react'
import { restoreProbes, type MeterState, type ScopeSetup } from '../../packages/instruments/setup'
import type { Circuit } from '../../packages/topology'
import { withSettings, type Timeline } from '../../packages/topology/history'
import { pack, type Project } from '../../packages/schema/project'
import { library, openWork, writer, type Entry, type Work } from '../../packages/schema/library'
import { download, projectProgram, type Program } from './firmware'

export type Recording = Pick<Project, 'end' | 'events'> & { initial: Circuit }
export const recoveryFailed = 'Not saved · export a copy'

export async function downloadProject(project: Project) {
  const base = project.name?.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'CircuitBench'
  download(`${base}.cbench`, await pack(project), 'application/zip')
}

export async function prepare(work: Work, entry?: Entry) {
  const { project: p, undo, redo, walkthrough } = work
  const program = await projectProgram(p)
  const settings = Object.fromEntries(p.events.map((e) => [e.id, e.value]))
  const timeline = withSettings({ current: p.circuit, undo, redo }, settings)
  const recording: Recording | undefined = p.end
    ? { end: p.end, events: p.events, initial: p.circuit }
    : undefined
  return {
    entry,
    project: p,
    program,
    recording,
    timeline,
    walkthrough: walkthrough === true,
    ...restoreProbes(p.circuit.board, work),
  }
}
export type Opened = Awaited<ReturnType<typeof prepare>>

export async function restore(url: URL) {
  const id = window.history.state?.circuitbench
  // New links always open the chosen worksheet. Reloading this history entry
  // reopens its own draft, even when a different tab edited another lesson.
  if (!id && (url.searchParams.has('lab') || url.hash)) return
  const items = await library()
  const entry = id ? items.find((item) => item.id === id) : items[0]
  if (entry) return prepare(await openWork(entry), entry)
}

export function session(opened?: Opened) {
  return { entry: opened?.entry, imported: !!opened && !opened.entry, write: writer(opened?.entry) }
}

export function remember(id: string) {
  if (window.history.state?.circuitbench !== id)
    window.history.replaceState({ ...window.history.state, circuitbench: id }, '')
}

export function useRecovery(
  slot: ReturnType<typeof session>,
  makeWork: () => Work,
  timeline: Timeline,
  program: Program,
  draft: string,
  name: string,
  inputs: string,
  pausedAt: number,
  meter: MeterState,
  scope: ScopeSetup,
) {
  const [status, Status] = useState('')
  const previous = useRef<typeof slot | undefined>(undefined)
  const ticket = useRef(0)
  useLayoutEffect(() => {
    const id = ++ticket.current
    if (previous.current !== slot) {
      previous.current = slot
      if (slot.entry) remember(slot.entry.id)
      if (!slot.imported) {
        Status(slot.entry ? 'Saved locally' : '')
        return
      }
    }
    Status('Saving…')
    // Submit committed edits immediately, including Undo and Redo. Wall-clock
    // ticks and scope redraws do not write to disk.
    slot
      .write(makeWork())
      .then((entry) => {
        if (ticket.current !== id) return
        remember(entry.id)
        Status('Saved locally')
      })
      .catch(() => {
        if (ticket.current === id) Status(recoveryFailed)
      })
  }, [slot, timeline, program, draft, name, inputs, pausedAt, meter, scope])
  return status
}
