import { expect, test } from 'vitest'
import { compile, type Circuit } from '../packages/topology'
import { example } from '../packages/topology/examples'
import { solve, resistance, commitCapacitors, type Inputs } from '../packages/electrical'
import fixture from '../fixtures/circuits/button.json'

test('N01: contacts, central trench, split rails, alias and jumper removal', () => {
  const c = example('button'),
    t = compile(c)
  for (const group of fixture.nets) expect(new Set(group.map(t.net)).size).toBe(1)
  expect(t.net('e4')).not.toBe(t.net('f4'))
  expect(t.net('T+1')).not.toBe(t.net('T+20'))
  expect(resistance(c, t, 'T+1', 'T+20')).toBe(Infinity)
  expect(resistance(c, t, 'e22', 'f22')).toBe(0)
  expect(resistance(c, t, 'e22', 'e25')).toBe(Infinity)
  expect(t.net('A5')).toBe(t.net('SCL'))
  const wire = { id: 'W7', pins: ['T+2', 'T+22'], colour: '#ff6644' }
  c.wires.push(wire)
  const joined = compile(c)
  expect(joined.net('T+1')).toBe(joined.net('T+20'))
  expect(resistance(c, joined, 'T+1', 'T+20')).toBe(0)
  c.wires.push({ ...wire, id: 'W8' })
  expect(() => compile(c)).toThrow(/already holds/)
  c.wires.splice(4)
  expect(compile(c).net('T+1')).not.toBe(compile(c).net('T+20'))
})
test('passive meter sees alternate switch paths without merging nets or energising the circuit', () => {
  const c = example('switches'),
    t = compile(c)
  const read = () => resistance(c, t, 'e9', 'f9')
  expect(read()).toBe(Infinity)
  c.parts[0].setting = 1
  expect(read()).toBeCloseTo(0.1, 12)
  c.parts[0].setting = 2
  expect(read()).toBeCloseTo(30000.1, 6)
  c.parts[0].setting = 3
  expect(read()).toBeCloseTo(1 / (1 / 0.1 + 1 / 30000.1), 12)
  expect(resistance(c, t, '5V', 'GND')).toBeCloseTo(10000 + 1 / (1 / 20000.1 + 1 / 10000.1), 6)
  expect(t.net('e9')).not.toBe(t.net('f9'))
  expect(solve(c, t, {}).volts.A0).toBeCloseTo(2.99999, 6)
})
test('unpowered resistance includes both track segments and parallel loads, excludes semiconductors and charge', () => {
  for (const [key, r] of [
    ['loaded', 15000],
    ['divider', 20000],
    ['pot', 10000],
    ['rc', Infinity],
    ['first', Infinity],
  ] as const) {
    const c = example(key),
      t = compile(c)
    expect(resistance(c, t, '5V', 'GND')).toBeCloseTo(r, 6)
    expect(resistance(c, t, 'GND2', '5V')).toBeCloseTo(r, 6)
  }
  const pot = example('pot')
  pot.parts[0].setting = 25
  expect(resistance(pot, compile(pot), 'A0', 'GND')).toBeCloseTo(2500, 6)
  const ntc = example('heat')
  ntc.parts[0].setting = 50
  expect(resistance(ntc, compile(ntc), 'A0', '5V')).toBeCloseTo(3588.18, 1)
})
function press(c: Circuit) {
  return solve(c, compile(c), { D8: 1, D2: 'pull' }, { SW1: 1 })
}
test('a removed return extinguishes the lamp without pulling down D8', () => {
  const { volts, amps, logic, faults, diagnostics } = press(example('open'))
  expect(logic.D8).toBe(fixture.fault.whilePressed.output)
  expect(amps.LED1).toBe(fixture.fault.whilePressed.amps)
  expect(volts.d14).toBeNull()
  expect(faults.join()).toMatch(/Open return/)
  expect(diagnostics[0]).toMatchObject({ code: 'OPEN_RETURN', pins: ['d12', 'd14'], branch: 'LED1' })
  const clean = press(example('button'))
  expect(clean.logic.D2).toBe(0)
  expect(clean.amps.LED1).toBeCloseTo(3 / 1035, 10)
  expect(clean.volts.D8).toBeLessThan(5)
  const reversed = press(example('reverse'))
  expect(reversed.faults.join()).toMatch(/Reverse bias/)
  const [anode, cathode] = reversed.diagnostics[0].pins
  expect(reversed.volts[anode]! - reversed.volts[cathode]!).toBeCloseTo(-5, 10)
  expect(reversed.amps.LED1).toBe(0)
})
test('N02: shorted LED shows zero volts', () => {
  const c = example('button')
  c.parts[1].pins[1] = 'e12'
  const r = press(c)
  expect(r.faults.join()).toMatch(/Same strip/)
  expect(r.volts.d12).toBe(r.volts.e12)
  expect(r.amps.LED1).toBe(0)
  expect(r.diagnostics[0]).toMatchObject({ code: 'SAME_STRIP', pins: ['d12', 'e12'] })
  c.parts[1].pins[1] = 'd14'
  c.wires.push({ id: 'W5', pins: ['c12', 'c14'], colour: '#445566' })
  const wired = press(c)
  expect(wired.diagnostics[0]).toMatchObject({ code: 'SHARED_NET', pins: ['d12', 'd14'] })
  expect(wired.faults.join()).not.toMatch(/Same strip/)
})
test('D01/D02: strong contention, released open drain, weak bias', () => {
  const c = example('empty')
  c.wires.push({ id: 'W1', pins: ['D2', 'D3'], colour: '#aa2255' })
  const t = compile(c)
  const r = solve(c, t, { D2: 1, D3: 0 })
  expect(r.logic.D2).toBe('X')
  expect(r.faults.join()).toMatch(/Drive conflict/)
  expect(r.diagnostics[0]).toMatchObject({ code: 'DRIVE_CONFLICT', pins: ['D2', 'GND'], branch: 'I:D2' })
  expect(r.volts.D2).toBeCloseTo(2.5)
  expect(r.amps['I:D2']).toBeCloseTo(-0.1)
  expect(solve(c, t, { D2: 'open' }).logic.D2).toBe('Z')
  expect(solve(c, t, { D2: 'open', D3: 'pull' }).logic.D2).toBe(1)
})
test('A01/A02: response to loading through actual breadboard', () => {
  for (const key of ['divider', 'loaded'] as const) {
    const c = example(key),
      r = solve(c, compile(c), {})
    expect(r.volts.A0).toBeCloseTo(key === 'loaded' ? 5 / 3 : 2.5, 7)
    expect(r.residual).toBeLessThan(1e-12)
  }
})
test('A03: max error and first-order convergence on an actual compiled RC network', () => {
  const c = example('rc'),
    t = compile(c)
  const errors = [50, 100, 200].map((n) => {
    const h: Inputs = {}
    let max = 0
    for (let i = 1; i <= 5 * n; i++) {
      const r = solve(c, t, {}, {}, h, 0.001 / n)
      commitCapacitors(c, r, h)
      max = Math.max(max, Math.abs(h.C1 - 5 * (1 - Math.exp(-i / n))))
    }
    return max
  })
  expect(errors[1]).toBeLessThan(0.01)
  for (let i = 0; i < 2; i++) expect(errors[i] / errors[i + 1]).toBeCloseTo(2, 1)
})
