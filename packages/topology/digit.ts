import type { Part } from '.'

// CB-7 teaching display. Viewed from the front with the point at lower right,
// pin 1 is bottom left. Pins 3 and 8 are one internal metal lead frame.
export const isDigit = (kind: string) => kind === 'digit' || kind === 'digitCA'
export const displayLegs = ['e', 'd', 'COM', 'c', 'dp', 'b', 'a', 'COM', 'f', 'g']
export const segments7 = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp']
const indices = segments7.map((name) => displayLegs.indexOf(name))
export function displayPaths(p: Part) {
  return indices.map((index, i) => {
    // Both commons are the same conductor. Show the nearer one on each
    // row of the schematic so every physical leg can be probed.
    const common = p.pins[index < 5 ? 2 : 7]
    const pin = p.pins[index],
      label = segments7[i]
    const [from, to] = p.kind === 'digitCA' ? [common, pin] : [pin, common]
    return { id: p.id + label.toUpperCase(), label, from, to, value: p.value }
  })
}

// The dial positions sit well inside each of the 16 ADC bins. A preset
// changes only the wiper. The firmware and circuit decide what lights up.
export const digitDetent = (n: number) => Math.round(((n + 0.5) * 100) / 16)
