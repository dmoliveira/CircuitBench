import type { Circuit, Part } from '.'

// Each revision is an immutable circuit. Layout-only changes share the same
// parts and wires, including after a structured clone into IndexedDB.
export const maxEdits = 500
export type Timeline = { current: Circuit; undo: Circuit[]; redo: Circuit[] }

export const begin = (current: Circuit): Timeline => ({ current, undo: [], redo: [] })

// A live switch flip isn't a wiring edit. On power-off, carry the position
// through revisions sharing that same physical control. An earlier setup
// edit or a replacement of the part has its own immutable object.
export function withSettings(t: Timeline, inputs: Record<string, number>): Timeline {
  const changes = new Map<Part, Part>()
  for (const p of t.current.parts) {
    const setting = inputs[p.id]
    if (p.kind !== 'button' && setting !== undefined && setting !== p.setting)
      changes.set(p, { ...p, setting })
  }
  return replaceControls(t, changes)
}

// Replay is only available until the first electrical edit, so the parts
// still correspond one for one. Restore even an implicit default: a replay
// may be stopped before its first event. Keep later board translations.
export function replayStart(t: Timeline, initial: Circuit) {
  if (t.current.parts === initial.parts) return t
  const changes = new Map<Part, Part>()
  t.current.parts.forEach((p, i) => {
    if (p.setting !== initial.parts[i].setting) changes.set(p, initial.parts[i])
  })
  return replaceControls(t, changes)
}

function replaceControls(t: Timeline, changes: Map<Part, Part>) {
  if (!changes.size) return t
  // Keep layout-only undo/redo cheap and non-electrical after a reload.
  const arrays = new Map<Part[], Part[]>()
  function update(c: Circuit) {
    let parts = arrays.get(c.parts)
    if (!parts) {
      parts = c.parts.some((p) => changes.has(p)) ? c.parts.map((p) => changes.get(p) ?? p) : c.parts
      arrays.set(c.parts, parts)
    }
    return parts === c.parts ? c : { ...c, parts }
  }
  return { current: update(t.current), undo: t.undo.map(update), redo: t.redo.map(update) }
}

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
