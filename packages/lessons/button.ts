import type { Frame } from '../runtime/frame'
import { profiles, type Circuit, type Topology } from '../topology'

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

// The diagram and board comparison describe two specific branches. Match
// their electrical connections (including equivalent sockets), not part IDs.
export function lampPath(c: Circuit, t: Topology, contact: 'button' | 'toggle' = 'button') {
  if (c.parts.length !== 3 || c.wires.length !== 4) return
  const sw = c.parts.find((p) => p.kind === contact)
  const led = c.parts.find((p) => p.kind === 'led')
  const resistor = c.parts.find((p) => p.kind === 'resistor')
  if (!sw || !led || !resistor) return
  const { input, output } = profiles[c.board]
  const other = contact === 'toggle' ? 1 : 2
  const same = (a: string, b: string) => t.net(a) === t.net(b)
  if (
    new Set([output, input, 'GND', led.pins[0]].map(t.net)).size === 4 &&
    [0, other].some((i) => same(sw.pins[i], input) && same(sw.pins[other - i], 'GND')) &&
    [0, 1].some((i) => same(resistor.pins[i], output) && same(resistor.pins[1 - i], led.pins[0])) &&
    same(led.pins[1], 'GND')
  )
    return { sw, led, resistor }
}

export type LampReference = {
  circuit: Circuit
  ohms: number
  knee: number
  light: Response
  earlier: boolean
  name: string
  firmware: string
  imageHash: string
}

// A measured reference is an immutable on-state from this revision. Never
// infer it from a high output, the current power state or a completed check.
export function unoReference(
  circuit: Circuit,
  topology: Topology,
  steps: ButtonSteps,
  project: Pick<LampReference, 'name' | 'firmware' | 'imageHash'>,
): LampReference | undefined {
  const { light } = steps
  if (circuit.board !== 'uno' || !light) return
  const path = lampPath(circuit, topology)
  if (!path || path.led.id !== light.id) return
  return {
    circuit,
    ohms: path.resistor.value,
    knee: path.led.value,
    light,
    earlier: light !== steps.press?.response,
    ...project,
  }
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
    let firstLight: Response | undefined
    for (let i = f.trace.length - 1; i >= 0; i--) {
      const sample = f.trace[i]
      if (
        sample.rewired ||
        sample.cycle < held.start ||
        (held.response && sample.cycle <= held.response.tick)
      )
        break
      if (held.end != null && sample.cycle >= held.end) continue
      if (sample.bits[input] !== 0 || sample.bits[output] !== 1) continue
      // A poll can execute on the contact tick. Require a real rising edge
      // during this press: another pin can change while the lamp stays high.
      const before = f.trace[i - 1]
      if (
        !before ||
        before.cycle < held.start ||
        before.rewired ||
        before.bits[input] !== 0 ||
        before.bits[output] !== 0
      )
        continue
      const { values } = sample
      const amps = values[led.id in sample.bits ? `I:part:${led.id}` : led.id]
      const low = values[input],
        high = values[output]
      if (amps == null || low == null || high == null) continue
      // Keep the earliest light regardless of display frame boundaries.
      // A dark edge can still supply a measured zero if nothing lit.
      const edge = { tick: sample.cycle, amps, id: led.id, input: low, output: high }
      if (amps > 1e-6) firstLight = edge
      else if (!held.response) response = edge
    }
    if (firstLight) light = response = firstLight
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
