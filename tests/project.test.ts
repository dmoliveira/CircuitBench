import { expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import { example } from '../packages/topology/examples'
import { dialSource } from '../packages/board-c3'
import { Lab } from '../packages/runtime'
import { capture, vcd } from '../packages/instruments'
import { restoreProbes, type ProbeSetup } from '../packages/instruments/setup'
import { pack, unpack, sha, type Project } from '../packages/schema/project'

test('foreign pins and invalid time bases fall back without discarding a valid local probe lane', () => {
  const saved: ProbeSetup = {
    meter: { positive: 'a10', negative: 'GND', branch: 'I:D8', current: true, flipped: false },
    scope: {
      overrides: [
        ['D2', 'GND'],
        ['3V3', 'T+1'],
      ],
      additional: ['D2', 'D3', 'D4', 'D5', '5V', 'GND'],
      scale: 0.005,
    },
  }
  expect(restoreProbes('uno', saved)).toEqual(saved)
  const c3 = restoreProbes('c3', saved)
  expect(c3.meter).toBeUndefined()
  expect(c3.scope?.additional).toBeUndefined()
  expect(c3.scope?.overrides?.[0]).toBeUndefined()
  expect(c3.scope?.overrides?.[1]).toEqual(['3V3', 'T+1'])
  expect(restoreProbes('uno', { scope: { scale: Infinity } })).toEqual(restoreProbes('uno', {}))
})

test('R01: saved noisy events replay through the CPU with identical digital, electrical and UART histories', async () => {
  const circuit = example('bounce')
  const image = readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8')
  const lab = new Lab(circuit, image)
  lab.advance(400000)
  lab.set('SW1', 1, true)
  lab.advance(1700000)
  lab.set('SW1', 0, true)
  lab.advance(3200000)
  const archive = await pack({
    schema: 1,
    lesson: 7,
    key: 'bounce',
    circuit,
    image,
    source: '',
    events: lab.log,
    end: lab.cpu.cycles,
  })
  const restored = await unpack(archive)
  const lock = JSON.parse(strFromU8(unzipSync(archive)['part-lock.json']))
  expect(lock.execution).toMatchObject({
    target: 'uno-r3.atmega328p',
    engine: 'avr8js-0.21.1',
    engineVersion: '0.21.1',
    timeBase: 'instruction boundaries',
  })
  const second = new Lab(restored.circuit, restored.image)
  second.events = restored.events.slice()
  second.advance(restored.end)
  const signature = async (l: Lab) => sha(capture(l.frame(), 'uno', await sha(image)))
  expect(second.log).toHaveLength(14)
  expect(await signature(second)).toBe(await signature(lab))
  expect(vcd(second.trace, ['D2', 'D8'])).toContain('$timescale 1 ps')
  const corrupt = unzipSync(archive)
  corrupt['project.json'] = strToU8(strFromU8(corrupt['project.json']).replace('a14', 'a15'))
  await expect(unpack(zipSync(corrupt))).rejects.toThrow('lock mismatch')
})

test('a C3 replay requires the matching teaching engine, source revision and input time base', async () => {
  const p: Project = {
    schema: 2,
    key: 'pot',
    lesson: 29,
    circuit: example('pot', 'c3'),
    image: dialSource,
    source: '// unfinished draft',
    end: 192000,
    events: [75, 76].map((value) => ({ cycle: 320, id: 'RV1', value })),
  }
  const files = unzipSync(await pack(p))
  const { execution, ...old } = JSON.parse(strFromU8(files['part-lock.json']))
  expect(execution).toEqual({
    target: 'esp32-c3-devkitm-1',
    engine: 'C3 teaching',
    engineVersion: '2',
    timeBase: 'ordered teaching events',
    ticksPerSecond: 16000000,
  })
  expect(old.image).toBe(await sha(dialSource))
  expect(old.source).toBe(await sha(p.source))
  const withLock = (value: unknown) =>
    unpack(zipSync({ ...files, 'part-lock.json': strToU8(JSON.stringify(value)) }))
  for (const change of [
    { engine: 'qemu' },
    { target: 'uno-r3.atmega328p' },
    { engineVersion: '3' },
    { timeBase: 'instruction boundaries' },
    { ticksPerSecond: 1000000 },
    { ticksPerSecond: undefined },
  ]) {
    await expect(withLock({ ...old, execution: { ...execution, ...change } })).rejects.toThrow(
      'Incompatible replay',
    )
  }
  await expect(withLock({ ...old, execution: null })).rejects.toThrow('Unexpected field')
  await expect(withLock({ ...old, execution: { ...execution, extra: 1 } })).rejects.toThrow(
    'Unexpected field',
  )
  // Both unversioned and current schema 2 recordings must replay the two
  // changes in order, after the read that occurred on the very same tick.
  for (const restored of [await withLock(old), await withLock({ ...old, execution })]) {
    const lab = new Lab(restored.circuit, restored.image)
    lab.events = restored.events
    lab.advance(restored.end)
    expect(lab.log).toEqual(p.events)
    expect(lab.frame().adc.map((s) => s.code)).toEqual([2703, 4095])
  }
})

test('an unchanged project exports identical bytes even when the offline clock is out of range', async () => {
  const project: Project = {
    schema: 2,
    key: 'pot',
    lesson: 29,
    circuit: example('pot', 'c3'),
    image: dialSource,
    source: dialSource,
    end: 192000,
    events: [{ id: 'RV1', cycle: 16000, value: 75 }],
  }
  const archive = await pack(project)
  const restored = await unpack(archive)
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    for (const year of [1970, 2036, 2101]) {
      vi.setSystemTime(new Date(year, 5, 12))
      expect(await pack(restored)).toEqual(archive)
    }
  } finally {
    vi.useRealTimers()
  }
})

test('portable benches cover source, layout and stimuli, and accept only the four declared files', async () => {
  const project: Project = {
    name: 'Summer lab · 75%',
    schema: 2,
    key: 'pot',
    lesson: 6,
    circuit: example('pot'),
    image: readFileSync('fixtures/firmware/ReadA0.hex', 'utf8'),
    source: '// test draft\n',
    events: [{ id: 'RV1', cycle: 123, value: 75 }],
    end: 2048,
  }
  project.circuit.layout = { breadboard: [22, 5] }
  const archive = await pack(project)
  expect(await unpack(archive)).toEqual(project)
  const files = unzipSync(archive)
  for (const [from, to] of [
    ['22,5', '12,5'],
    ['"value":75', '"value":25'],
  ]) {
    const changed = strToU8(strFromU8(files['project.json']).replace(from, to))
    await expect(unpack(zipSync({ ...files, 'project.json': changed }))).rejects.toThrow('lock mismatch')
  }
  await expect(unpack(zipSync({ ...files, 'Sketch.ino': strToU8('// another draft') }))).rejects.toThrow(
    'lock mismatch',
  )
  await expect(unpack(zipSync({ ...files, 'extras.json': strToU8('{}') }))).rejects.toThrow(
    'archive entry',
  )
  await expect(unpack(zipSync({ ...files, 'Sketch.ino': new Uint8Array(180001) }))).rejects.toThrow(
    'archive entry',
  )
  await expect(pack({ ...project, events: [{ id: 'RV1', cycle: 10, value: 120 }] })).rejects.toThrow(
    'stimulus',
  )
  await expect(pack({ ...project, events: [{ id: 'RV1', cycle: 2080, value: 30 }] })).rejects.toThrow(
    'stimulus',
  )
  await expect(
    pack({ ...project, end: 0, events: [{ id: 'RV1', cycle: 0, value: 30 }] }),
  ).rejects.toThrow('replay duration')
})
