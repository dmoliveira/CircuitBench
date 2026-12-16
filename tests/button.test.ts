import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import { lessonSource } from '../packages/board-c3'
import { lampPath, observeButton, restartSteps, unoReference } from '../packages/lessons/button'
import { checkLamp } from '../packages/lessons/checkLamp'
import { firstBuild } from '../packages/lessons/firstBuild'
import { Lab } from '../packages/runtime'
import { compile, component } from '../packages/topology'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8')
const project = {
  name: 'Alternate',
  firmware: 'ButtonLamp.hex',
  imageHash: createHash('sha256').update(hex).digest('hex'),
}

test('a comparison follows real strips and part IDs, and retains an earlier light after a missed tap', () => {
  const c = example('button')
  const [resistor, led, button] = c.parts
  resistor.pins = ['e12', 'd6']
  resistor.value = 2000
  led.id = 'L7'
  button.id = 'B8'
  c.wires[1].pins = ['b14', 'GND3']
  c.wires[2].pins = ['h25', 'D2']
  c.wires[3].pins = ['GND2', 'j22']
  const lab = new Lab(c, hex)
  lab.events = [
    { id: button.id, cycle: 1600000, value: 1 },
    { id: button.id, cycle: 2400000, value: 0 },
    { id: button.id, cycle: 2600000, value: 1 },
    { id: button.id, cycle: 2600000, value: 0 },
  ]
  lab.advance(2700000)
  const steps = observeButton({ events: 0 }, c, lab.frame(true))
  expect(steps.press?.response).toBeUndefined()
  const ref = unoReference(c, lab.topology, steps, project)
  expect(ref).toMatchObject({ earlier: true, ohms: 2000, knee: 2, light: { id: 'L7' } })
  expect(ref?.light.amps).toBeCloseTo(3 / 2035, 10)
  expect(unoReference(c, lab.topology, restartSteps(steps), project)).toBeUndefined()
  for (const key of ['open', 'reverse'] as const) {
    const broken = example(key)
    expect(lampPath(broken, compile(broken))).toBeUndefined()
  }
  const swapped = structuredClone(c)
  swapped.wires[0].pins[0] = 'D7'
  expect(unoReference(swapped, compile(swapped), steps, project)).toBeUndefined()
})

test('C3 press evidence separates a measured zero above the supply from a missed poll', () => {
  for (const knee of [2, 3.3, 3.5]) {
    const c = example('button', 'c3')
    c.parts[0].value = 470
    c.parts[1].value = knee
    const lab = new Lab(c, lessonSource)
    lab.events = [
      { id: 'SW1', cycle: 1600000, value: 1 },
      { id: 'SW1', cycle: 2400000, value: 0 },
      { id: 'SW1', cycle: 2450000, value: 1 },
      { id: 'SW1', cycle: 2450001, value: 0 },
    ]
    lab.advance(2430000)
    const result = observeButton({ events: 0 }, c, lab.frame(true))
    const amps = knee === 2 ? 1.3 / 505 : 0
    expect(result.press?.response?.amps).toBeCloseTo(amps, 10)
    expect(result.press?.response?.output).toBeCloseTo(3.3 - 25 * amps, 9)
    expect(Boolean(result.light)).toBe(knee === 2)
    expect(unoReference(c, lab.topology, result, project)).toBeUndefined()
    lab.advance(2600000)
    const next = observeButton(result, c, lab.frame(true))
    expect(next.press?.response).toBeUndefined()
    expect(next.light).toEqual(result.light)
  }
})

test('C3 presses before, on and after a polling tick require the actual low-to-high response', () => {
  const c = example('button', 'c3')
  for (const [start, end, tick] of [
    [463999, 688000, 464000],
    [464000, 688000, 464000],
    [464001, 688000, 480160],
    [464000, 464000, undefined],
    [464001, 480160, undefined],
  ] as const) {
    const lab = new Lab(c, lessonSource)
    lab.events = [
      { id: 'SW1', cycle: start, value: 1 },
      { id: 'SW1', cycle: end, value: 0 },
    ]
    lab.advance(720000)
    const result = observeButton({ events: 0 }, c, lab.frame(true))
    expect(result.press?.response?.tick).toBe(tick)
    expect(result.light?.tick).toBe(tick)
  }
  const constant = new Lab(c, lessonSource.replace('!digitalRead(5)', 'HIGH'))
  constant.advance(464000)
  constant.set('SW1', 1)
  constant.advance(688000)
  expect(observeButton({ events: 0 }, c, constant.frame()).light).toBeUndefined()
})

test('unrelated GPIO changes never count as a press, and frame batching preserves the first rising edge', () => {
  const c = example('button', 'c3')
  for (const pin of [6, 4]) {
    const source = `void setup() {
      pinMode(5, INPUT_PULLUP);
      pinMode(4, OUTPUT);
      pinMode(6, OUTPUT);
      digitalWrite(4, HIGH);
    }
    void loop() {
      digitalWrite(${pin}, !digitalRead(5)); delay(2);
      digitalWrite(${pin}, LOW); delay(2);
    }`
    const lab = new Lab(c, source)
    lab.events = [
      { id: 'SW1', cycle: 7 * 16000, value: 1 },
      { id: 'SW1', cycle: 16 * 16000, value: 0 },
    ]
    lab.advance(10 * 16000)
    const early = observeButton({ events: 0 }, c, lab.frame())
    lab.advance(18 * 16000)
    const whole = observeButton({ events: 0 }, c, lab.frame())
    expect(observeButton(early, c, lab.frame())).toEqual(whole)
    if (pin === 6) {
      expect(whole.press?.response).toBeUndefined()
      expect(whole.light).toBeUndefined()
    } else {
      expect(whole.light?.tick).toBeGreaterThan(7 * 16000)
      expect(whole.light?.tick).toBeLessThan(10 * 16000)
    }
  }
})

test('a partially assembled circuit with alternate sockets and a reversed resistor can pass both patterns', () => {
  const c = example('empty')
  c.parts.push({ ...component(c, 'resistor'), pins: ['d12', 'd6'] })
  c.wires.push({ id: 'W1', pins: ['i25', 'GND'], colour: '#111111' })
  // Neither the example anode socket nor the preferred ground pin is free.
  for (let i = 0; i < 5; i++) {
    const { next } = firstBuild(c, compile(c))
    if (!next) throw Error(`Missing suggestion for piece ${i + 3}`)
    const { kind, pins, colour } = next
    if (kind === 'wire') c.wires.push({ id: `W${i + 2}`, pins, colour: colour! })
    else c.parts.push({ ...component(c, kind), pins })
  }
  const result = checkLamp(c, hex)
  if ('unavailable' in result) throw Error(result.unavailable)
  expect(result.attempts.map((a) => a.issue)).toEqual([undefined, undefined])
  expect(result.attempts[0].changes[0].amps).toBeCloseTo(3 / 1035, 10)
})

test('a wrong LED polarity, unrelated jumper or changed value stops automatic suggestions', () => {
  const supply = example('open')
  supply.wires.push({ id: 'W5', pins: ['5V', 'a14'], colour: '#cc3333' })
  const resistance = example('open')
  resistance.parts[0].value = 2200
  for (const [id, c] of Object.entries({ LED1: example('reverse'), W5: supply, R1: resistance })) {
    const plan = firstBuild(c, compile(c))
    expect(plan.next).toBeUndefined()
    expect(plan.conflict?.id).toBe(id)
  }
})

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
