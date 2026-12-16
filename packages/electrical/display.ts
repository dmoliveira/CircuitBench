import { displayPaths } from '../topology/digit'
import type { Part } from '../topology'
import type { Reading } from '.'

// Decode conducting paths, never the dial or firmware output. An open LED
// can form another valid glyph even if the sketch reports the intended one.
const glyphs = [
  'abcdef',
  'bc',
  'abdeg',
  'abcdg',
  'bcfg',
  'acdfg',
  'acdefg',
  'abc',
  'abcdefg',
  'abcdfg',
  'abcefg',
  'cdefg',
  'adef',
  'bcdeg',
  'adefg',
  'aefg',
]
export function glyphName(active: string[]) {
  const letters = active.filter((name) => name !== 'dp').join('')
  const n = glyphs.indexOf(letters)
  const text = n < 0 ? (letters ? 'Partial' : '') : n.toString(16).toUpperCase()
  return text + (active.includes('dp') ? '.' : '') || 'Dark'
}

export function displayReading(p: Part, reading: Reading) {
  const paths = displayPaths(p)
  const active = paths.filter((ch) => reading.amps[ch.id] > 1e-9).map((ch) => ch.label)
  const sum = paths.reduce((total, ch) => total + (reading.amps[ch.id] ?? 0), 0)
  return { active, name: glyphName(active), sum }
}
