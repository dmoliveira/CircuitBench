import type { ScopePairs } from '../instruments/setup'
import type { Frame } from '../runtime/frame'
import type { Circuit, Topology } from '../topology'

export type DriverEstimate = {
  ohms: number
  rounded?: number
  current: number
  reversed: [boolean, boolean]
}

export function driverReading(c: Circuit, t: Topology, f: Frame, pairs: ScopePairs) {
  const resistor = c.parts.find((p) => p.id === 'R1' && p.kind === 'resistor')
  // Read both channels from the same held scope state. A manually selected
  // socket can disappear from the trace when its last lead is removed.
  const values = f.cycle && !f.error ? f.trace.at(-1)?.values : undefined
  const levels = pairs.map(([pin, ref]) => [values?.[pin], values?.[ref]])
  const drops = levels.map(([a, b]) => (a == null || b == null ? undefined : a - b))
  const result = (reason?: string, estimate?: DriverEstimate) => ({
    resistor,
    levels,
    drops,
    reason,
    estimate,
  })
  if (c.board !== 'uno' || !resistor) return result('Fit R1 between D8 and the load.')
  if (!values) return result('Close DS1.1, then Step. Which end of R1 will be higher?')
  if (f.inputTick === f.cycle) return result('Step or Run to read the new inputs.')
  const pin = t.net('D8')
  const ends = resistor.pins.map(t.net)
  const load = ends.find((end) => end !== pin)
  if (!ends.includes(pin) || !load) return result('Connect one end of R1 to D8.')
  function orientation([a, b]: [string, string], from: string, to: string) {
    if (t.net(a) === from && t.net(b) === to) return false
    if (t.net(a) === to && t.net(b) === from) return true
  }
  const r = orientation(pairs[0], pin, load)
  const d = orientation(pairs[1], t.net('5V'), pin)
  if (r === undefined || d === undefined) return result('Use CH1 across R1 and CH2 between 5V and D8.')
  const [a, b] = drops
  if (a == null || b == null) return result('Use connected, recorded terminals on both channels.')
  if (f.drive.D8 === 0) return result('D8 is low. Close DS1.1 and Step to drive it high.')
  if (f.drive.D8 !== 1 || f.reading.logic.D8 === 'X')
    return result('Check the sketch and wiring. D8 must be driving high.')
  // A parallel load at D8 invalidates I(driver) = I(R1). The signed GPIO
  // current points into the chip, opposite to the current supplied to R1.
  const current = ((r ? -1 : 1) * a) / resistor.value
  if (Math.abs(current) < 1e-12) return result('No current through R1. Check the return to GND.')
  const supplied = -(values['I:D8'] ?? NaN)
  if (!(current > 0 && Math.abs(current - supplied) < 1e-12))
    return result('D8 and R1 carry different currents. Check for another path.')
  const sign = r === d ? 1 : -1
  const ratio = (x: number, y: number) => (sign * resistor.value * y) / x
  const x = Number(a.toFixed(3)),
    y = Number(b.toFixed(3))
  return result(undefined, {
    ohms: ratio(a, b),
    rounded: x && y ? ratio(x, y) : undefined,
    current,
    reversed: [r, d],
  })
}
