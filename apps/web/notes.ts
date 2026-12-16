import { lessons } from '../../packages/lessons'

// Only unsaved fields live here. They survive closing the worksheet or
// switching lessons, without shadowing successful saves from other tabs.
const pending = new Map<string, { data: string; base: string; other?: string }>()
const noteKey = (i: number) => `cb-note-1-${i}`
export const conflictingNote = (i: number) => pending.get(noteKey(i))?.other
// Keep earlier reading marks. This is a bookmark, independent of the
// measurements and the functional check on a particular circuit revision.
export const markKey = (i: number) => `cb-done-1-${i}`

export function readNotebook() {
  let temporary = pending.size > 0
  function read(key: string) {
    try {
      return pending.get(key)?.data ?? localStorage.getItem(key) ?? ''
    } catch {
      temporary = true
      return ''
    }
  }
  const pages = lessons.map((_, i) => ({
    text: read(noteKey(i)),
    readByMe: read(markKey(i)) === '1',
  }))
  return { pages, temporary }
}

export function saveNote(
  page: number,
  field: 'text' | 'readByMe',
  value: string | boolean,
  before: string,
) {
  const key = field === 'text' ? noteKey(page) : markKey(page)
  const data = typeof value === 'string' ? value : value ? '1' : '0'
  const draft = pending.get(key)
  const base = draft?.base ?? before
  try {
    if (field === 'text') {
      // A worksheet can stay open while a different tab logs a reading.
      // Keep this editor's text available for download until the author
      // chooses how to handle the saved version.
      const saved = localStorage.getItem(key) ?? ''
      if (saved !== data && (draft?.other !== undefined || saved !== base)) {
        pending.set(key, { data, base, other: saved })
        return true
      }
    }
    localStorage.setItem(key, data)
    pending.delete(key)
  } catch {
    pending.set(key, { data, base, other: draft?.other })
  }
  return pending.size > 0
}

export function resolveNote(page: number, choice: 'both' | 'saved') {
  const key = noteKey(page)
  const draft = pending.get(key)
  if (draft?.other === undefined) return readNotebook()
  try {
    const saved = localStorage.getItem(key) ?? ''
    if (saved !== draft.other) {
      // Never confirm a merge against text the learner hasn't seen yet.
      pending.set(key, { ...draft, other: saved })
    } else {
      pending.delete(key)
      if (choice === 'both')
        saveNote(page, 'text', [saved, draft.data].filter(Boolean).join('\n\n'), saved)
    }
  } catch {
    // The draft and the last readable copy are still available in the tab.
  }
  return readNotebook()
}

export function appendReading(page: number, reading: string) {
  const { text } = readNotebook().pages[page]
  const next = text + (text && !text.endsWith('\n') ? '\n' : '') + reading + '\n'
  return saveNote(page, 'text', next, text)
}
