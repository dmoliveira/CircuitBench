import { useEffect, useState, type ComponentType, type ReactNode } from 'react'

type Load<P> = () => Promise<{ default: ComponentType<P> }>

// Publish the tool as soon as its module arrives. Suspense otherwise holds
// the fallback for ~300 ms, even for a module in the offline cache.
export function panel<P extends object>(
  title: string,
  load: Load<P>,
  wrap?: (status: ReactNode, props: P) => ReactNode,
) {
  let cached: ComponentType<P> | undefined
  return function Panel(props: P) {
    const [View, setView] = useState(() => cached)
    const [failed, fail] = useState(false)
    useEffect(() => {
      if (View) return
      let active = true
      load().then(
        ({ default: component }) => {
          cached = component
          if (active) setView(() => component)
        },
        () => {
          if (active) fail(true)
        },
      )
      return () => {
        active = false
      }
    }, [View])
    if (View) return <View {...props} />
    const status = failed ? (
      <p className="panelError" role="alert">
        Could not open {title}. Check offline files in Lab settings, then reload the lab.
      </p>
    ) : (
      <p className="panelLoading" role="status">
        Opening {title}…
      </p>
    )
    return wrap ? wrap(status, props) : status
  }
}

// Reserve the same grid cell and keep the drawer dismissible on a phone,
// including when the download fails.
export function drawer<P extends { close: () => void }>(
  side: 'parts' | 'guide',
  title: string,
  load: Load<P>,
) {
  return panel(title, load, (status, { close }) => (
    <aside className={`${side} pane`}>
      <button className="action" onClick={close}>
        Close {title}
      </button>
      {status}
    </aside>
  ))
}
