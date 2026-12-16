import { useEffect, useState } from 'react'
import { sha } from '../../packages/schema/project'

// Display only the digest of the text that is still on screen, including
// after Undo, switching projects and a slow asynchronous digest.
export function useRevision(text?: string) {
  const [result, setResult] = useState<{ text: string; hash: string }>()
  useEffect(() => {
    if (text === undefined) return
    let active = true
    sha(text).then(
      (hash) => {
        if (active) setResult({ text, hash: hash.slice(0, 12) })
      },
      () => {
        if (active) setResult({ text, hash: 'unavailable' })
      },
    )
    return () => {
      active = false
    }
  }, [text])
  return result && result.text === text ? result.hash : '…'
}
