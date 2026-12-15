import { solve, type Level } from '../electrical'
import { Lab, type Sample } from '../runtime'
import type { Circuit, Part } from '../topology'

// Milliseconds from independent cold boots. The second pattern changes
// both phase and duration and requires a second press and release.
const patterns = [
  { name: 'Single press', ms: [100, 150] },
  { name: 'Double press', ms: [29, 43, 76, 109] },
]
const ticksPerMs = 16000
const dark = 1e-9
const lit = 1e-6

export type Change = {
  ms: number
  down: boolean
  applied: number
  response?: number
  input: Level
  output: Level
  amps: number
  disconnectedAmps?: number
}
export type Attempt = {
  name: string
  scheduleMs: number[]
  changes: Change[]
  through: string[]
  issue?: string
}
export type LampCheck = { unavailable: string } | { button: string; led: string; attempts: Attempt[] }

// Follow *conducting* resistors through the compiled nets in the direction
// of conventional current. Accept reversed resistors, split networks, and a
// limiter on either side. A spare resistor drawing the same current elsewhere
// or a jumper around the limiter must not qualify.
function route(lab: Lab, start: string, end: string): string[] | undefined {
  const { net } = lab.topology
  const paths = new Map([[net(start), [] as string[]]])
  for (const [at, ids] of paths) {
    if (at === net(end)) return ids
    for (const { kind, id, pins } of lab.c.parts) {
      if (kind !== 'resistor') continue
      const i = lab.reading.amps[id]
      if (Math.abs(i) < dark) continue
      const from = net(pins[i > 0 ? 0 : 1])
      const to = net(pins[i > 0 ? 1 : 0])
      if (at === from && !paths.has(to)) paths.set(to, [...ids, id])
    }
  }
}

function current(sample: Sample, id: string) {
  return sample.values[id in sample.bits ? `I:part:${id}` : id]
}

function run(
  c: Circuit,
  image: string,
  button: Part,
  led: Part,
  pattern: (typeof patterns)[number],
): Attempt {
  const lab = new Lab(c, image)
  const attempt: Attempt = { name: pattern.name, scheduleMs: [...pattern.ms], changes: [], through: [] }
  const fail = (issue: string) => ({ ...attempt, issue })
  const reading = () => ({
    input: lab.reading.logic.D2,
    output: lab.reading.logic.D8,
    amps: lab.reading.amps[led.id],
  })
  const inputMode = () => lab.drive.D2 === 'pull' || lab.drive.D2 === 'Z'
  const validLamp = (i: number, on: boolean) => (on ? i > lit && i <= 0.020001 : Math.abs(i) <= dark)
  // Check intervening states as well as endpoints. A pulse, a floating
  // interval or an extra output edge cannot disappear between observations.
  function stable(from: number, pressed: boolean, on: boolean, end = lab.trace.length) {
    if (lab.gap) return 'The capture clipped. Reduce unrelated switching and retry.'
    for (const s of lab.trace.slice(from, end)) {
      if (s.bits.D2 !== Number(!pressed))
        return `D2 changed unexpectedly at tick ${s.cycle}. Check the input bias.`
      if (s.bits.D8 !== Number(on))
        return `D8 changed unexpectedly at tick ${s.cycle}. It must follow the button.`
      const amps = current(s, led.id)
      if (amps == null || !validLamp(amps, on))
        return `${led.id} current left its expected range at tick ${s.cycle}.`
    }
    if (!inputMode()) return 'D2 must sense the button as an input.'
    if (end === lab.trace.length && lab.drive.D8 !== Number(on))
      return 'D8 must stay configured as an output.'
  }

  lab.advance(20 * ticksPerMs)
  if (!inputMode() || lab.reading.logic.D2 !== 1)
    return fail('With the button released, D2 must be a high input by 20 ms. Check the pull-up.')
  if (lab.drive.D8 !== 0 || lab.reading.logic.D8 !== 0)
    return fail('With the button released, the sketch must drive D8 low by 20 ms.')
  if (!validLamp(lab.reading.amps[led.id], false))
    return fail(`${led.id} already conducts before the first press. Check for a permanent supply.`)

  for (const [index, ms] of pattern.ms.entries()) {
    const down = index % 2 === 0
    const start = lab.trace.length
    lab.advance(ms * ticksPerMs)
    const early = stable(start, !down, !down)
    if (early) return fail(early)
    const applied = lab.cpu.cycles
    lab.set(button.id, Number(down))
    const change: Change = { ms, down, applied, ...reading() }
    attempt.changes.push(change)
    if (change.input !== Number(!down) || (down && Math.abs(lab.reading.amps[button.id]) <= dark))
      return fail(
        `${down ? 'Press' : 'Release'} at ${ms} ms: check the path from D2 through ${button.id} to GND.`,
      )
    if (change.output !== Number(!down) || !validLamp(change.amps, !down))
      return fail(
        `The contact changed D8 or ${led.id} before a firmware response. Check for a direct connection.`,
      )
    const afterInput = lab.trace.length
    const fired = lab.advance(applied + 2 * ticksPerMs, { pin: 'D8', edge: down ? 'rising' : 'falling' })
    Object.assign(change, reading())
    const interrupted = stable(afterInput, down, !down, lab.trace.length - Number(fired))
    if (interrupted) return fail(interrupted)
    if (!fired || lab.cpu.cycles - applied > 2 * ticksPerMs || lab.drive.D8 !== Number(down))
      return fail(`D8 did not drive ${down ? 'high' : 'low'} within 2 ms. Check the sketch and D8 load.`)
    change.response = lab.cpu.cycles
    if (change.input !== Number(!down)) return fail('D2 changed at the output edge. Check for feedback.')
    if (!validLamp(change.amps, down)) {
      const hint = lab.reading.diagnostics.find((d) => d.branch === led.id)
      return fail(
        hint?.message ??
          (down
            ? `D8 rose but ${led.id} needs more than 1 µA through a series resistor. Check both leads.`
            : `${led.id} still conducts after D8 falls. Check its supply.`),
      )
    }
    const warning = lab.reading.diagnostics.find(
      (d) => d.code === 'DRIVE_CONFLICT' || d.code === 'CURRENT_RANGE',
    )
    if (warning) return fail(warning.message)
    if (down) {
      const [a, k] = led.pins
      const feed = route(lab, 'D8', a),
        back = route(lab, k, 'GND')
      if (!feed || !back || !(feed.length + back.length))
        return fail(`Trace D8 through ${led.id} and at least one conducting resistor to GND.`)
      // A second power source could also feed the same anode. With D8
      // disconnected, the lamp must go dark at the same contact setting.
      const off = solve(c, lab.topology, { ...lab.drive, D8: 'Z' }, lab.inputs)
      change.disconnectedAmps = off.amps[led.id]
      if (change.disconnectedAmps > dark)
        return fail(`${led.id} still conducts with D8 disconnected. Trace the other supply.`)
      attempt.through = [...feed, led.id, ...back]
    }
  }
  const tail = lab.trace.length
  lab.advance((pattern.ms.at(-1)! + 12) * ticksPerMs)
  const late = stable(tail, false, false)
  return late ? fail(late) : attempt
}

export function checkLamp(c: Circuit, image: string): LampCheck {
  const buttons = c.parts.filter((p) => p.kind === 'button')
  const leds = c.parts.filter((p) => p.kind === 'led')
  if (
    c.board !== 'uno' ||
    buttons.length !== 1 ||
    leds.length !== 1 ||
    c.parts.some((p) => !['resistor', 'button', 'led'].includes(p.kind))
  )
    return {
      unavailable: 'This exercise checks one Uno, one pushbutton, one LED, resistors and jumpers.',
    }
  if (!c.parts.some((p) => p.kind === 'resistor'))
    return { unavailable: 'Add a resistor in the LED path before checking.' }
  const button = buttons[0],
    led = leds[0]
  const initial = { ...c, parts: c.parts.map((p) => (p === button ? { ...p, setting: 0 } : p)) }
  return {
    button: button.id,
    led: led.id,
    attempts: patterns.map((pattern) => run(initial, image, button, led, pattern)),
  }
}
