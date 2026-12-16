// Digit colours in increasing order. Gold and silver can also be multipliers.
const digits = [
  { name: 'Black', ink: '#191b1a' },
  { name: 'Brown', ink: '#80401b' },
  { name: 'Red', ink: '#cf271a' },
  { name: 'Orange', ink: '#fb8429' },
  { name: 'Yellow', ink: '#f5da29' },
  { name: 'Green', ink: '#20884c' },
  { name: 'Blue', ink: '#2770ad' },
  { name: 'Violet', ink: '#8b559d' },
  { name: 'Grey', ink: '#81878a' },
  { name: 'White', ink: '#fafafa' },
]
const gold = { name: 'Gold', ink: '#dba34f' }
const silver = { name: 'Silver', ink: '#b7c2c3' }

// Prefer the common four-band marking. Never silently round the part to fit
// the markings: a custom value can be simulated without a matching band code.
export function resistorCode(ohms: number) {
  if (!Number.isFinite(ohms) || ohms <= 0) return
  for (const places of [1, 2]) {
    const decimal = ohms.toExponential(places)
    if (Number(decimal) !== ohms) continue
    const [fraction, exponent] = decimal.split('e')
    const figures = fraction.replace('.', '')
    const power = Number(exponent) - places
    const multiplier = power === -2 ? silver : power === -1 ? gold : digits[power]
    if (!multiplier) return
    const tolerance = places === 1 ? 5 : 1
    const bands = [
      ...Array.from(figures, (digit) => digits[Number(digit)]),
      multiplier,
      tolerance === 5 ? gold : digits[1],
    ]
    return { bands, figures, multiplier: 10 ** power, tolerance }
  }
}
