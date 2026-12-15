import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { resistance, solve } from '../packages/electrical'
import { phaseCsv, quadrature, unoPhases } from '../packages/instruments/quadrature'
import { Lab, type Sample } from '../packages/runtime'
import { pack, unpack, validateProject } from '../packages/schema/project'
import { compile, component } from '../packages/topology'
import { example } from '../packages/topology/examples'
import { begin, commit, travel, withSettings } from '../packages/topology/history'
import { footprint } from '../packages/topology/placement'

const image = readFileSync('fixtures/firmware/CountTurns.hex', 'utf8')
const source = readFileSync('fixtures/firmware/CountTurns/CountTurns.ino', 'utf8')
const text = (lab: Lab) => String.fromCharCode(...lab.serial.map((s) => s.byte)).trim()
function start(c = example('turns')) {
  const lab = new Lab(c, image)
  lab.advance(16000)
  return lab
}
const phases = (lab: Lab, hold = 0) => quadrature(lab.trace, lab.cpu.cycles, unoPhases, hold)

test('A and B are passive contacts with a shared common, including at power-off', () => {
  const c = example('turns')
  for (const [phase, pair] of ['11', '01', '00', '10'].entries()) {
    c.parts[0].setting = phase
    const t = compile(c)
    const r = solve(c, t, { D2: 'pull', D3: 'pull' })
    const floating = solve(c, t, { D2: 'Z', D3: 'Z' })
    for (const [i, pin] of ['D2', 'D3'].entries()) {
      const open = pair[i] === '1'
      const amps = open ? 0 : 5 / 30000.1
      expect(resistance(c, t, pin, 'GND')).toBe(open ? Infinity : 0.1)
      expect(floating.logic[pin]).toBe(open ? 'Z' : 0)
      expect(r.volts[pin]).toBeCloseTo(open ? 5 : amps * 0.1, 12)
      expect(r.amps[i ? 'ENC1B' : 'ENC1']).toBeCloseTo(amps, 12)
    }
    expect(resistance(c, t, 'D2', 'D3')).toBe(phase === 2 ? 0.2 : Infinity)
    expect(r.residual).toBeLessThan(1e-12)
  }
})

test.each([false, true])(
  'quarter steps, partial reversal and back-to-back clicks (bounce %s)',
  (bounce) => {
    const lab = start()
    lab.advance(lab.turn('ENC1', 1, bounce)!)
    expect(lab.reading.logic).toMatchObject({ D2: 0, D3: 1 })
    expect(text(lab)).toBe('READY 0')
    lab.turn('ENC1', -1, bounce)
    lab.turn('ENC1', -4, bounce)
    lab.advance(lab.turn('ENC1', 8, bounce)!)
    expect(lab.inputs.ENC1).toBe(4)
    expect(text(lab)).toBe('READY 0\r\nCCW -1\r\nCW 0\r\nCW 1')
    expect(lab.reading.amps.LED1).toBeCloseTo(3 / 1035, 12)
    const raw = phases(lab)
    const stable = phases(lab, 16000)
    expect(raw.edges).toHaveLength(bounce ? 70 : 14)
    expect(raw.total).toBe(4)
    expect(stable.total).toBe(4)
    expect(stable.edges.map((e) => e.after)).toEqual([
      '01',
      '11',
      '10',
      '00',
      '01',
      '11',
      '01',
      '00',
      '10',
      '11',
      '01',
      '00',
      '10',
      '11',
    ])
    expect(stable.edges.map((e) => e.cycle)).toEqual(
      lab.log.filter((_, i) => !bounce || i % 5 === 4).map((e) => e.cycle),
    )
  },
)

test('the Uno and passive decoder follow the wires, including a short or a missing lead', () => {
  for (const mode of ['swap', 'A', 'COM', 'B', 'short']) {
    const c = example('turns')
    if (mode === 'swap') {
      c.wires[0].pins[0] = 'D3'
      c.wires[1].pins[0] = 'D2'
    } else if (mode === 'short') {
      c.wires.push({ id: 'W7', pins: ['b8', 'b12'], colour: '#abcdef' })
    } else c.wires.splice(['A', 'B', 'COM'].indexOf(mode), 1)
    const lab = start(c)
    lab.advance(lab.turn('ENC1', 4)!)
    const capture = phases(lab)
    expect(lab.inputs.ENC1).toBe(4)
    if (mode === 'swap') {
      expect(text(lab)).toBe('READY 0\r\nCCW -1')
      expect(capture.total).toBe(-4)
      expect(quadrature(lab.trace, lab.cpu.cycles, { a: 'e8', b: 'e12' }).total).toBe(4)
    } else if (mode === 'short') {
      expect(capture.skips).toBe(2)
      expect(capture.total).toBe(0)
      expect(text(lab)).toBe('READY 0\r\nSKIP\r\nSKIP')
      expect(lab.reading.faults.join()).toContain('A and B share a net')
    } else {
      expect(capture.edges.length).toBe(mode === 'COM' ? 0 : 2)
      expect(capture.total).toBe(0)
      expect(text(lab)).toBe('READY 0')
      expect(lab.reading.faults.join()).toContain(`Open ${mode}`)
    }
  }
})

test('a trigger stops inside a turn; saved ticks replay even if the setting wraps through zero', async () => {
  const c = example('turns')
  c.parts[0].setting = 95
  const lab = start(c)
  const end = lab.turn('ENC1', 4, true)!
  expect(lab.advance(end, { pin: 'D3', edge: 'rising' })).toBe(true)
  expect(lab.log.map((e) => e.value)).toEqual([0])
  expect(text(lab)).toBe('READY 0')
  lab.advance(end)
  expect(text(lab)).toBe('READY 0\r\nCW 1')
  const project = await unpack(
    await pack({
      schema: 2,
      key: 'turns',
      lesson: 26,
      circuit: c,
      image,
      source,
      end: lab.cpu.cycles,
      events: lab.log,
    }),
  )
  const replay = new Lab(project.circuit, project.image)
  replay.events = project.events.slice()
  replay.advance(project.end)
  expect(replay.trace).toEqual(lab.trace)
  expect(replay.serial).toEqual(lab.serial)
  expect(replay.inputs.ENC1).toBe(3)
  for (const value of [-1, 0.5, 96]) {
    expect(() => validateProject({ ...project, events: [{ cycle: 5, id: 'ENC1', value }] })).toThrow()
    project.circuit.parts[0].setting = value
    expect(() => validateProject(project)).toThrow()
  }
})

test('physical pin order, independent counters and removal while turning survive undo', () => {
  const c = example('turns')
  const t = compile(c)
  const other = component(c, 'encoder')
  other.pins = footprint(t, other, 2).at(t.holes.h20)!.pins
  expect(other.pins).toEqual(['h20', 'h18', 'h16'])
  const two = { ...c, parts: [...c.parts, other] }
  const lab = start(two)
  lab.turn('ENC2', -2)
  lab.advance(lab.turn('ENC1', 1)!)
  expect(lab.inputs).toMatchObject({ ENC1: 1, ENC2: 94 })
  const state = withSettings(begin(two), lab.inputs)
  const removed = commit(state, c)
  lab.turn('ENC2', 4)
  lab.edit(removed.current)
  expect(lab.events).toHaveLength(0)
  expect(lab.inputs.ENC2).toBeUndefined()
  lab.edit(travel(removed, true).current)
  expect(lab.inputs.ENC2).toBe(94)
  expect(resistance(lab.c, lab.topology, 'h20', 'h16')).toBe(0.2)
  expect(lab.turn('ENC2', 96)).toBeDefined()
  expect(lab.turn('ENC2', 1)).toBeUndefined()
  expect(lab.turn('ENC1', 1)).toBeDefined()
})

test('the decoder handles same-tick changes, gaps and just-short holds without inventing direction', () => {
  const trace = (
    [
      [0, 1, 1],
      [10, 0, 1],
      [10, 0, 0],
      [20, 'Z', 0],
      [30, 1, 0],
      [40, 1, 1],
      [49, 1, 0],
      [50, 0, 0],
    ] as const
  ).map(([cycle, D2, D3]): Sample => ({ cycle, bits: { D2, D3 }, values: {} }))
  const q = quadrature(trace, 59, unoPhases, 10)
  expect(q).toMatchObject({ skips: 1, gaps: 1, pending: true, total: 0 })
  expect(q.edges).toHaveLength(1)
  expect(q.edges[0]).toMatchObject({ cycle: 10, before: '11', after: '00', delta: 0 })
  const settled = quadrature(trace, 60, unoPhases, 10)
  expect(settled.edges.at(-1)).toMatchObject({ cycle: 50, delta: -1, total: -1 })
  expect(phaseCsv(unoPhases, settled.edges, 10, true)).toContain('10,D2,D3,10,1,1,0,0,SKIP,0,1')
  expect(quadrature(trace, 20, unoPhases).fault).toMatch(/floating/)
  expect(quadrature(trace, 60, { a: 'D3', b: 'D3' }).edges).toHaveLength(0)
})
