import type { Part } from '../../packages/topology'
import { displayPaths } from '../../packages/topology/digit'
import { rgbKnees, segments, type Driver, type Level, type Reading } from '../../packages/electrical'

// A tiny negative solver residual must not suggest a reversed voltage
// or current when all the displayed digits are zero.
const digits = (value: number) => value.toFixed(3).replace(/^-0\.000$/, '0.000')
export const voltage = (u: number | null | undefined) => (u == null ? '—' : `${digits(u)} V`)
export const current = (i: number | undefined) => (i == null ? '—' : `${digits(i * 1000)} mA`)

// A driver can be high impedance while the *net* has a precise voltage.
// Likewise, a digital input in the undefined band can be sampled by the ADC.
export const levelLabel = (bit: Level) =>
  bit === 'Z' ? 'Floating · Z' : bit === 'X' ? 'Unknown · X' : bit ? 'High · 1' : 'Low · 0'
export const driverLabel = (driver: Driver) =>
  driver === 'Z'
    ? 'High impedance'
    : driver === 'open'
      ? 'Released'
      : driver === 'pull'
        ? 'Input · pull-up'
        : driver
          ? 'Driving high'
          : 'Driving low'

// The solver names the first path after the component. Extra paths have
// their own current and, for the RGB LED, a different forward knee.
export function branches(p: Part, input = p.setting) {
  const [a, b, c, d] = p.pins
  const path = (from: string, to: string, suffix = '', label = '', value = p.value) => ({
    from,
    to,
    id: p.id + suffix,
    label,
    value,
  })
  switch (p.kind) {
    case 'digit':
    case 'digitCA':
      return displayPaths(p)
    case 'cb8':
      return [path(p.pins[5], p.id, '', 'MISO driver')]
    case 'cbt':
      return [path(p.pins[5], p.id, '', 'SDA sink')]
    case 'dip':
      return [path(a, b, '', 'Switch 1'), path(c, d, 'B', 'Switch 2')]
    case 'encoder':
      return [path(a, b, '', 'A → COM'), path(c, b, 'B', 'B → COM')]
    case 'rgb': {
      const [red, green, blue] = rgbKnees(p.value)
      return [path(a, b, '', 'Red', red), path(c, b, 'G', 'Green', green), path(d, b, 'B', 'Blue', blue)]
    }
    case 'pot': {
      const [first, second] = segments(p.value, input)
      return [path(a, b, '', '1 → W', first), path(b, c, 'B', 'W → 3', second)]
    }
    case 'button':
      return [path(a, c)]
    default:
      return [path(a, b)]
  }
}

export function mix(p: Part, reading: Reading) {
  const channels = branches(p)
  const sum = channels.reduce((total, ch) => total + (reading.amps[ch.id] ?? 0), 0)
  const active = channels.filter((ch) => reading.amps[ch.id] > 1e-9)
  const name = active.map((ch) => ch.label).join(' + ') || 'Off'
  return { channels, sum, name }
}
