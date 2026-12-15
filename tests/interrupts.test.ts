import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { interruptTiming, workSetting } from '../packages/instruments/interrupts'
import { busyClass } from '../packages/lessons/classroom'
import { Lab, type Sample } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const image = readFileSync('fixtures/firmware/BusyTurns.hex', 'utf8')
function replay(index: number) {
  const { circuit, events, end } = busyClass.experiments[index].build()
  const lab = new Lab(circuit, image)
  lab.events = events.slice()
  lab.advance(end)
  const frame = lab.frame()
  const serial = String.fromCharCode(...frame.serial.map((e) => e.byte)).trim()
  const result = interruptTiming(frame.trace, frame.cycle)
  return { frame, serial, ...result }
}

test('one click fits between two equal foreground samples while INT0 and INT1 see all four changes', () => {
  const busy = replay(0),
    fast = replay(1)
  expect(workSetting(busy.frame.reading.logic)).toBe(18)
  expect(workSetting(fast.frame.reading.logic)).toBe(1)
  expect(busy.polls).toHaveLength(2)
  expect(busy.polls[0]).toBeLessThan(busy.intervals[0].cycle)
  expect(busy.polls[1]).toBeGreaterThan(busy.intervals[3].cycle)
  expect(busy.intervals.map((row) => row.reads)).toEqual([0, 0, 0, 1])
  expect(busy).toMatchObject({ poll: 0, isr: 4, serial: 'P 0 I 0\r\nP 0 I 4' })
  expect(fast).toMatchObject({ poll: 4, isr: 4 })
  expect(fast.serial.endsWith('P 4 I 4')).toBe(true)
  expect(busy.frame.reading.amps.LED1).toBe(0)
  expect(fast.frame.reading.amps.LED1).toBeCloseTo(3 / 1035, 12)
  for (const run of [busy, fast]) {
    expect(run.frame.reading.amps.LED2).toBeCloseTo(2.1 / 1035, 12)
    expect(run.intervals.map(({ after }) => after)).toEqual(['01', '00', '10', '11'])
    for (const e of run.intervals) {
      expect(e.isr.tick! - e.cycle).toBe(82)
      if (run === fast) {
        expect(e.firstRead!).toBeGreaterThan(e.isr.tick!)
        expect(e.poll.tick!).toBeGreaterThan(e.firstRead!)
      }
    }
  }
})

test('undersampling loses direction at two phases per read and reverses it at three', () => {
  const skip = replay(2),
    alias = replay(3)
  expect(skip.serial.endsWith('P 2 I 4 X 1/0')).toBe(true)
  expect(skip).toMatchObject({ poll: 3, isr: 4 })
  expect(alias.intervals.every((e) => e.delta === 1)).toBe(true)
  expect(alias.intervals.filter((e) => e.poll.tick).map((e) => e.after)).toEqual([
    '10',
    '00',
    '01',
    '11',
  ])
  expect(alias).toMatchObject({ poll: 4, isr: 12 })
  expect(alias.serial.endsWith('P -4 I 12')).toBe(true)
})

test('chatter and a missing LED path change different observations with the same final counts', () => {
  const fast = replay(1),
    bounce = replay(4),
    dark = replay(5)
  expect(bounce).toMatchObject({ poll: 4, isr: 20 })
  expect(bounce.intervals.at(-1)?.total).toBe(4)
  expect(bounce.serial).toBe(fast.serial)
  expect(dark.frame.serial).toEqual(fast.frame.serial)
  expect(dark.intervals).toEqual(fast.intervals)
  expect(dark.frame.reading.logic.D9).toBe(1)
  expect(dark.frame.reading.amps.LED2).toBe(0)
  expect(dark.frame.reading.amps.LED1).toBeGreaterThan(0)
})

test('a trigger can freeze on the input before its ISR marker, then continue a queued reversal', () => {
  const lab = new Lab(example('busy'), image)
  lab.advance(16000)
  const end = lab.turn('ENC1', -4)!
  expect(lab.advance(end, { pin: 'D3', edge: 'falling' })).toBe(true)
  const start = lab.cpu.cycles
  expect(interruptTiming(lab.trace, start).intervals[0].isr.status).toBe('none')
  expect(lab.advance(end, { pin: 'D11', edge: 'rising' })).toBe(true)
  const { intervals } = interruptTiming(lab.trace, lab.cpu.cycles)
  expect(intervals[0]).toMatchObject({ cycle: start, delta: -1, isr: { tick: lab.cpu.cycles } })
  lab.advance(end)
  expect(
    String.fromCharCode(...lab.serial.map((e) => e.byte))
      .trim()
      .endsWith('P 0 I -4'),
  ).toBe(true)
})

test('a wire-level comparison rejects same-tick, repeated and unknown markers and breaks at input gaps', () => {
  const sample = (cycle: number, D2: 0 | 1 | 'Z', D10: 0 | 1 | 'X', D11: 0 | 1): Sample => ({
    cycle,
    bits: { D2, D3: 1, D10, D11, D12: 0 },
    values: {},
  })
  const trace = [
    sample(0, 1, 0, 0),
    sample(2, 0, 1, 1),
    sample(2, 0, 1, 0),
    sample(3, 0, 1, 1),
    sample(4, 0, 1, 0),
    sample(5, 1, 1, 0),
    sample(6, 1, 'X', 0),
    sample(7, 1, 0, 0),
    sample(8, 'Z', 0, 0),
    sample(9, 1, 0, 1),
    sample(11, 0, 0, 1),
    sample(13, 0, 0, 0),
  ]
  const { intervals, gaps } = interruptTiming(trace, 13)
  expect(gaps).toBe(1)
  expect(intervals).toMatchObject([
    { cycle: 2, poll: { status: 'coincident' }, isr: { status: 'multiple' }, until: 5 },
    { cycle: 5, poll: { status: 'gap' }, isr: { status: 'none' }, until: 8, boundary: 'gap' },
    { cycle: 11, poll: { status: 'none' }, isr: { status: 'observed', tick: 13 }, boundary: 'end' },
  ])
})
