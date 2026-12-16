import { solve, type Diagnostic, type Level } from '../electrical'
import { Lab, type Sample } from '../runtime'
import { compile, type Circuit, type Part } from '../topology'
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
  { unavailable: string } | { button: string; led: string; attempts: Attempt[]; repair?: Repair }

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
    input: lab.reading.logic.D2,
    output: lab.reading.logic.D8,
    amps: lab.reading.amps[led.id],
  })
  const inputMode = () => lab.drive.D2 === 'pull' || lab.drive.D2 === 'Z'
  const validLamp = (i: number, on: boolean) => (on ? i > lit && i <= 0.020001 : Math.abs(i) <= dark)
  // Check intervening states as well as endpoints. A pulse, a floating
  // interval or an extra output edge cannot disappear between observations.
  function stable(from: number, pressed: boolean, on: boolean, end = lab.trace.length) {
    if (lab.gap) return 'Older events left the capture history. Reduce unrelated switching and retry.'
    for (const s of lab.trace.slice(from, end)) {
      if (s.bits.D2 !== Number(!pressed))
        return `D2 changed unexpectedly at tick ${s.cycle}. Check the input bias.`
      if (s.bits.D8 !== Number(on)) {
        if (filtered) {
          attempt.unexpected = { tick: s.cycle, output: s.bits.D8, amps: current(s, led.id) ?? null }
          return `D8 changed at tick ${s.cycle}. ${ignore ? 'Keep the lamp off throughout the short tap.' : 'Ignore contact reversals and switch only once per sustained change.'}`
        }
        return `D8 changed unexpectedly at tick ${s.cycle}. It must follow the button.`
      }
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
          `${down ? 'Press' : 'Release'} at ${ms} ms: check the path from D2 through ${button.id} to GND.`,
        )
      if (state.output !== Number(wasOn) || !validLamp(state.amps, wasOn))
        return fail(
          `The contact changed D8 or ${led.id} before a firmware response. Check for a direct connection.`,
        )
    }
    const change = attempt.changes[index]
    const settled = lab.cpu.cycles
    if (filtered) change.settled = settled
    if (ignore) continue
    const afterInput = lab.trace.length
    const fired = lab.advance(settled + deadline * ticksPerMs, {
      pin: 'D8',
      edge: down ? 'rising' : 'falling',
    })
    Object.assign(change, reading())
    const interrupted = stable(afterInput, down, !down, lab.trace.length - Number(fired))
    if (interrupted) return fail(interrupted)
    const delay = lab.cpu.cycles - settled
    if (!fired || delay > deadline * ticksPerMs || lab.drive.D8 !== Number(down))
      return fail(
        `D8 did not drive ${down ? 'high' : 'low'} within ${deadline} ms. Check the sketch and D8 load.`,
      )
    change.response = lab.cpu.cycles
    if (filtered && delay < debounceWindow.minMs * ticksPerMs)
      return fail(
        `D8 switched too soon. Wait ${debounceWindow.minMs}–${deadline} ms from the last contact change.`,
      )
    if (change.input !== Number(!down)) return fail('D2 changed at the output edge. Check for feedback.')
    if (!validLamp(change.amps, down)) {
      const hint = lab.reading.diagnostics.find((d) => d.branch === led.id)
      if (hint) attempt.fault = hint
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

export function checkLamp(c: Circuit, image: string, mode: CheckMode = 'immediate'): LampCheck {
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
  const tests = mode === 'debounce' ? contactPatterns.filter((p) => p.goal !== 'explore') : patterns
  const attempts = tests.map((pattern) => run(initial, image, button, led, pattern))
  const fault = attempts.find((a) => a.fault)?.fault
  return {
    button: button.id,
    led: led.id,
    attempts,
    repair: fault && mode === 'immediate' ? repairFor(initial, image, button, led, fault) : undefined,
  }
}
