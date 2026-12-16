import { catalogue, validValue, valueLimits, type Kind } from '../../packages/topology'

const exponent: Record<string, number> = {
  p: -12,
  n: -9,
  u: -6,
  m: -3,
  '': 0,
  k: 3,
  K: 3,
  M: 6,
}

function scale(unit: string, suffix: string) {
  if (!suffix) return 0
  if (unit === 'Ω') {
    const m = suffix.replace(/ohms?$/i, 'Ω').match(/^([mkKM]?)(?:\s*Ω)?$/)
    if (m) return exponent[m[1]]
  }
  if (unit === 'V') {
    const m = suffix.match(/^([umkK]?)\s*[vV]$/)
    if (m) return exponent[m[1]]
  }
  if (unit === 'µF') {
    const m = suffix.match(/^([pnum]?)\s*[fF]?$/)
    // Project capacitances are in microfarads. An explicit F means farads.
    if (m) return exponent[m[1]] + 6
  }
}

export function valueExample(kind: Kind) {
  const unit = catalogue[kind][3]
  if (unit === 'Ω') return '470 Ω, 2.2k or 2,2 kΩ'
  if (unit === 'µF') return '0.1 µF, 100nF or 0,1u'
  if (unit === 'V') return '2.1 V, 2,1 or 700 mV'
  return kind === 'cbt' ? '72 or 0x48' : '150 or 0x96'
}

type Result = { value: number; error?: never } | { error: string; value?: never }

// Parse the whole entry. Neither parseFloat's partial matches nor an HTML
// number input's silent removal of commas/letters is safe for a component.
export function parsePartValue(kind: Kind, input: string): Result {
  if (input.length > 80) return { error: 'Use a shorter value.' }
  const text = input.trim().replaceAll('Ω', 'Ω').replace(/[µμ]/g, 'u').replace('−', '-')
  const unit = catalogue[kind][3]
  const { min, max, integer } = valueLimits(kind)
  if (!text) return { error: 'Enter a value.' }
  let value: number
  if (integer) {
    if (!/^(?:\d+|0[xX][0-9a-fA-F]+)$/.test(text))
      return { error: 'Enter a whole number in decimal or hexadecimal.' }
    value = Number(text)
  } else {
    const m = text.match(/^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))(?:[eE]([+-]?\d+))?\s*(.*)$/)
    if (unit === 'Ω' && m?.[3] === 'm') return { error: 'Use mΩ for milliohms or MΩ for megohms.' }
    const power = m && scale(unit, m[3])
    if (!m || power == null)
      return { error: `Use ${unit} and one decimal point or comma, without thousands separators.` }
    // Shift the decimal exponent before converting to binary. For example
    // 1.001k and 1001 Ω must commit the exact same number and undo boundary.
    value = Number(`${m[1].replace(',', '.')}e${Number(m[2] ?? 0) + power}`)
  }
  if (!validValue(kind, value)) {
    if (!Number.isFinite(value)) return { error: 'Use a smaller number.' }
    const limit = value < min ? `at least ${min}` : `at most ${max}`
    return { error: `Enter ${limit}${integer ? '' : ` ${unit}`}.` }
  }
  return { value }
}
