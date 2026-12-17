import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Circuit } from '../../packages/topology'
import type { Trigger } from '../../packages/runtime/frame'
import { restoreFrame, type FramePacket } from '../../packages/runtime/transport'
import type { Command, Request, WorkerFrame } from '../../packages/runtime/worker'

// A module worker accepts messages even before its files have arrived.
// Its first matching frame is the acknowledgement that the bench started.
export function useSimulation(frame: (update: WorkerFrame) => void, unavailable: () => void) {
  const callbacks = useRef({ frame, unavailable })
  useLayoutEffect(() => {
    callbacks.current = { frame, unavailable }
  })
  const worker = useRef<Worker | null>(null)
  const previous = useRef<WorkerFrame | undefined>(undefined)
  const started = useRef(false)
  const runId = useRef(0)
  const deadline = useRef<number | undefined>(undefined)
  const [starting, setStarting] = useState(false)
  const changeId = useRef(0)
  const [updating, setUpdating] = useState(false)

  function dispose() {
    previous.current = undefined
    const w = worker.current
    if (w) {
      w.onmessage = w.onerror = w.onmessageerror = null
      w.terminate()
      worker.current = null
    }
    clearTimeout(deadline.current)
    deadline.current = undefined
  }
  function failed() {
    dispose()
    // A failed speculative fetch can be retried on the first Run or Step.
    if (!started.current) return
    started.current = false
    setStarting(false)
    callbacks.current.unavailable()
  }
  function connect() {
    if (worker.current) return worker.current
    try {
      const w = new Worker(new URL('../../packages/runtime/worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.current = w
      w.onerror = w.onmessageerror = failed
      w.onmessage = ({ data: packet }: MessageEvent<FramePacket>) => {
        if (!started.current || packet.frame.runId !== runId.current) return
        const data = restoreFrame(packet, previous.current)
        if (!data) return failed()
        if (data.changeId === changeId.current || data.error) setUpdating(false)
        if (deadline.current !== undefined) {
          clearTimeout(deadline.current)
          deadline.current = undefined
          setStarting(false)
        }
        if (data.error || data.poweredOff) started.current = false
        previous.current = started.current ? data : undefined
        callbacks.current.frame(data)
      }
      return w
    } catch {
      failed()
    }
  }
  useEffect(() => {
    connect()
    return dispose
  }, [])

  function post(cmd: Command) {
    if (
      cmd.type === 'set' ||
      cmd.type === 'contact' ||
      cmd.type === 'edit' ||
      cmd.type === 'turn' ||
      cmd.type === 'stepTo'
    ) {
      setUpdating(true)
      worker.current?.postMessage({ ...cmd, changeId: ++changeId.current } satisfies Request)
      return
    }
    worker.current?.postMessage(cmd)
  }
  function boot(c: Circuit, firmware: string, speed: number, trigger?: Trigger) {
    started.current = true
    if (!connect()) return false
    setStarting(true)
    deadline.current = window.setTimeout(failed, 20000)
    post({ type: 'speed', speed })
    post({ type: 'trigger', request: trigger })
    post({ type: 'load', c, firmware, runId: ++runId.current })
    return true
  }
  function rewire(c: Circuit) {
    // Queued frames from before the edit cannot restore earlier observations.
    post({ type: 'edit', c, runId: ++runId.current })
  }
  function stop() {
    previous.current = undefined
    setUpdating(false)
    if (deadline.current !== undefined) {
      // A release sent to a downloading worker would run *after* queued work.
      dispose()
      setStarting(false)
    } else {
      // Reset has already received the final controls, or this project is
      // being replaced. Keep the module warm but drop the CPU and trace.
      post({ type: 'release' })
    }
    started.current = false
  }
  return { started, starting, updating, post, boot, rewire, stop }
}
