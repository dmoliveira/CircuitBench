import { maxEdits, type Timeline } from '../topology/history'
import type { Circuit } from '../topology'
import type { ProbeSetup } from '../instruments/setup'
import { replayEngine } from '../runtime/replay'
import { examples } from '../topology/examples'
import { unpack, validateCircuit, validateExecution, validateProject, type Project } from './project'

// The local document is a structured clone: adjacent revisions share parts,
// unlike 500 compressed copies of the project. Shared files omit edit history.
export type Work = Pick<Timeline, 'undo' | 'redo'> &
  ProbeSetup & { project: Project; walkthrough?: boolean; execution?: ReturnType<typeof replayEngine> }
export type Entry = {
  id: string
  name: string
  time: number
  saved: boolean
  revision: string
  preview?: Preview
}
// A normalised wiring thumbnail needs only endpoints and component footprints.
// Keep programs, recordings and the 500-edit timeline out of the shared index.
function preview({ board, parts, wires }: Circuit) {
  return {
    board,
    parts: parts.map(({ kind, pins }) => ({ kind, pins })),
    wires: wires.map(({ id, colour, pins }) => ({ id, colour, pins })),
  }
}
export type Preview = ReturnType<typeof preview>
export const draftLimit = 12
const indexKey = 'library-v1'
const legacy: Entry = { id: 'bench', time: 0, name: 'Earlier saved bench', saved: true, revision: '' }
let connection: Promise<IDBDatabase> | undefined

function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('circuitbench', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('projects')
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(Error('Local storage is busy'))
      req.onsuccess = () => {
        const db = req.result
        db.onversionchange = () => {
          db.close()
          connection = undefined
        }
        db.onclose = () => {
          connection = undefined
        }
        resolve(db)
      }
    }).catch((e) => {
      connection = undefined
      throw e
    })
  }
  return connection
}

async function read<T>(key: string): Promise<T | undefined> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const req = db.transaction('projects').objectStore('projects').get(key)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function library() {
  const db = await database()
  const list = (await read<Entry[]>(indexKey)) ?? []
  const older = await new Promise<boolean>((resolve, reject) => {
    const req = db.transaction('projects').objectStore('projects').getKey(legacy.id)
    req.onsuccess = () => resolve(!!req.result)
    req.onerror = () => reject(req.error)
  })
  return older ? [...list, legacy] : list
}

async function readWork(entry: Entry): Promise<Work> {
  if (entry.id === legacy.id) {
    const archive = await read<Uint8Array>(legacy.id)
    if (!archive) throw Error('This bench is no longer saved.')
    return { project: await unpack(archive), undo: [], redo: [] }
  }
  const work = await read<Work>(entry.id)
  if (!work) throw Error('This bench is no longer saved.')
  return work
}

// Older entries are read only when visible. Never promote a draft, change its
// revision or rewrite a snapshot just because someone browsed the library.
export async function earlierPreview(entry: Entry) {
  const { project } = await readWork(entry)
  validateCircuit(project.circuit)
  return preview(project.circuit)
}

export async function openWork(entry: Entry): Promise<Work> {
  const work = await readWork(entry)
  validateProject(work.project)
  if (work.execution !== undefined) validateExecution(work.project.circuit.board, work.execution)
  const { undo, redo } = work
  if (!Array.isArray(undo) || !Array.isArray(redo) || undo.length + redo.length > maxEdits)
    throw Error('Invalid local edit history')
  for (const c of [...undo, ...redo]) {
    if (c.board !== work.project.circuit.board) throw Error('Inconsistent board history')
    validateCircuit(c)
  }
  return work
}

// Read the index and update it together with the document. IndexedDB serialises
// these transactions across tabs, and a quota failure rolls back both writes.
async function update(change: (items: Entry[], store: IDBObjectStore) => Entry[] | undefined) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('projects', 'readwrite')
    const store = tx.objectStore('projects')
    const req = store.get(indexKey)
    req.onsuccess = () => {
      try {
        const next = change(req.result ?? [], store)
        if (next) store.put(next, indexKey)
      } catch (e) {
        tx.abort()
        reject(e)
      }
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? Error('The browser could not store the project.'))
  })
}

// A confirmation names one revision. A second tab may have written a new
// measurement while the prompt was open. Compare and delete atomically.
export async function removeWork({ id, revision }: Entry) {
  let changed = false
  await update((items, store) => {
    const current = items.find((item) => item.id === id)
    if (current && current.revision !== revision) {
      changed = true
      return
    }
    if (!current && id !== legacy.id) return
    store.delete(id)
    return items.filter((item) => item.id !== id)
  })
  return !changed
}

const token = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16).padStart(8, '0')).join('')

// Each editing session owns one draft. Opening a named snapshot or editing a
// revision that another tab has already changed forks a separate recovery copy.
export function writer(from?: Entry) {
  let current = from?.saved ? undefined : from
  return async (work: Work, saved = false) => {
    const { project } = work
    if (project.source.includes('\0') || new TextEncoder().encode(project.source).length > 180000)
      throw Error('Sketch must be text under 180 kB')
    let result: Entry
    await update((items, store) => {
      const prior = current && items.find((item) => item.id === current!.id)
      const id = !saved && prior && prior.revision === current?.revision ? prior.id : `work:${token()}`
      result = {
        id,
        revision: token(),
        name: project.name || examples[project.key],
        time: Date.now(),
        saved,
        preview: preview(project.circuit),
      }
      store.put(project.end ? { ...work, execution: replayEngine(project.circuit.board) } : work, id)
      const next = [result, ...items.filter((item) => item.id !== id)]
      let count = 0
      return next.filter((item) => {
        if (item.saved || ++count <= draftLimit) return true
        store.delete(item.id)
        return false
      })
    })
    if (!saved) current = result!
    return result!
  }
}
