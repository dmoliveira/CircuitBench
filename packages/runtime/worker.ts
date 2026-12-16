import { Lab, emptyFrame, crossed, type Frame, type Stimulus, type Trigger } from './index'
import type { Circuit } from '../topology'

export type Command =
  | { type: 'load'; c: Circuit; firmware: string; runId: number }
  | { type: 'edit'; c: Circuit; runId: number }
  | { type: 'set'; id: string; value: number; bounce?: boolean }
  | { type: 'contact'; id: string; bit: number; closed?: boolean }
  | { type: 'turn'; id: string; quarters: number; bounce: boolean }
  | { type: 'send'; text: string }
  | { type: 'speed'; speed: number }
  | { type: 'trigger'; request?: Trigger }
  | { type: 'step'; cycles: number }
  | { type: 'stepTo'; until: number }
  | { type: 'replay'; events: Stimulus[]; end: number }
  | { type: 'play' | 'pause' | 'powerOff' }

type Update = {
  triggered?: Trigger
  poweredOff?: boolean
  edited?: boolean
  notice?: string
  error?: string
}
// Several controls can change at the same CPU tick. Echo the last applied
// request so a queued frame cannot enable capture for a newer setting.
export type Request = Command & { changeId?: number }
export type WorkerFrame = Frame & Update & { runId: number; changeId: number }
let lab: Lab,
  runId = 0,
  changeId = 0,
  run = false,
  speed = 1,
  trigger: Trigger | undefined,
  last = 0,
  wall = 0,
  origin = 0,
  rate = 0
let replayEnd = Infinity
// Longer guided advances yield between slices so Pause, triggers and
// wiring edits can interrupt them even on a slow classroom machine.
const stepSlice = 20 * 16000
let stepEnd = Infinity
function publish(update: Update = {}) {
  if (update.error) {
    run = false
    trigger = undefined
    postMessage({
      ...emptyFrame,
      runId,
      changeId,
      error: update.error,
      paused: true,
    } satisfies WorkerFrame)
    return
  }
  const frame = lab.frame(!run)
  // Bound structured clone traffic. Retain the full-resolution ring for short captures.
  if (frame.trace.length > 2048) {
    frame.trace = frame.trace.slice(-2048)
    frame.gap = true
  }
  postMessage({ ...frame, runId, changeId, rate, ...update } satisfies WorkerFrame)
}
function stopOnEdge() {
  const fired = trigger
  trigger = undefined
  run = false
  publish({ triggered: fired })
}
function clock() {
  last = wall = performance.now()
  origin = lab.cpu.cycles
  rate = 0
}
// A paused click can span an entire revolution. Show the LED over the
// final millisecond, so earlier clicks do not leave a frozen afterimage.
function finishTurn(end: number) {
  if (lab.advance(end - 16000, trigger)) return true
  lab.beginExposure()
  return lab.advance(end, trigger)
}
function tick() {
  if (!run) return
  try {
    const start = performance.now()
    const cycles =
      stepEnd !== Infinity
        ? stepSlice
        : Math.max(1, Math.min(240000, Math.round((start - last) * 16000 * speed)))
    last = start
    const until = Math.min(stepEnd, replayEnd, lab.cpu.cycles + cycles)
    const stop =
      until === replayEnd && lab.c.parts.some((p) => p.kind === 'encoder')
        ? finishTurn(until)
        : lab.advance(until, trigger)
    if (stop) return stopOnEdge()
    if (lab.cpu.cycles >= replayEnd) {
      run = false
      replayEnd = Infinity
    }
    if (lab.cpu.cycles >= stepEnd) run = false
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
    publish({ error: String(e) })
  }
}
let lastPost = 0
setInterval(tick, 8)
self.onmessage = ({ data: cmd }: MessageEvent<Request>) => {
  try {
    if (cmd.changeId !== undefined) changeId = cmd.changeId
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
        runId = cmd.runId
        run = false
        replayEnd = Infinity
        lab.edit(cmd.c)
        return publish({ edited: true })
      case 'play':
        stepEnd = Infinity
        clock()
        run = true
        break
      case 'pause':
        run = false
        break
      case 'powerOff':
        run = false
        trigger = undefined
        return publish({ poweredOff: true })
      case 'step':
      case 'stepTo':
        if (cmd.type === 'stepTo' && cmd.until > lab.cpu.cycles + stepSlice) {
          stepEnd = cmd.until
          clock()
          run = true
          return tick()
        }
        run = false
        // An absolute lesson target is idempotent, including two quick taps
        // before the first paused frame has reached the browser.
        if (lab.advance(cmd.type === 'stepTo' ? cmd.until : lab.cpu.cycles + cmd.cycles, trigger))
          return stopOnEdge()
        break
      case 'turn': {
        const end = lab.turn(cmd.id, cmd.quarters, cmd.bounce)
        if (!end) return publish({ notice: 'Turn queue full. Let the encoder finish this revolution.' })
        // A paused turn is a bounded step, leaving 4 ms for the last
        // contact to settle and the sketch to respond. Triggers still win.
        if (!run && finishTurn(end)) return stopOnEdge()
        break
      }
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
        return publish({ notice: lab.send(cmd.text) })
      case 'trigger':
        trigger = cmd.request
        return
      case 'replay':
        stepEnd = Infinity
        lab.events = cmd.events.slice()
        replayEnd = cmd.end
        clock()
        run = true
        break
    }
    publish()
  } catch (e) {
    publish({ error: String(e) })
  }
}
