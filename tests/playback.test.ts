import { expect, test, vi } from 'vitest'
import { dialSource, pwmSource } from '../packages/board-c3'
import { restoreFrame, type FramePacket } from '../packages/runtime/transport'
import type { Request, WorkerFrame } from '../packages/runtime/worker'
import { example } from '../packages/topology/examples'

// Exercise the real command handler with a controlled wall clock. A browser
// under load may run slower, but a free worker should reach each requested rate.
test('playback can reach 2×, freezes on pause, and releases its clock after every stop', async () => {
  const port = {} as { onmessage: (event: { data: Request }) => void }
  const send = (data: Request) => port.onmessage({ data })
  let frame!: WorkerFrame
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] })
  vi.stubGlobal('self', port)
  vi.stubGlobal('postMessage', (packet: FramePacket) => {
    frame = restoreFrame(structuredClone(packet), frame)!
  })
  try {
    await import('../packages/runtime/worker')
    send({ type: 'load', c: example('pot', 'c3'), firmware: dialSource, runId: 1 })
    let stop = 0
    for (const speed of [2, 0.01, 1]) {
      send({ type: 'speed', speed })
      send({ type: 'play' })
      vi.advanceTimersByTime(1000)
      send({ type: 'pause' })
      stop += 16000000 * speed
      expect(frame.cycle).toBe(stop)
      expect(frame.rate).toBeCloseTo(speed, 6)
      expect(vi.getTimerCount()).toBe(0)
      vi.advanceTimersByTime(60000)
    }
    send({ type: 'load', c: example('pwm', 'c3'), firmware: pwmSource, runId: 2 })
    send({ type: 'trigger', request: { pin: 'IO4', edge: 'rising' } })
    send({ type: 'play' })
    vi.advanceTimersByTime(40)
    expect(frame).toMatchObject({ cycle: 16000, paused: true, triggered: { pin: 'IO4' } })
    expect(vi.getTimerCount()).toBe(0)
    send({ type: 'stepTo', until: 1600000 })
    vi.advanceTimersByTime(100)
    expect(frame).toMatchObject({ cycle: 1600000, paused: true })
    expect(vi.getTimerCount()).toBe(0)
    send({ type: 'play' })
    send({ type: 'powerOff' })
    expect(frame.poweredOff).toBe(true)
    expect(vi.getTimerCount()).toBe(0)

    // Once the UI has saved the last frame, neither a stray input nor a
    // queued playback control can wake the discarded board.
    const final = frame
    send({ type: 'release' })
    send({ type: 'set', id: 'RV1', value: 25 })
    send({ type: 'play' })
    vi.advanceTimersByTime(100)
    expect(frame).toBe(final)
    expect(vi.getTimerCount()).toBe(0)

    send({ type: 'load', c: example('pot', 'c3'), firmware: dialSource, runId: 3 })
    const events = [25, 75].map((value) => ({ id: 'RV1', value, cycle: 16000 }))
    send({ type: 'replay', events, end: 200000 })
    vi.advanceTimersByTime(32)
    expect(frame).toMatchObject({ cycle: 200000, log: events, paused: true })
    expect(frame.adc.at(-1)?.code).toBe(4055)
    expect(vi.getTimerCount()).toBe(0)

    // A background tab resumes one minute late. Even repeated callbacks at
    // that instant cannot turn the entire missed minute into queued work.
    send({ type: 'play' })
    const late = performance.now() + 60000
    vi.spyOn(performance, 'now').mockReturnValue(late)
    vi.advanceTimersByTime(8)
    expect(frame.cycle).toBe(200000 + 12 * 16000)
    vi.advanceTimersByTime(80)
    send({ type: 'pause' })
    expect(frame.cycle).toBe(200000 + 24 * 16000)
    expect(vi.getTimerCount()).toBe(0)
    send({ type: 'play' })
    send({ type: 'release' })
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
