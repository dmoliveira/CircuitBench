import { useLayoutEffect, useRef, useState } from 'react'
import type { Frame } from '../../packages/runtime'
import type { Circuit } from '../../packages/topology'
import type { BenchRenderer } from '../../packages/scene/renderer'
import type { Projection } from '../../packages/scene/view'
import type { Pose } from '../../packages/scene/geometry'

const preference = 'cb-graphics-1'
export function useGraphics() {
  const [flat, setFlat] = useState(() => {
    try {
      return localStorage.getItem(preference) === '2d'
    } catch {
      return false
    }
  })
  function change(next: boolean) {
    setFlat(next)
    try {
      localStorage.setItem(preference, next ? '2d' : 'auto')
    } catch {
      // A storage-denied tab still has both interactive views.
    }
  }
  return [flat, change] as const
}

type Scene = { c: Circuit; pose: Pose; frame: Frame; projection: Projection; w: number; h: number }
type Status = 'loading' | '3d' | 'unavailable' | 'lost'

function paint(r: BenchRenderer, next: Scene, before?: Scene) {
  const { c, pose, frame, projection, w, h } = next
  if (before && c !== before.c) r.replace(c)
  if (c !== before?.c || pose !== before?.pose) r.pose(pose, frame)
  if (c !== before?.c || frame !== before?.frame) r.update(frame)
  if (projection !== before?.projection) r.resize(w, h, projection.cam)
}

// The SVG stays interactive during a slow module fetch or context loss. The
// first GPU frame must reflect any edits, camera moves and steps since then.
export function useRenderer(flat: boolean, scene: Scene) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(scene)
  const renderer = useRef<BenchRenderer | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  useLayoutEffect(() => {
    const before = latest.current
    latest.current = scene
    if (renderer.current) paint(renderer.current, scene, before)
  })
  useLayoutEffect(() => {
    const el = canvas.current
    if (flat || !el) return
    let active = true
    function lost(event: Event) {
      event.preventDefault()
      setStatus('lost')
    }
    function restored() {
      if (!renderer.current) return
      renderer.current.render()
      setStatus('3d')
    }
    el.addEventListener('webglcontextlost', lost)
    async function open(target: HTMLCanvasElement) {
      setStatus('loading')
      try {
        const gl = target.getContext('webgl2', {
          alpha: true,
          antialias: true,
          preserveDrawingBuffer: true,
        })
        if (!gl) return setStatus('unavailable')
        const { BenchRenderer } = await import('../../packages/scene/renderer')
        if (!active) return
        const gpu = new BenchRenderer(target, latest.current.c)
        renderer.current = gpu
        // Register after Three.js. Even a microtask queued by an earlier
        // listener can run before Three.js has rebuilt its drawing state.
        target.addEventListener('webglcontextrestored', restored)
        paint(gpu, latest.current)
        setStatus(gl.isContextLost() ? 'lost' : '3d')
      } catch {
        if (active) {
          renderer.current?.destroy()
          renderer.current = null
          setStatus('unavailable')
        }
      }
    }
    void open(el)
    return () => {
      active = false
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', restored)
      renderer.current?.destroy()
      renderer.current = null
    }
  }, [flat])
  return { canvas, graphics: flat ? '2d' : status }
}
