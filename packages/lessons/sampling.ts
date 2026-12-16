import { greenhouse } from '../instruments/greenhouse'
import { Lab } from '../runtime'
import type { Circuit } from '../topology'
import { pulseLimit, pulseOrigin, type Comparison, type Pulse, type Trial } from './pulses'
export * from './pulses'

export function compareSampling(circuit: Circuit, pulse: Pulse, images: [string, string]): Comparison {
  if (
    circuit.board !== 'uno' ||
    !circuit.parts.some((p) => p.id === 'DS1' && p.kind === 'dip' && p.setting === 3)
  )
    return { unavailable: 'Fit the two-pole DIP switch DS1 on the Uno bench to try this experiment.' }
  const { offset, width } = pulse
  if (
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > pulseLimit ||
    !Number.isInteger(width) ||
    width < 1 ||
    width > pulseLimit
  )
    return { unavailable: 'Choose an offset and a positive duration up to 500 µs.' }
  const requested = [
    { id: 'DS1', cycle: pulseOrigin + offset, value: 0 },
    { id: 'DS1', cycle: pulseOrigin + offset + width, value: 3 },
  ]
  function measure(image: string): Trial {
    const lab = new Lab(circuit, image)
    lab.events = requested.slice()
    lab.advance(130 * 16000)
    const frame = lab.frame(true)
    const { scans, skipped, clipped } = greenhouse(frame)
    if (skipped || clipped || scans.length !== 6 || scans.some((s, i) => s.event !== 2 * i + 1))
      throw Error('Could not pair all six A4 → A5 reads with D8. Check the scan pin and its wiring.')
    return { applied: frame.log, scans, end: frame.cycle }
  }
  return { requested, trials: [measure(images[0]), measure(images[1])] }
}
