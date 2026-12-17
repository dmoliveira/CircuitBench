import { Lab, emptyFrame, crossed, type Frame, type Stimulus, type Trigger } from './index'
import { ticksPerSecond } from './clock'
import { FrameSender } from './transport'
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
  | { type: 'play' | 'pause' | 'powerOff' | 'release' }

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
let lab: Lab | undefined,
  runId = 0,
  changeId = 0,
  timer: ReturnType<typeof setInterval> | undefined,
  speed = 1,
  trigger: Trigger | undefined,
  last = 0,
  wall = 0,
  origin = 0,
  target = 0,
  rate = 0
let replayEnd = Infinity
const ticksPerMs = ticksPerSecond / 1000
// Keep free-running slices short enough to service controls on dense circuits.
// Fixed lesson targets can use a longer slice and still yield between steps.
const liveSlice = 12 * ticksPerMs
const stepSlice = 20 * ticksPerMs
let stepEnd = Infinity
let sender = new FrameSender()
function publish(update: Update = {}) {
  if (update.error) {
    release()
    postMessage(sender.packet({ ...emptyFrame, runId, changeId, error: update.error, paused: true }))
    return
  }
  if (lab) postMessage(sender.packet({ ...lab.frame(!timer), runId, changeId, rate, ...update }))
}
function stopOnEdge() {
  const fired = trigger
  trigger = undefined
  halt()
  publish({ triggered: fired })
}
function halt() {
  clearInterval(timer)
  timer = undefined
}
function release() {
  halt()
  lab = undefined
  trigger = undefined
  sender = new FrameSender()
}
function startClock() {
  if (!lab) return
  halt()
  last = wall = performance.now()
  target = origin = lab.cpu.cycles
  rate = 0
  // At 2× an 8 ms interval needs 16 simulated ms even without timer jitter.
  timer = setInterval(tick, stepEnd === Infinity && speed > 1 ? 5 : 8)
}
// A paused click can span an entire revolution. Show the LED over the
// final millisecond, so earlier clicks do not leave a frozen afterimage.
function finishTurn(lab: Lab, end: number) {
  if (lab.advance(end - ticksPerMs, trigger)) return true
  lab.beginExposure()
  return lab.advance(end, trigger)
}
function tick() {
  if (!timer || !lab) return
  try {
    const start = performance.now()
    let until = Math.min(stepEnd, replayEnd, lab.cpu.cycles + stepSlice)
    if (stepEnd === Infinity) {
      // Carry fractional ticks and short scheduling delays across callbacks.
      // After a suspended tab, keep at most one extra slice to catch up.
      const limit = lab.cpu.cycles + liveSlice
      target = Math.min(limit + liveSlice, target + (start - last) * ticksPerMs * speed)
      until = Math.min(replayEnd, limit, Math.round(target))
    }
    last = start
    const stop =
      until === replayEnd && lab.c.parts.some((p) => p.kind === 'encoder')
        ? finishTurn(lab, until)
        : lab.advance(until, trigger)
    if (stop) return stopOnEdge()
    if (lab.cpu.cycles >= replayEnd) {
      halt()
      replayEnd = Infinity
    }
    if (lab.cpu.cycles >= stepEnd) halt()
    if (start - wall > 250) {
      rate = (lab.cpu.cycles - origin) / ticksPerMs / (start - wall)
      origin = lab.cpu.cycles
      wall = start
    }
    if (!timer || start - lastPost >= 32) {
      publish()
      lastPost = start
    }
  } catch (e) {
    publish({ error: String(e) })
  }
}
let lastPost = 0
self.onmessage = ({ data: cmd }: MessageEvent<Request>) => {
  try {
    if (cmd.changeId !== undefined) changeId = cmd.changeId
    switch (cmd.type) {
      case 'release':
        return release()
      case 'speed':
        speed = cmd.speed
        if (timer && stepEnd === Infinity) startClock()
        return
      case 'trigger':
        trigger = cmd.request
        return
      case 'load':
        runId = cmd.runId
        halt()
        rate = 0
        replayEnd = Infinity
        lab = new Lab(cmd.c, cmd.firmware)
        // The following play, step or replay owns the first frame; a paused
        // cycle-zero frame here would briefly overwrite the recovered draft.
        return
    }
    if (!lab) return
    switch (cmd.type) {
      case 'edit':
        runId = cmd.runId
        halt()
        replayEnd = Infinity
        lab.edit(cmd.c)
        return publish({ edited: true })
      case 'play':
        stepEnd = Infinity
        startClock()
        break
      case 'pause':
        halt()
        break
      case 'powerOff':
        halt()
        trigger = undefined
        return publish({ poweredOff: true })
      case 'step':
      case 'stepTo':
        if (cmd.type === 'stepTo' && cmd.until > lab.cpu.cycles + stepSlice) {
          stepEnd = cmd.until
          startClock()
          return tick()
        }
        halt()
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
        if (!timer && finishTurn(lab, end)) return stopOnEdge()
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
      case 'send':
        return publish({ notice: lab.send(cmd.text) })
      case 'replay':
        stepEnd = Infinity
        lab.events = cmd.events.slice()
        replayEnd = cmd.end
        startClock()
        break
    }
    publish()
  } catch (e) {
    publish({ error: String(e) })
  }
}
