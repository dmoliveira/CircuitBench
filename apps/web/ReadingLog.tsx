import { useEffect, useState } from 'react'
import { Check, NotebookPen } from 'lucide-react'
import type { Frame } from '../../packages/runtime/frame'
import './readingGuide.css'

export type ReadingTools = {
  pending: boolean
  stale: boolean
  log: (text: string) => void
}

export function waiting(f: Frame, pending: boolean, stale: boolean) {
  if (stale) return 'Review the edited sketch first.'
  if (f.error) return 'Simulation stopped. Retry Run.'
  if (pending) return 'Updating the bench…'
}

type Props = {
  label: string
  title: string
  changeTick: number
  record?: () => void
}

export function ReadingLog({ label, title, changeTick, record }: Props) {
  const [logged, setLogged] = useState<number>()
  const recent = !!record && logged === changeTick
  useEffect(() => {
    if (logged === undefined) return
    if (!recent) return setLogged(undefined)
    const timer = setTimeout(() => setLogged(undefined), 1600)
    return () => clearTimeout(timer)
  }, [logged, recent])
  return (
    <button
      aria-label={label}
      title={title}
      disabled={!record}
      onClick={() => {
        if (!record) return
        record()
        setLogged(changeTick)
      }}
    >
      {recent ? <Check /> : <NotebookPen />}
      <span aria-live="polite">{recent ? 'Logged' : label}</span>
    </button>
  )
}
