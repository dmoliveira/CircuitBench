import { lessons } from '../../packages/lessons'

// Only unsaved fields live here. They survive closing the worksheet or
// switching lessons, without shadowing successful saves from other tabs.
const pending = new Map<string, string>()
const noteKey = (i: number) => `cb-note-1-${i}`
// Keep earlier reading marks. This is a bookmark, independent of the
// measurements and the functional check on a particular circuit revision.
export const markKey = (i: number) => `cb-done-1-${i}`

export function readNotebook() {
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
    readByMe: read(markKey(i)) === '1',
  }))
  return { pages, temporary }
}

export function saveNote(page: number, field: 'text' | 'readByMe', value: string | boolean) {
  const key = field === 'text' ? noteKey(page) : markKey(page)
  const data = typeof value === 'string' ? value : value ? '1' : '0'
  try {
    localStorage.setItem(key, data)
    pending.delete(key)
  } catch {
    pending.set(key, data)
  }
  return pending.size > 0
}

export function appendReading(page: number, reading: string) {
  const { text } = readNotebook().pages[page]
  return saveNote(page, 'text', text + (text && !text.endsWith('\n') ? '\n' : '') + reading + '\n')
}
