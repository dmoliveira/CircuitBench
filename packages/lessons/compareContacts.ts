import { debounce } from '../instruments/debounce'
import { Lab, type Frame } from '../runtime'
import { compile, type Circuit } from '../topology'
import { lampPath } from './button'
import type { Experiment } from './classroom'
import { contactEnd, contactPatterns, contactSchedule } from './contacts'

export type SwitchTrial = Pick<Frame, 'cycle' | 'trace'>
export type SwitchComparison =
  | { unavailable: string }
  | { replay: ReturnType<Experiment['build']>; trials: [SwitchTrial, SwitchTrial] }

// Each sketch gets a cold boot with the same physical load and the same
// requested switch times. Never feed one CPU's instruction boundaries to
// the other. The ideal lane is computed later from each measured input.
export function compareContacts(
  c: Circuit,
  pattern: number,
  images: [string, string],
): SwitchComparison {
  const schedule = contactPatterns[pattern]
  const path = c.board === 'uno' && lampPath(c, compile(c))
  if (!path || !schedule)
    return {
      unavailable:
        'Use the two starter paths: button from D2 to GND, and D8 through the resistor and LED to GND. Check the wiring or Undo.',
    }
  const { sw } = path
  const initial = { ...c, parts: c.parts.map((p) => (p === sw ? { ...p, setting: 0 } : p)) }
  const requested = contactSchedule(schedule, sw.id)
  const end = contactEnd(schedule)
  function measure(image: string): SwitchTrial {
    const lab = new Lab(initial, image)
    lab.events = requested.slice()
    lab.advance(end)
    const { trace, cycle, log, gap } = lab.frame(true)
    const { gaps, intervals, actual } = debounce(trace, cycle, 0)
    if (
      gap ||
      gaps ||
      intervals.length !== requested.length ||
      log.length !== requested.length ||
      requested.some(({ cycle, value }, i) => {
        const edge = intervals[i]
        const applied = log[i]
        return (
          applied.cycle < cycle ||
          applied.cycle - cycle > 4 ||
          applied.value !== value ||
          edge.cycle !== applied.cycle ||
          edge.input !== 1 - value
        )
      })
    )
      throw Error('Could not match every requested contact to a measured D2 change.')
    if (
      actual !== intervals.filter((e) => e.response != null).length ||
      intervals.some((e) => e.observed !== 'paired' && e.observed !== 'none')
    )
      throw Error('Could not identify individual D8 responses. Check the LED load.')
    return { trace, cycle }
  }
  return {
    replay: { circuit: initial, events: requested, end },
    trials: [measure(images[0]), measure(images[1])],
  }
}
