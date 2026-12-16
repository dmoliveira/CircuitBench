import { solve, type Diagnostic, type Level } from '../electrical'
import { Lab, type Sample } from '../runtime'
import { compile, profiles, type Board, type Circuit, type Part } from '../topology'
import { lampPath } from './button'
import type { Repair } from './lamp'
import { contactEnd, contactPatterns, contactsAt, debounceWindow, type PressPattern } from './contacts'

// Milliseconds from independent cold boots. The second pattern changes
// both phase and duration and requires a second press and release.
const patterns: PressPattern[] = [
  { name: 'Single press', ms: [100, 150] },
  { name: 'Double press', ms: [29, 43, 76, 109] },
]
const ticksPerMs = 16000
const dark = 1e-9
const lit = 1e-6
export type CheckMode = 'immediate' | 'debounce'

export type Change = {
  ms: number
  down: boolean
  applied: number
  settled?: number
  response?: number
  input: Level
  output: Level
  inputVolts: number | null
  outputVolts: number | null
  amps: number
  disconnectedAmps?: number
}
export type Attempt = {
  name: string
  scheduleMs: number[]
  changes: Change[]
  through: string[]
  goal?: 'follow' | 'reject'
  end?: number
  contacts?: { requested: number; applied: number; input: Level }[]
  unexpected?: { tick: number; output: Level; amps: number | null }
  issue?: string
  fault?: Diagnostic
}
export type LampCheck =
  | { unavailable: string }
  | {
      board: Board
      button: string
      led: string
      attempts: Attempt[]
      repair?: Repair
      openReturn?: { wire: string; pins: string[]; change: Change }
    }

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

function run(c: Circuit, image: string, button: Part, led: Part, pattern: PressPattern): Attempt {
  const lab = new Lab(c, image)
  const { input, output } = profiles[c.board]
  const attempt: Attempt = { name: pattern.name, scheduleMs: [...pattern.ms], changes: [], through: [] }
  const filtered = !!pattern.goal
  const ignore = pattern.goal === 'reject'
  if (filtered) {
    attempt.goal = ignore ? 'reject' : 'follow'
    attempt.contacts = []
  }
  // A target of 20 millis() counts allows for clock quantisation and
  // polling. The phase-sensitive pair is intentionally not graded.
  const deadline = filtered ? debounceWindow.maxMs : 2
  const fail = (issue: string) => ({ ...attempt, issue })
  const reading = () => ({
    input: lab.reading.logic[input],
    output: lab.reading.logic[output],
    inputVolts: lab.reading.volts[input],
    outputVolts: lab.reading.volts[output],
    amps: lab.reading.amps[led.id],
  })
  const inputMode = () => lab.drive[input] === 'pull' || lab.drive[input] === 'Z'
  const validLamp = (i: number, on: boolean) => (on ? i > lit && i <= 0.020001 : Math.abs(i) <= dark)
  // Check intervening states as well as endpoints. A pulse, a floating
  // interval or an extra output edge cannot disappear between observations.
  function stable(from: number, pressed: boolean, on: boolean, end = lab.trace.length) {
    if (lab.gap) return 'Older events left the capture history. Reduce unrelated switching and retry.'
    for (const s of lab.trace.slice(from, end)) {
      if (s.bits[input] !== Number(!pressed))
        return `${input} changed unexpectedly at tick ${s.cycle}. Check the input bias.`
      if (s.bits[output] !== Number(on)) {
        if (filtered) {
          attempt.unexpected = {
            tick: s.cycle,
            output: s.bits[output],
            amps: current(s, led.id) ?? null,
          }
          return `${output} changed at tick ${s.cycle}. ${ignore ? 'Keep the lamp off throughout the short tap.' : 'Ignore contact reversals and switch only once per sustained change.'}`
        }
        return `${output} changed unexpectedly at tick ${s.cycle}. It must follow the button.`
      }
      const amps = current(s, led.id)
      if (amps == null || !validLamp(amps, on))
        return `${led.id} current left its expected range at tick ${s.cycle}.`
    }
    if (!inputMode()) return `${input} must sense the button as an input.`
    if (end === lab.trace.length && lab.drive[output] !== Number(on))
      return `${output} must stay configured as an output.`
  }

  lab.advance(20 * ticksPerMs)
  if (!inputMode() || lab.reading.logic[input] !== 1)
    return fail(`With the button released, ${input} must be a high input by 20 ms. Check the pull-up.`)
  if (lab.drive[output] !== 0 || lab.reading.logic[output] !== 0)
    return fail(`With the button released, the sketch must drive ${output} low by 20 ms.`)
  if (!validLamp(lab.reading.amps[led.id], false))
    return fail(`${led.id} already conducts before the first press. Check for a permanent supply.`)

  for (const [index, ms] of pattern.ms.entries()) {
    const down = index % 2 === 0
    const wasOn = !ignore && !down
    // Apply each reversal separately. The output and current must stay
    // steady through the entire burst, including between contact changes.
    for (const { cycle, value } of contactsAt(pattern, index)) {
      const start = lab.trace.length
      lab.advance(cycle)
      const early = stable(start, !value, wasOn)
      if (early) return fail(early)
      const applied = lab.cpu.cycles
      lab.set(button.id, value)
      const state = reading()
      attempt.contacts?.push({ requested: cycle, applied, input: state.input })
      if (attempt.changes.length === index) attempt.changes.push({ ms, down, applied, ...state })
      else Object.assign(attempt.changes[index], state)
      if (state.input !== 1 - value || (value && Math.abs(lab.reading.amps[button.id]) <= dark))
        return fail(
          `${down ? 'Press' : 'Release'} at ${ms} ms: check the path from ${input} through ${button.id} to GND.`,
        )
      if (state.output !== Number(wasOn) || !validLamp(state.amps, wasOn))
        return fail(
          `The contact changed ${output} or ${led.id} before a sketch response. Check for a direct connection.`,
        )
    }
    const change = attempt.changes[index]
    const settled = lab.cpu.cycles
    if (filtered) change.settled = settled
    if (ignore) continue
    const afterInput = lab.trace.length
    const fired = lab.advance(settled + deadline * ticksPerMs, {
      pin: output,
      edge: down ? 'rising' : 'falling',
    })
    Object.assign(change, reading())
    const interrupted = stable(afterInput, down, !down, lab.trace.length - Number(fired))
    if (interrupted) return fail(interrupted)
    const delay = lab.cpu.cycles - settled
    if (!fired || delay > deadline * ticksPerMs || lab.drive[output] !== Number(down))
      return fail(
        `${output} did not drive ${down ? 'high' : 'low'} within ${deadline} ms. Check the sketch and ${output} load.`,
      )
    change.response = lab.cpu.cycles
    if (filtered && delay < debounceWindow.minMs * ticksPerMs)
      return fail(
        `${output} switched too soon. Wait ${debounceWindow.minMs}–${deadline} ms from the last contact change.`,
      )
    if (change.input !== Number(!down))
      return fail(`${input} changed at the output edge. Check for feedback.`)
    if (!validLamp(change.amps, down)) {
      const hint = lab.reading.diagnostics.find((d) => d.branch === led.id)
      if (hint) attempt.fault = hint
      return fail(
        hint?.message ??
          (down
            ? `${output} rose but ${led.id} needs more than 1 µA through a series resistor. Check both leads.`
            : `${led.id} still conducts after ${output} falls. Check its supply.`),
      )
    }
    const warning = lab.reading.diagnostics.find(
      (d) => d.code === 'DRIVE_CONFLICT' || d.code === 'CURRENT_RANGE',
    )
    if (warning) return fail(warning.message)
    if (down) {
      const [a, k] = led.pins
      const feed = route(lab, output, a),
        back = route(lab, k, 'GND')
      if (!feed || !back || !(feed.length + back.length))
        return fail(`Trace ${output} through ${led.id} and at least one conducting resistor to GND.`)
      // A second power source could also feed the same anode. With the output
      // disconnected, the lamp must go dark at the same contact setting.
      const off = solve(c, lab.topology, { ...lab.drive, [output]: 'Z' }, lab.inputs)
      change.disconnectedAmps = off.amps[led.id]
      if (change.disconnectedAmps > dark)
        return fail(`${led.id} still conducts with ${output} disconnected. Trace the other supply.`)
      attempt.through = [...feed, led.id, ...back]
    }
  }
  const tail = lab.trace.length
  lab.advance(filtered ? contactEnd(pattern) : (pattern.ms.at(-1)! + 12) * ticksPerMs)
  if (filtered) attempt.end = lab.cpu.cycles
  const late = stable(tail, false, false)
  return late ? fail(late) : attempt
}

// A diagnostic locates a symptom. Only suggest a particular change if that
// change alone passes both patterns with this sketch on a disposable copy.
function repairFor(
  c: Circuit,
  image: string,
  button: Part,
  led: Part,
  fault: Diagnostic,
): Repair | undefined {
  const [a, k] = led.pins
  let repair: Repair
  let candidate: Circuit
  let lamp = led
  if (fault.code === 'OPEN_RETURN') {
    const t = compile(c)
    const from = t.headers.find((s) => s.strip === 'GND' && !t.used.has(s.id))
    const to = Object.values(t.holes).find((s) => s.strip === t.holes[k].strip && !t.used.has(s.id))
    if (!from || !to || c.wires.length >= 128) return
    let n = 1
    while ([...c.wires, ...c.parts].some((p) => p.id === `W${n}`)) n++
    repair = { kind: 'return', pins: [from.id, to.id] }
    candidate = { ...c, wires: [...c.wires, { id: `W${n}`, pins: repair.pins, colour: '#37404b' }] }
  } else if (fault.code === 'REVERSE_BIAS') {
    repair = { kind: 'reverse', pins: [k, a] }
    lamp = { ...led, pins: repair.pins }
    candidate = { ...c, parts: c.parts.map((p) => (p === led ? lamp : p)) }
  } else return
  try {
    if (patterns.every((p) => !run(candidate, image, button, lamp, p).issue)) return repair
  } catch {
    // A candidate that cannot be solved must not hide the original evidence.
  }
}

// Contrast a working Lab 16 press with the same press after removing just
// the return jumper. Don't assume a wire ID, a particular socket or even
// that opening the return produced the expected fault.
function openReturn(c: Circuit, image: string) {
  const t = compile(c)
  const path = lampPath(c, t)
  if (!path) return
  const strip = t.holes[path.led.pins[1]].strip
  const wire = c.wires.find((w) => w.pins.some((p) => t.holes[p].strip === strip))
  if (!wire) return
  const copy = { ...c, wires: c.wires.filter((w) => w !== wire) }
  const attempt = run(copy, image, path.sw, path.led, patterns[0])
  const change = attempt.changes[0]
  if (
    attempt.fault?.code === 'OPEN_RETURN' &&
    change?.response != null &&
    change.input === 0 &&
    change.output === 1 &&
    Math.abs(change.amps) <= dark
  )
    return { wire: wire.id, pins: wire.pins, change }
}

export function checkLamp(c: Circuit, image: string, mode: CheckMode = 'immediate'): LampCheck {
  if (mode === 'debounce' && c.board !== 'uno')
    return { unavailable: 'The debounce exercise needs Uno firmware.' }
  const buttons = c.parts.filter((p) => p.kind === 'button')
  const leds = c.parts.filter((p) => p.kind === 'led')
  if (
    buttons.length !== 1 ||
    leds.length !== 1 ||
    c.parts.some((p) => !['resistor', 'button', 'led'].includes(p.kind))
  )
    return {
      unavailable: 'This exercise checks one pushbutton, one LED, resistors and jumpers.',
    }
  if (!c.parts.some((p) => p.kind === 'resistor'))
    return { unavailable: 'Add a resistor in the LED path before checking.' }
  const button = buttons[0],
    led = leds[0]
  const initial = { ...c, parts: c.parts.map((p) => (p === button ? { ...p, setting: 0 } : p)) }
  const tests = mode === 'debounce' ? contactPatterns.filter((p) => p.goal !== 'explore') : patterns
  const attempts = tests.map((pattern) => run(initial, image, button, led, pattern))
  const fault = attempts.find((a) => a.fault)?.fault
  return {
    board: c.board,
    button: button.id,
    led: led.id,
    attempts,
    repair: fault && mode === 'immediate' ? repairFor(initial, image, button, led, fault) : undefined,
    openReturn:
      c.board === 'c3' && attempts.every((a) => !a.issue) ? openReturn(initial, image) : undefined,
  }
}
