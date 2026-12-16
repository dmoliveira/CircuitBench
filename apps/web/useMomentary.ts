import { useEffect, useEffectEvent, useRef } from 'react'

type Source = 'bench' | 'guide' | 'Space' | 'Enter'

// Only release contacts we pressed. A paused replay may intentionally end
// with a button down. Two physical controls can also hold the same switch.
export function useMomentary(set: (id: string, value: number) => void) {
  const held = useRef(new Map<Source, string>())

  function release(source: Source) {
    const id = held.current.get(source)
    if (!id) return
    held.current.delete(source)
    if (![...held.current.values()].includes(id)) set(id, 0)
  }
  function press(id: string, on: boolean, source: Source = 'bench') {
    if (!on) return release(source)
    if (held.current.has(source)) return
    if (![...held.current.values()].includes(id)) set(id, 1)
    held.current.set(source, id)
  }
  const releaseAll = useEffectEvent(() => {
    for (const source of held.current.keys()) release(source)
  })
  const keyup = useEffectEvent((event: KeyboardEvent) => {
    // A focused transport button can still receive a native click on keyup,
    // particularly after touch. Consume both halves of a bench shortcut, but
    // leave Space alone when it belongs to the editor or another control.
    if (event.code === 'Space' && held.current.has('Space')) {
      event.preventDefault()
      release('Space')
    }
    if (event.key === 'Enter') release('Enter')
  })
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) releaseAll()
    }
    // Capture keyup before an editor, input, or modal can consume it.
    window.addEventListener('keyup', keyup, true)
    window.addEventListener('blur', releaseAll)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('keyup', keyup, true)
      window.removeEventListener('blur', releaseAll)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [])
  return { press, clear: () => held.current.clear() }
}
