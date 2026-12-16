import { useEffect, useState } from 'react'
import { sha } from '../../packages/schema/project'

// Display only the digest of the text that is still on screen, including
// after Undo, switching projects and a slow asynchronous digest.
export function useDigest(text?: string) {
  const [result, setResult] = useState<{ text: string; hash: string }>()
  useEffect(() => {
    if (text === undefined) return
    let active = true
    sha(text).then(
      (hash) => {
        if (active) setResult({ text, hash })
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

export function useRevision(text?: string) {
  return useDigest(text).slice(0, 12)
}
