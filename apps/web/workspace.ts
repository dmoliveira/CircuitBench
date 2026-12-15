import { useLayoutEffect, useRef, useState } from 'react'
import type { Circuit } from '../../packages/topology'
import type { Timeline } from '../../packages/topology/history'
import type { Project } from '../../packages/schema/project'
import { library, openWork, writer, type Entry, type Work } from '../../packages/schema/library'
import { firmware, sha, type Program } from './firmware'

export type Recording = Pick<Project, 'end' | 'events'> & { initial: Circuit }

// A normal Run uses the last physical knob/switch settings. Replay, in
// contrast, must start with the original settings before the first event.
export function withSettings(c: Circuit, inputs: Record<string, number>) {
  let changed = false
  const parts = c.parts.map((p) => {
    const value = inputs[p.id]
    if (p.kind === 'button' || value === undefined || value === p.setting) return p
    changed = true
    return { ...p, setting: value }
  })
  return changed ? { ...c, parts } : c
}

export async function prepare({ project: p, undo, redo }: Work, entry?: Entry) {
  const bundle = firmware(p.key, p.circuit.board)
  const program: Program =
    bundle.image === p.image
      ? bundle
      : p.circuit.board === 'c3'
        ? { ...bundle, source: p.image, image: p.image }
        : {
            name: 'Project HEX',
            hash: await sha(p.image),
            image: p.image,
            source: '// Project HEX · source association unverified.\n',
          }
  const settings = Object.fromEntries(p.events.map((e) => [e.id, e.value]))
  const current = withSettings(p.circuit, settings)
  const recording: Recording | undefined = p.end
    ? { end: p.end, events: p.events, initial: p.circuit }
    : undefined
  return { entry, project: p, program, recording, timeline: { current, undo, redo } }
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
        if (ticket.current === id) Status('Not saved · export a copy')
      })
  }, [slot, timeline, program, draft, name, inputs, pausedAt])
  return status
}
