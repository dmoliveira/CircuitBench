import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { lessonSource } from '../packages/board-c3'
import { checkLamp } from '../packages/lessons/checkLamp'
import { contactClass, lampClass } from '../packages/lessons/classroom'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8')
function runs(c = example('button'), image = hex) {
  const result = checkLamp(c, image)
  if ('unavailable' in result) throw Error(result.unavailable)
  return result.attempts
}

test('two cold boots exercise the real button, distinguish the three dark loads and leave the original alone', () => {
  const c = example('button')
  c.parts[2].setting = 1
  const prior = structuredClone(c)
  const [single, double] = runs(c)
  expect(c).toEqual(prior)
  expect([single.issue, double.issue]).toEqual([undefined, undefined])
  expect(single.changes.map((e) => [e.ms, e.applied, e.response])).toEqual([
    [100, 1600000, 1600158],
    [150, 2400002, 2400094],
  ])
  expect(double.changes.map((e) => [e.down, e.response! - e.applied])).toEqual([
    [true, 93],
    [false, 170],
    [true, 141],
    [false, 84],
  ])
  for (const [i, reason] of ['Reverse bias', 'Open return', 'Same strip'].entries()) {
    const { circuit } = lampClass.experiments[i + 1].build()
    for (const r of runs(circuit)) {
      expect(r.issue).toContain(reason)
      expect(r.changes[0]).toMatchObject({ input: 0, output: 1, amps: 0 })
    }
  }
})

test('C3 measures the same teaching press with and without the actual cathode jumper', () => {
  const c = example('button', 'c3')
  c.parts[0].value = 470
  c.parts[1].id = 'L2'
  c.parts[2].setting = 1
  c.wires[1] = { ...c.wires[1], id: 'W6', pins: ['c14', 'GND8'] }
  const before = structuredClone(c)
  const result = checkLamp(c, lessonSource)
  if ('unavailable' in result) throw Error(result.unavailable)
  expect(c).toEqual(before)
  expect(result.attempts.map((a) => a.issue)).toEqual([undefined, undefined])
  const currents = result.attempts.flatMap((a) => a.changes)
  expect(currents).toHaveLength(6)
  for (const e of currents) {
    expect(e.input).toBe(Number(!e.down))
    expect(e.output).toBe(Number(e.down))
    expect(e.amps).toBeCloseTo(e.down ? 1.3 / 505 : 0, 10)
    expect(e.outputVolts).toBeCloseTo(e.down ? 3.3 - 25 * e.amps : 0, 9)
    if (e.down) expect(e.disconnectedAmps).toBe(0)
  }
  expect(result.openReturn).toMatchObject({
    wire: 'W6',
    pins: ['c14', 'GND8'],
    change: { input: 0, output: 1, amps: 0, response: currents[0].response },
  })
  expect(result.openReturn?.change.outputVolts).toBeCloseTo(3.3, 10)
  const missing = { ...c, wires: c.wires.filter((w) => w.id !== 'W6') }
  const broken = checkLamp(missing, lessonSource)
  if ('unavailable' in broken) throw Error(broken.unavailable)
  expect(broken.openReturn).toBeUndefined()
  expect(broken.attempts.map((a) => a.fault?.code)).toEqual(['OPEN_RETURN', 'OPEN_RETURN'])
  expect(broken.attempts[0].changes[0]).toEqual(result.openReturn?.change)
  expect(broken.repair).toEqual({ kind: 'return', pins: ['GND', 'a14'] })
})

test('C3 checks the applied sketch, rejects false positives and keeps debounce on Uno', () => {
  const c = example('button', 'c3')
  for (const [source, why] of [
    [lessonSource.replace('INPUT_PULLUP', 'INPUT'), 'IO5 must be a high input'],
    [lessonSource.replace('!digitalRead(5)', 'HIGH'), 'drive IO4 low'],
    [lessonSource.replace('delay(1)', 'delay(250)'), 'IO4 did not drive high within 2 ms'],
  ]) {
    const check = checkLamp(c, source)
    if ('unavailable' in check) throw Error(check.unavailable)
    expect(check.openReturn).toBeUndefined()
    expect(check.repair).toBeUndefined()
    for (const pattern of check.attempts) expect(pattern.issue).toContain(why)
  }
  expect(checkLamp(c, lessonSource, 'debounce')).toHaveProperty('unavailable')
  c.parts[1].pins.reverse()
  expect(checkLamp(c, lessonSource)).toMatchObject({ repair: { kind: 'reverse', pins: ['d12', 'd14'] } })
})

test('the negative control never reads D2 but matches the entire first schedule', () => {
  const timed = readFileSync('tests/fixtures/timed-lamp.hex', 'utf8')
  const [single, double] = runs(example('button'), timed)
  expect(single.issue).toBeUndefined()
  expect(single.changes.map((e) => e.response)).toEqual([1601008, 2401011])
  expect(double.issue).toContain('within 2 ms')
  expect(double.changes[0]).toMatchObject({ input: 0, output: 0, amps: 0 })
})

test('equivalent wiring includes a cathode limiter, swapped contacts, renamed parts and a parallel return', () => {
  const c = example('button')
  const [r, led, button] = c.parts
  // D8 → LED → (1 kΩ || 2 kΩ) → GND. Positive current goes
  // against R1's lead ordering, and D8 names both a pad and a legacy part.
  r.pins = ['d14', 'b12']
  led.pins = ['b6', 'd12']
  led.id = 'D8'
  button.id = 'KEY9'
  button.pins.reverse()
  c.parts.push({ ...r, id: 'R9', pins: ['e12', 'e14'], value: 2000 })
  for (const a of runs(c)) {
    expect(a.issue).toBeUndefined()
    expect(a.through).toEqual(['D8', 'R1'])
    for (const s of a.changes) expect(s.amps).toBeCloseTo(s.down ? 3 / (35 + 2000 / 3) : 0, 10)
  }
})

test('a changed bias and a two-part limiter work with the same unmodified firmware', () => {
  const c = example('button')
  const r = c.parts[0]
  r.pins[1] = 'b9'
  c.parts.push(
    { ...r, id: 'R7', pins: ['e12', 'e9'] },
    { ...r, id: 'R3', pins: ['i18', 'i22'], value: 10000 },
  )
  c.wires.push({ id: 'W5', pins: ['5V', 'j18'], colour: '#dd4422' })
  for (const a of runs(c)) {
    expect(a.issue).toBeUndefined()
    expect(a.through).toEqual(['R1', 'R7', 'LED1'])
    expect(a.changes[0].amps).toBeCloseTo(3 / 2035, 10)
    expect(a.changes[0].disconnectedAmps).toBe(0)
  }
  c.parts[0].value = c.parts[3].value = 22
  expect(runs(c)[0].issue).toContain('outside the 20 mA')
})

test('a lit LED, a parasitic supply, a spare resistor and a missing input cannot pass', () => {
  const always = example('button')
  always.wires[0].pins[0] = '5V'
  expect(runs(always)[0].issue).toContain('before the first press')
  const extra = example('button')
  extra.parts.push({ ...extra.parts[0], id: 'R2', pins: ['c18', 'c12'], value: 3300 })
  extra.wires.push({ id: 'W5', pins: ['5V', 'a18'], colour: '#aadd99' })
  const fed = runs(extra)[0]
  expect(fed.issue).toContain('D8 disconnected')
  expect(fed.changes[0].disconnectedAmps).toBeCloseTo(3 / 3310, 10)
  const bypass = example('button')
  bypass.parts[1].value = 4.6 // 11.43 mA, within range even with R1 bypassed.
  bypass.wires.push({ id: 'W5', pins: ['d6', 'e12'], colour: '#dd8844' })
  const trial = runs(bypass)[0]
  expect(trial.changes[0].amps).toBeGreaterThan(0.01)
  expect(trial.issue).toContain('conducting resistor')
  const absent = example('button')
  absent.wires.splice(2, 1)
  expect(runs(absent)[0].issue).toContain('path from D2')
  expect(checkLamp(example('empty'), hex)).toHaveProperty('unavailable')
})

const filtered = readFileSync('fixtures/firmware/Debounce.hex', 'utf8')
function checks(image = filtered, c = example('debounce')) {
  const result = checkLamp(c, image, 'debounce')
  if ('unavailable' in result) throw Error(result.unavailable)
  return result.attempts
}

test('all four check runs match the actual classroom replays down to the last contact, D8 edge and end tick', () => {
  const attempts = checks()
  expect(attempts.map((a) => a.issue)).toEqual([undefined, undefined, undefined, undefined])
  expect(attempts.map((a) => a.contacts?.length)).toEqual([2, 14, 14, 28])
  for (const [i, attempt] of attempts.entries()) {
    const { circuit, events, end } = contactClass.experiments[i].build()
    const lab = new Lab(circuit, filtered)
    lab.events = events.slice()
    lab.advance(end)
    expect(attempt.end).toBe(lab.cpu.cycles)
    expect(attempt.contacts).toEqual(
      lab.log.map((e, k) => ({
        requested: events[k].cycle,
        applied: e.cycle,
        input: 1 - e.value,
      })),
    )
    const edges = lab.trace.filter(
      (s, n) =>
        n && typeof lab.trace[n - 1].bits.D8 === 'number' && s.bits.D8 !== lab.trace[n - 1].bits.D8,
    )
    expect(
      attempt.changes.flatMap((e) => (e.response == null ? [] : [[e.response, e.output, e.amps]])),
    ).toEqual(edges.map((s) => [s.cycle, s.bits.D8, s.values.LED1]))
  }
  expect(attempts[1].changes[0]).toMatchObject({
    applied: 720000,
    settled: 821761,
    response: 1148576,
    disconnectedAmps: 0,
  })
  expect(attempts[2]).toMatchObject({ goal: 'reject', through: [] })
  expect(attempts[2].changes.every((e) => e.output === 0 && e.amps === 0 && e.response == null)).toBe(
    true,
  )
})

test('early feedback, short pulses and a timer cannot pass the debounce exercise', () => {
  const raw = checks(hex)
  expect(raw[0].issue).toContain('too soon')
  expect(raw[1].unexpected).toMatchObject({ tick: 720081, output: 1 })
  expect(raw[2].issue).toContain('short tap')
  expect(raw[2].unexpected?.amps).toBeCloseTo(3 / 1035, 10)
  const timer = checks(readFileSync('tests/fixtures/timed-lamp.hex', 'utf8'))
  expect(timer[0].issue).toContain('within 21 ms')
  expect(timer[2].unexpected?.tick).toBe(1601008)
  expect([...raw, ...timer].every((a) => a.issue)).toBe(true)
})

test('the debounce check exercises the actual return, limiter and named switch', () => {
  const open = checks(filtered, example('open'))
  expect(open.map((a) => a.issue?.includes('Open return'))).toEqual([true, true, undefined, true])
  const c = example('debounce')
  c.parts[0].value = 2000
  c.parts[2].id = 'KEY9'
  const modified = checks(filtered, c)
  expect(modified.every((a) => !a.issue)).toBe(true)
  expect(modified[3].changes[2].amps).toBeCloseTo(3 / 2035, 10)
})
