import { expect, test } from 'vitest'
import { parsePartValue } from '../apps/web/partValues'
import { resistorCode } from '../packages/scene/resistor'
import { catalogue, type Kind } from '../packages/topology'

test('resistor markings distinguish multiplier and tolerance, without rounding a custom value', () => {
  for (const [ohms, names] of [
    [0.47, 'Yellow Violet Silver Gold'],
    [4.7, 'Yellow Violet Gold Gold'],
    [470, 'Yellow Violet Brown Gold'],
    [1000, 'Brown Black Red Gold'],
    [2200, 'Red Red Red Gold'],
    [12700, 'Brown Red Violet Red Brown'],
    [1e8, 'Brown Black Violet Gold'],
  ] as const) {
    const code = resistorCode(ohms)!
    expect(code.bands.map((b) => b.name).join(' ')).toBe(names)
    expect(Number(code.figures) * code.multiplier).toBeCloseTo(ohms, 10)
  }
  expect(resistorCode(1001)).toBeUndefined()
  expect(resistorCode(0.001)).toBeUndefined()
})

test('component entries preserve units, decimal places and the underlying project value', () => {
  for (const [kind, text, expected] of [
    ['resistor', '2k', 2000],
    ['resistor', '2,2 kΩ', 2200],
    ['resistor', '1.001K', 1001],
    ['resistor', '470\u00a0Ω', 470],
    ['resistor', '1.5 kOhms', 1500],
    ['resistor', '1 mΩ', 0.001],
    ['pot', '100M', 1e8],
    ['button', ',1 Ω', 0.1],
    ['ldr', '0.01 MΩ', 10000],
    ['capacitor', '0,1', 0.1],
    ['capacitor', '100 nF', 0.1],
    ['capacitor', '2.2uF', 2.2],
    ['capacitor', '2,2 µF', 2.2],
    ['capacitor', '2.2μF', 2.2],
    ['capacitor', '1000 pF', 0.001],
    ['capacitor', '1e-6 F', 1],
    ['capacitor', '.001 mF', 1],
    ['led', '2180 mV', 2.18],
    ['diode', '0,7V', 0.7],
    ['cbt', '0x08', 8],
    ['cbt', '0X76', 118],
    ['cb8', '0', 0],
    ['cb8', '0xff', 255],
  ] as const) {
    expect(parsePartValue(kind, text), text).toEqual({ value: expected })
  }
  for (const kind of Object.keys(catalogue) as Kind[]) {
    const initial = catalogue[kind][2]
    expect(parsePartValue(kind, String(initial)), kind).toEqual({ value: initial })
  }
})

test('rejects invalid values, ambiguous prefixes and partial unit matches instead of stripping input', () => {
  const invalid: Partial<Record<Kind, string[]>> = {
    resistor: [
      '-1',
      '−1 Ω',
      '-0',
      '0',
      '',
      '  ',
      '2m',
      '0.9 mΩ',
      '2k2k',
      '2,200.0',
      '2 200',
      '2x',
      '1e',
      '1e999',
      '1e-5000',
      '101M',
      'NaN',
      'Infinity',
      '2kV',
      '470 Ω 1%',
      '1'.repeat(81),
    ],
    led: ['1 µF', '4k', '1 mΩ', '1.2.3 V', '1,2,3'],
    capacitor: ['999pF', '1 M', '2 V', '20 Ω', '1e3F', '0x01'],
    cb8: ['1.5', '0x100', '-1', '0x', '1e2'],
    cbt: ['7', '119', '0x77', '0x48h', '72 Ω', '12,1'],
  }
  for (const kind of Object.keys(invalid) as Kind[])
    for (const text of invalid[kind]!)
      expect(parsePartValue(kind, text), `${kind}: ${text}`).toMatchObject({ error: expect.any(String) })
})
