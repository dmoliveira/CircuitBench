import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { observeButton, restartSteps } from '../packages/lessons/button'
import { checkLamp } from '../packages/lessons/checkLamp'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8')

test('only a measured light during contact counts, even when both edges arrive in one worker frame', () => {
  for (const key of ['button', 'open', 'reverse'] as const) {
    for (const ticks of [0, 40, 160, 32000]) {
      const c = example(key)
      const lab = new Lab(c, hex)
      lab.events = [
        { id: 'SW1', cycle: 1600000, value: 1 },
        { id: 'SW1', cycle: 1600000 + ticks, value: 0 },
      ]
      lab.advance(2000000)
      const f = lab.frame(true)
      const result = observeButton({ events: 0 }, c, f)
      expect(f.inputs.SW1).toBe(0)
      expect(f.reading.amps.LED1).toBe(0)
      expect(result.press).toMatchObject({ start: 1600000, end: f.log[1].cycle })
      const driven = f.trace.find((s) => s.bits.D2 === 0 && s.bits.D8 === 1)
      if (ticks < 160) {
        expect(driven).toBeUndefined()
        expect(result.press?.response).toBeUndefined()
      } else {
        expect(driven?.cycle).toBe(1600158)
        const current = key === 'button' ? 3 / 1035 : 0
        expect(result.press?.response?.input).toBeCloseTo(0, 4)
        expect(result.press?.response?.output).toBeCloseTo(5 - current * 25, 8)
        expect(result.press?.response?.amps).toBeCloseTo(current, 10)
      }
      if (ticks >= 160 && key === 'button') {
        expect(result.light?.amps).toBeCloseTo(3 / 1035, 10)
        expect(result.light?.tick).toBe(driven?.cycle)
        lab.edit(example('open'))
        const next = observeButton(restartSteps(result, f.log.length), lab.c, lab.frame(true))
        expect(next.earlier).toBe(true)
        expect(next.light).toBeUndefined()
        expect(next.press).toBeUndefined()
      } else expect(result.light).toBeUndefined()
    }
  }
})

test('an unrelated lit LED cannot complete the dark lamp exercise', () => {
  const c = example('open')
  c.parts.unshift(
    { kind: 'led', id: 'LED2', pins: ['e2', 'e4'], value: 2 },
    { kind: 'resistor', id: 'R2', pins: ['c1', 'c2'], value: 1000 },
  )
  c.wires.push(
    { id: 'W5', pins: ['5V', 'a1'], colour: '#ff0000' },
    { id: 'W6', pins: ['GND', 'a4'], colour: '#000000' },
  )
  const lab = new Lab(c, hex)
  lab.advance(1600000)
  lab.set('SW1', 1)
  lab.advance(1700000)
  expect(lab.reading.amps.LED2).toBeGreaterThan(0.002)
  const steps = observeButton({ events: 0 }, c, lab.frame())
  expect(steps.press?.response).toMatchObject({ id: 'LED1', amps: 0 })
  expect(steps.light).toBeUndefined()
})

test('repair hints follow actual sockets and are withheld if the proposed edit still fails', () => {
  const c = example('open')
  const led = c.parts[1]
  led.pins[1] = 'e18'
  const before = structuredClone(c)
  expect(checkLamp(c, hex)).toMatchObject({ repair: { kind: 'return', pins: ['GND', 'a18'] } })
  expect(c).toEqual(before)
  expect(checkLamp(example('reverse'), hex)).toMatchObject({
    repair: { kind: 'reverse', pins: ['d12', 'd14'] },
  })
  // The timed sketch would fool a single-press test even after repair.
  const result = checkLamp(c, readFileSync('tests/fixtures/timed-lamp.hex', 'utf8'))
  if ('unavailable' in result) throw Error(result.unavailable)
  expect(result.attempts[0].fault?.code).toBe('OPEN_RETURN')
  expect(result.repair).toBeUndefined()
})
