import { useEffect, useState } from 'react'
import { History, Bookmark, Trash2 } from 'lucide-react'
import { library, removeWork, type Entry } from '../../packages/schema/library'

export function LocalBenches({
  open,
  saving,
  removed,
}: {
  open: (entry: Entry) => void
  saving: boolean
  removed: (id: string) => void
}) {
  const [items, Items] = useState<Entry[]>([])
  const [remove, Remove] = useState('')
  const [error, ErrorText] = useState('')
  useEffect(() => {
    if (saving) return
    let active = true
    library()
      .then((items) => {
        if (active) Items(items)
      })
      .catch(() => {
        if (active) ErrorText('Browser storage unavailable. Export a .cbench file to keep your work.')
      })
    return () => {
      active = false
    }
  }, [saving])
  async function forget(entry: Entry) {
    try {
      await removeWork(entry.id)
      removed(entry.id)
      Items((list) => list.filter((item) => item.id !== entry.id))
      Remove('')
    } catch {
      ErrorText('Could not remove this local copy.')
    }
  }
  if (error) return <p className="fault">{error}</p>
  if (!items.length) return null
  return (
    <div className="recent">
      <div className="eyebrow">On this browser · {items.length}</div>
      <div className="localList">
        {items.map((entry) => (
          <div key={entry.id}>
            {remove === entry.id ? (
              <>
                <span>Remove this copy?</span>
                <button onClick={() => Remove('')}>Cancel</button>
                <button className="danger" onClick={() => forget(entry)}>
                  Remove
                </button>
              </>
            ) : (
              <>
                <button className="openLocal" onClick={() => open(entry)}>
                  {entry.saved ? <Bookmark /> : <History />}
                  <span>
                    <b>{entry.name}</b>
                    <small>
                      {entry.saved ? 'Snapshot' : 'Autosave'}
                      {entry.time
                        ? ` · ${new Date(entry.time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
                        : ''}
                    </small>
                  </span>
                </button>
                <button title={`Remove local copy of ${entry.name}`} onClick={() => Remove(entry.id)}>
                  <Trash2 />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
