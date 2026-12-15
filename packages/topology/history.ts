import type { Circuit } from '.'

// Each revision is an immutable circuit. Layout-only changes share the same
// parts and wires, including after a structured clone into IndexedDB.
export const maxEdits = 500
export type Timeline = { current: Circuit; undo: Circuit[]; redo: Circuit[] }

export const begin = (current: Circuit): Timeline => ({ current, undo: [], redo: [] })

export function commit(t: Timeline, current: Circuit): Timeline {
  if (current === t.current) return t
  return { current, undo: [...t.undo.slice(1 - maxEdits), t.current], redo: [] }
}

export function travel(t: Timeline, back: boolean): Timeline {
  const stack = back ? t.undo : t.redo
  const current = stack.at(-1)
  if (!current) return t
  return {
    current,
    undo: back ? stack.slice(0, -1) : [...t.undo, t.current],
    redo: back ? [...t.redo, t.current] : stack.slice(0, -1),
  }
}
