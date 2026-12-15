import { Lab, emptyFrame, type Stimulus } from './index'
import type { Circuit } from '../topology'

export type Command =
  | { type: 'load'; c: Circuit; firmware: string }
  | { type: 'edit'; c: Circuit }
  | { type: 'set'; id: string; value: number; bounce?: boolean }
  | { type: 'contact'; id: string; bit: number; closed?: boolean }
  | { type: 'send'; text: string }
  | { type: 'speed'; speed: number }
  | { type: 'trigger'; pin: string }
  | { type: 'step'; cycles: number }
  | { type: 'replay'; events: Stimulus[]; end: number }
  | { type: 'play' | 'pause' }

let lab: Lab,
  run = false,
  speed = 1,
  trigger = '',
  last = 0,
  wall = 0,
  origin = 0,
  rate = 0
let replayEnd = Infinity
function publish(error?: string) {
  if (error) {
    run = false
    postMessage({ ...emptyFrame, error, paused: true })
    return
  }
  const frame = lab.frame()
  // Bound structured clone traffic. Retain the full-resolution ring for short captures.
  if (frame.trace.length > 2048) {
    frame.trace = frame.trace.slice(-2048)
    frame.gap = true
  }
  postMessage({ ...frame, paused: !run, rate })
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
    if (stop || lab.cpu.cycles >= replayEnd) {
      run = false
      trigger = ''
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
      case 'step':
        run = false
        lab.advance(lab.cpu.cycles + cmd.cycles)
        break
      case 'set':
        lab.set(cmd.id, cmd.value, cmd.bounce)
        break
      case 'contact':
        lab.contact(cmd.id, cmd.bit, cmd.closed)
        break
      case 'speed':
        speed = cmd.speed
        return
      case 'send':
        lab.replayable=false
        lab.cpu.send(cmd.text)
        break
      case 'trigger':
        trigger = cmd.pin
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
