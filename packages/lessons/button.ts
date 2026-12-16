import type { Frame } from '../runtime/frame'
import { profiles, type Circuit } from '../topology'

type Response = {
  tick: number
  id: string
  amps: number
  input: number
  output: number
}
type Press = { start: number; end?: number; response?: Response }
export type ButtonSteps = {
  events: number
  earlier?: boolean
  press?: Press
  light?: Response
}

export function restartSteps(previous: ButtonSteps, events = 0): ButtonSteps {
  return { events, earlier: previous.earlier || !!previous.light }
}

export function buttonLamp(c: Circuit) {
  const lamps = c.parts.filter((p) => p.kind === 'led')
  return lamps.length === 1 ? lamps[0] : lamps.find((p) => p.id === 'LED1')
}

// Observe the switch that the guide actually operates, not every part whose
// name starts with SW or LED. Input times are applied CPU ticks, not key times.
// The contact and firmware response can both fall between two display frames.
export function observeButton(previous: ButtonSteps, c: Circuit, f: Frame): ButtonSteps {
  const button = c.parts.find((p) => p.kind === 'button')
  if (!button) return previous
  let { press, light } = previous
  const led = buttonLamp(c)
  const { input, output } = profiles[c.board]
  function observe(held: Press): Press {
    if (!led || (held.response && held.response === light)) return held
    let response = held.response
    for (let i = f.trace.length - 1; i >= 0; i--) {
      const sample = f.trace[i]
      if (sample.rewired || sample.cycle <= (held.response?.tick ?? held.start)) break
      if (held.end != null && sample.cycle >= held.end) continue
      if (sample.bits[input] !== 0 || sample.bits[output] !== 1) continue
      const { values } = sample
      const amps = values[led.id in sample.bits ? `I:part:${led.id}` : led.id]
      const low = values[input],
        high = values[output]
      if (amps == null || low == null || high == null) continue
      response = { tick: sample.cycle, amps, id: led.id, input: low, output: high }
      if (amps > 1e-6) {
        light = response
        break
      }
    }
    return response === held.response ? held : { ...held, response }
  }
  for (let i = previous.events; i < f.log.length; i++) {
    const event = f.log[i]
    if (event.id !== button.id) continue
    if (event.value) press = { start: event.cycle }
    else if (press && press.end == null) {
      press = observe({ ...press, end: event.cycle })
    }
  }
  if (press && press.end == null && f.inputs[button.id]) press = observe(press)
  if (press === previous.press && light === previous.light && f.log.length === previous.events)
    return previous
  return { ...previous, events: f.log.length, press, light }
}
