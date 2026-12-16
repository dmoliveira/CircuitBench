import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import {
  earlierPreview,
  library,
  removeWork,
  type Entry,
  type Preview,
} from '../../packages/schema/library'
import { BenchThumb } from './BenchThumb'
import { inventory } from './inventory'

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' })

function Copy({ entry, open, forget }: { entry: Entry; open: () => void; forget: () => void }) {
  const row = useRef<HTMLDivElement>(null)
  const [older, show] = useState<Preview | null>()
  const preview = entry.preview ?? older
  const [removing, remove] = useState(false)
  useEffect(() => {
    if (preview !== undefined) return
    let active = true
    const observer = new IntersectionObserver(([view]) => {
      if (!view.isIntersecting) return
      observer.disconnect()
      earlierPreview(entry).then(
        (data) => active && show(data),
        () => active && show(null),
      )
    })
    observer.observe(row.current!)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [entry, preview])
  const board = preview && (preview.board === 'uno' ? 'Uno R3' : 'ESP32-C3')
  const kind = entry.saved ? 'Snapshot' : 'Autosave'
  const time = entry.time ? date.format(entry.time) : ''
  const label = [entry.name, board, kind, time].filter(Boolean).join(' · ')
  return (
    <div ref={row}>
      {removing ? (
        <>
          <span>Remove {label}?</span>
          <button onClick={() => remove(false)}>Cancel</button>
          <button className="danger" onClick={forget}>
            Remove
          </button>
        </>
      ) : (
        <>
          <button className="openLocal" title={label} onClick={open}>
            {preview && <BenchThumb preview={preview} />}
            <span>
              <b>{entry.name}</b>
              <small>
                {preview ? (
                  <>
                    <strong>{board}</strong> · {inventory(preview)}
                  </>
                ) : preview === null ? (
                  'Preview unavailable'
                ) : (
                  'Reading preview…'
                )}
              </small>
              <small>
                <span className={entry.saved ? 'pinned' : ''}>{kind}</span>
                {time && ` · ${time}`}
              </small>
            </span>
          </button>
          <button
            title={`Remove local copy of ${entry.name}`}
            aria-label={`Remove local copy of ${label}`}
            onClick={() => remove(true)}
          >
            <Trash2 />
          </button>
        </>
      )}
    </div>
  )
}

export default function LocalBenches({
  open,
  saving,
  removed,
}: {
  open: (entry: Entry) => void
  saving: boolean
  removed: (id: string) => void
}) {
  const [items, Items] = useState<Entry[]>([])
  const [error, ErrorText] = useState('')
  const [changed, warn] = useState(false)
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
      if (!(await removeWork(entry))) {
        Items(await library())
        warn(true)
        return
      }
      warn(false)
      removed(entry.id)
      Items((list) => list.filter((item) => item.id !== entry.id))
    } catch {
      ErrorText('Could not remove this local copy.')
    }
  }
  if (error) return <p className="fault">{error}</p>
  if (!items.length) return null
  return (
    <div className="recent">
      <div className="eyebrow">On this browser · {items.length}</div>
      {changed && (
        <p className="fault" role="alert">
          Not removed. This copy changed in another tab. Review the updated list below.
        </p>
      )}
      <div className="localList">
        {items.map((entry) => (
          <Copy
            key={entry.id + entry.revision}
            entry={entry}
            open={() => open(entry)}
            forget={() => forget(entry)}
          />
        ))}
      </div>
    </div>
  )
}
