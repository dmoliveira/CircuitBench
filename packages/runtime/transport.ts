import type { WorkerFrame } from './worker'

const histories = ['trace', 'adc', 'serial', 'serialFormats', 'log'] as const
type History = (typeof histories)[number]
type Rows = Record<History, object[]>
type Retained = Partial<Record<History, number>>
export type FramePacket = { frame: WorkerFrame; keep: Retained }

// Histories append immutable rows and evict from the front independently.
// Only the worker has the original objects: identity distinguishes multiple
// inputs, solves or printed bytes at exactly the same tick. Keep one marker
// per stream, never a second copy of the lab's growing arrays.
export class FrameSender {
  private runId?: number
  private last: Partial<Record<History, object>> = {}

  packet(frame: WorkerFrame): FramePacket {
    const keep: Retained = {}
    const outgoing = { ...frame }
    const rows: Rows = outgoing
    for (const key of histories) {
      const list = rows[key]
      const first = key === 'trace' ? Math.max(0, list.length - 2048) : 0
      if (first) outgoing.gap = true
      // The UI can discard queued messages from an older wiring revision.
      // Always send a self-contained window on a new run or edit.
      const previous = this.last[key]
      const next = previous && frame.runId === this.runId ? list.lastIndexOf(previous) + 1 : 0
      this.last[key] = list.at(-1)
      if (next > first) keep[key] = next - first
      if (first || next) rows[key] = list.slice(Math.max(first, next))
    }
    this.runId = frame.runId
    return { frame: outgoing, keep }
  }
}

// The dedicated worker delivers packets in order. Rebuild each one before
// React can batch renders; never mutate an earlier scope or notebook reading.
export function restoreFrame({ frame, keep }: FramePacket, previous?: WorkerFrame) {
  const restored = { ...frame }
  const rows: Rows = restored
  for (const key of histories) {
    const count = keep[key]
    if (!count) continue
    if (previous?.runId !== frame.runId || previous[key].length < count) return
    const prior: object[] = previous[key]
    const retained = count === prior.length ? prior : prior.slice(-count)
    rows[key] = rows[key].length ? retained.concat(rows[key]) : retained
  }
  return restored
}
