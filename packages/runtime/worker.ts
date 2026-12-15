import { Lab, emptyFrame, crossed, type Frame, type Stimulus, type Trigger } from './index'
import type { Circuit } from '../topology'

export type Command =
  | { type: 'load'; c: Circuit; firmware: string; runId: number }
  | { type: 'edit'; c: Circuit }
  | { type: 'set'; id: string; value: number; bounce?: boolean }
  | { type: 'contact'; id: string; bit: number; closed?: boolean }
  | { type: 'send'; text: string }
  | { type: 'speed'; speed: number }
  | { type: 'trigger'; request?: Trigger }
  | { type: 'step'; cycles: number }
  | { type: 'replay'; events: Stimulus[]; end: number }
  | { type: 'play' | 'pause' | 'powerOff' }

export type WorkerFrame = Frame & { runId: number; poweredOff?: boolean }
let lab: Lab,
  runId = 0,
  run = false,
  speed = 1,
  trigger: Trigger | undefined,
  last = 0,
  wall = 0,
  origin = 0,
  rate = 0
let replayEnd = Infinity
function publish(error?: string, triggered?: Trigger, poweredOff = false) {
  if (error) {
    run = false
    trigger = undefined
    postMessage({ ...emptyFrame, runId, error, paused: true } satisfies WorkerFrame)
    return
  }
  const frame = lab.frame()
  // Bound structured clone traffic. Retain the full-resolution ring for short captures.
  if (frame.trace.length > 2048) {
    frame.trace = frame.trace.slice(-2048)
    frame.gap = true
  }
  postMessage({ ...frame, runId, paused: !run, rate, triggered, poweredOff } satisfies WorkerFrame)
}
function stopOnEdge() {
  const fired = trigger
  trigger = undefined
  run = false
  publish(undefined, fired)
}
function clock() {
  last = wall = performance.now()
  origin = lab.cpu.cycles
  rate = 0
}
function tick() {
  if (!run) return
  try {
    const start = performance.now()
    const cycles = Math.max(1, Math.min(240000, Math.round((start - last) * 16000 * speed)))
    last = start
    const stop = lab.advance(Math.min(replayEnd, lab.cpu.cycles + cycles), trigger)
    if (stop) return stopOnEdge()
    if (lab.cpu.cycles >= replayEnd) {
      run = false
      replayEnd = Infinity
    }
    if (start - wall > 250) {
      rate = (lab.cpu.cycles - origin) / 16000 / (start - wall)
      origin = lab.cpu.cycles
      wall = start
    }
    if (!run || start - lastPost >= 32) {
      publish()
      lastPost = start
    }
  } catch (e) {
    publish(String(e))
  }
}
let lastPost = 0
setInterval(tick, 8)
self.onmessage = ({ data: cmd }: MessageEvent<Command>) => {
  try {
    switch (cmd.type) {
      case 'load':
        runId = cmd.runId
        run = false
        rate = 0
        replayEnd = Infinity
        lab = new Lab(cmd.c, cmd.firmware)
        // The following play, step or replay owns the first frame; a paused
        // cycle-zero frame here would briefly overwrite the recovered draft.
        return
      case 'edit':
        run = false
        lab.edit(cmd.c)
        break
      case 'play':
        clock()
        run = true
        break
      case 'pause':
        run = false
        break
      case 'powerOff':
        run = false
        trigger = undefined
        return publish(undefined, undefined, true)
      case 'step':
        run = false
        if (lab.advance(lab.cpu.cycles + cmd.cycles, trigger)) return stopOnEdge()
        break
      case 'set':
      case 'contact': {
        // A user can drive an input edge between CPU time slices.
        const before = lab.reading.logic
        if (cmd.type === 'set') lab.set(cmd.id, cmd.value, cmd.bounce)
        else lab.contact(cmd.id, cmd.bit, cmd.closed)
        if (trigger && crossed(trigger.edge, before[trigger.pin], lab.reading.logic[trigger.pin]))
          return stopOnEdge()
        break
      }
      case 'speed':
        speed = cmd.speed
        return
      case 'send':
        lab.replayable = false
        lab.cpu.send(cmd.text)
        break
      case 'trigger':
        trigger = cmd.request
        return
      case 'replay':
        lab.events = cmd.events.slice()
        replayEnd = cmd.end
        clock()
        run = true
        break
    }
    publish()
  } catch (e) {
    publish(String(e))
  }
}
