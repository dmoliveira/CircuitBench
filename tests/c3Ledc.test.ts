import { expect, test } from 'vitest'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { ledcSource, lessonSource, pwmSource, TeachingC3 } from '../packages/board-c3'
import { pwmSketches } from '../packages/board-c3/examples'
import { capture, measure, series } from '../packages/instruments'
import { ledcExperiment, nextPwmEdge } from '../packages/lessons/ledc'
import { Lab } from '../packages/runtime'
import { pack, sha, unpack, type Project } from '../packages/schema/project'
import { example } from '../packages/topology/examples'

const dimmer = () => example('pwm', 'c3')

test('next edge follows the delayed attachment and rounded timer phase', () => {
  const c = dimmer()
  const lab = new Lab(c, ledcSource(254, 2000).replace('ledcAttach', 'pinMode(0, INPUT); ledcAttach'))
  lab.advance(8159)
  expect(nextPwmEdge(lab.frame(true))).toBeUndefined()
  lab.advance(8160)
  expect(nextPwmEdge(lab.frame(false))).toBeUndefined()
  for (const [tick, bit] of [
    [16098, 0],
    [16160, 1],
    [24098, 0],
    [24160, 1],
  ]) {
    const edge = nextPwmEdge(lab.frame(true))!
    expect(edge).toBe(tick)
    lab.advance(edge)
    expect(lab.reading.logic.IO4).toBe(bit)
  }
  expect(ledcExperiment(c, lab.frame(true)).reading).toMatchObject({
    start: 16160,
    end: 24160,
    high: 7938,
  })
})

test.each(pwmSketches)('$name uses observed intervals after the current write', ({ name, source }) => {
  const c = dimmer()
  const lab = new Lab(c, source)
  const observe = () => ledcExperiment(c, lab.frame(true)).reading
  lab.advance(16000 * 8)
  const first = observe()!
  expect(first.hz).toBe(name === 'Fast pulses' ? 2000 : 1000)
  const fraction = name === 'Two levels' ? 0.25 : 0.5
  expect(first.high / (first.end - first.start)).toBe(fraction)
  expect(first.meanAmps).toBeCloseTo((fraction * 1.3) / 1035, 12)
  expect(first.mean).toBeCloseTo(fraction * (3.3 - (25 * 1.3) / 1035), 12)
  if (name === 'Two levels') {
    lab.advance(16000 * 11)
    expect(observe()).toBeUndefined()
    lab.advance(16000 * 16)
    expect(observe()).toMatchObject({ high: 12000, code: 192, hz: 1000 })
  }
  // The setting alone does not prove there were observable levels.
  const frame = lab.frame(true)
  for (const sample of frame.trace) sample.bits.IO4 = 'X'
  expect(ledcExperiment(c, frame).reading).toBeUndefined()
})

test('the last interval must belong to this wiring, even for a constant level', () => {
  const c = dimmer()
  const lab = new Lab(c, ledcSource(255))
  const observe = () => ledcExperiment(lab.c, lab.frame(true)).reading
  lab.advance(128000)
  expect(observe()?.hz).toBeUndefined()
  expect(observe()?.meanAmps).toBeCloseTo(1.3 / 1035, 12)
  lab.edit({ ...c, wires: [c.wires[0]] })
  expect(observe()).toBeUndefined()
  lab.advance(256000)
  expect(observe()).toMatchObject({ meanAmps: 0, high: 16000, hz: undefined })
  expect(observe()?.mean).toBeCloseTo(3.3, 12)
  lab.edit({ ...c, parts: [c.parts[0]] })
  lab.advance(384000)
  expect(observe()).toMatchObject({ meanAmps: undefined, high: 16000 })
})

test('the scope observes a loaded IO4 waveform; a cut return changes voltage and LED current, not timing', () => {
  const c = dimmer()
  const lab = new Lab(c, pwmSource)
  lab.advance(15999)
  expect(lab.frame().ledc).toMatchObject({ duty: 0, pending: { duty: 128, cycle: 16000 } })
  expect(lab.reading.logic.IO4).toBe(0)
  lab.advance(16000)
  const high = 3.3 - (25 * 1.3) / 1035
  expect(lab.reading.volts.IO4).toBeCloseTo(high, 12)
  expect(lab.reading.amps.LED1).toBeCloseTo(1.3 / 1035, 12)
  lab.advance(80000)
  const w = { start: 16000, span: 64000, end: 80000 }
  const observed = measure(series(lab.trace, w, { pin: 'IO4', reference: 'GND' }), w)
  expect(observed.pulse).toEqual({ rise: 64000, fall: 72000, next: 80000 })
  expect(observed.mean).toBeCloseTo(high / 2, 12)
  lab.edit({ ...c, wires: c.wires.filter((wire) => wire.id !== 'W2') })
  expect(lab.reading.volts.IO4).toBeCloseTo(3.3, 12)
  expect(lab.reading.amps.LED1).toBe(0)
  expect(lab.advance(160000, { pin: 'IO4', edge: 'falling' })).toBe(true)
  expect(lab.cpu.cycles).toBe(88000)
  lab.edit(c)
  expect(lab.advance(160000, { pin: 'IO4', edge: 'rising' })).toBe(true)
  expect(lab.cpu.cycles).toBe(96000)
  expect(lab.reading.amps.LED1).toBeCloseTo(1.3 / 1035, 12)
})

test.each([500, 1000, 2000])(
  '%i Hz: all codes are distinct to half a tick with static endpoints',
  (hz) => {
    const period = 16e6 / hz
    const c = dimmer()
    for (let bits = 4; bits <= 10; bits++) {
      let previous = -1
      const top = 2 ** bits - 1
      for (let code = 0; code <= top; code++) {
        const lab = new Lab(c, ledcSource(code, hz, bits))
        lab.advance(4 * period)
        const w = { start: 2 * period, end: 4 * period, span: 2 * period }
        const signal = series(lab.trace, w, { pin: 'IO4', reference: 'GND' })
        const { pulse, edges } = measure(signal, w)
        if (code === 0 || code === top) {
          expect(pulse).toBeUndefined()
          expect(edges).toBe(0)
          expect(lab.drive.IO4).toBe(code === top ? 1 : 0)
        } else {
          expect(pulse?.next).toBe(4 * period)
          expect(pulse?.rise).toBe(3 * period)
          const width = pulse!.fall - pulse!.rise
          expect(Math.abs(width - (period * code) / (top + 1))).toBeLessThanOrEqual(0.5)
          expect(width).toBeGreaterThan(previous)
          expect(width).toBeLessThan(period)
          previous = width
        }
      }
    }
  },
)

test('the last write wins at rollover without truncating the current high time or restarting phase', () => {
  const lab = new Lab(
    dimmer(),
    pwmSource.replace(
      'delay(10);',
      'delay(1); ledcWrite(4, 64); ledcWrite(4, 255); delay(1); ledcWrite(4, 0); delay(100);',
    ),
  )
  lab.advance(20000)
  expect(lab.frame().ledc).toMatchObject({ duty: 128, pending: { cycle: 32000, duty: 255 } })
  lab.advance(32000)
  expect(lab.frame().ledc).toMatchObject({ duty: 255, highTicks: 16000, activeSinceTick: 32000 })
  lab.advance(160000)
  expect(lab.frame().ledc).toMatchObject({ duty: 0, highTicks: 0 })
  expect(lab.trace.filter((s) => s.cycle).map((s) => [s.cycle, s.bits.IO4])).toEqual([
    [16000, 1],
    [24000, 0],
    [32000, 1],
    [48000, 0],
  ])
})

test('a coincident ADC sample sees the new drive, even when a step ends at that tick', () => {
  const c = dimmer()
  c.wires.push({ id: 'W3', pins: ['IO0', 'c6'], colour: '#42c7fd' })
  const source = pwmSource.replace('delay(10)', 'analogRead(0)')
  const lab = new Lab(c, source)
  for (const [tick, code] of [
    [15840, 0],
    [16000, 4095],
    [23840, 4095],
    [24000, 0],
    [32000, 4095],
  ]) {
    lab.advance(tick)
    expect(lab.frame().adc.at(-1)).toMatchObject({ cycle: tick, code })
  }
  const direct = new Lab(c, source)
  direct.advance(32000)
  expect(direct.trace).toEqual(lab.trace)
  expect(direct.frame().adc).toEqual(lab.frame().adc)
})

test('fractional high widths do not accumulate phase error under unrelated worker, serial and solver boundaries', () => {
  const c = dimmer()
  c.parts.push({ id: 'C1', kind: 'capacitor', pins: ['c12', 'c14'], value: 0.1 })
  const source = ledcSource(513, 2000, 10).replace('delay(10);', 'Serial.println("Ω"); delay(3);')
  const whole = new Lab(c, source)
  const split = new Lab(c, source)
  const stop = 80 * 8000
  whole.advance(stop)
  for (let t = 1001; t < stop; t += 1001) split.advance(t)
  split.advance(stop)
  expect(split.serial).toEqual(whole.serial)
  expect(split.trace).toEqual(whole.trace)
  expect(
    split.trace
      .filter((s, i, a) => i && s.bits.IO4 === 1 && a[i - 1].bits.IO4 === 0)
      .map((s) => s.cycle),
  ).toEqual(Array.from({ length: 80 }, (_, i) => (i + 1) * 8000))
})

test.each([
  ['ledcAttach(5, 1000, 8)', 'GPIO4'],
  ['ledcAttach(4, 0, 8)', '500, 1000, 2000'],
  ['ledcAttach(4, 441, 8)', '500, 1000, 2000'],
  ['ledcAttach(4, 500, 3)', '4–10 bits'],
  ['ledcAttach(4, 500, 11)', '4–10 bits'],
  ['ledcWrite(4, 0)', 'in setup() first'],
  ['ledcAttach(4, 500, 6); ledcWrite(4, 64)', '0–63'],
  ['ledcAttach(4, 500, 8); ledcWrite(4, -1)', 'whole decimal'],
  ['ledcAttach(4, 500, 8); ledcWrite(4, 012)', 'whole decimal'],
  ['ledcAttach(4, 500, 8); ledcWrite(5, 128)', 'GPIO4'],
  ['ledcAttach(4, 500, 8); ledcWrite(4, analogRead(0))', 'whole decimal'],
  ['ledcAttach(4, 500, 8); ledcAttach(4, 500, 8)', 'once in setup'],
  ['ledcAttach(4, 500, 8); pinMode(4, OUTPUT)', 'Remove pinMode'],
  ['pinMode(4, OUTPUT); ledcAttach(4, 500, 8)', 'Remove pinMode'],
  ['ledcAttach(4, 500, 8); digitalWrite(4, HIGH)', 'ledcWrite'],
  ['ledcSetup(0, 500, 8)', 'ledcAttach'],
])('reject %s before executing setup', (statement, message) => {
  const source = `void setup() {\n  Serial.println("go");\n  ${statement};\n} void loop() { delay(10); }`
  const output: number[] = []
  expect(() => new TeachingC3(source, (_, b) => output.push(b))).toThrow(
    expect.objectContaining({ line: 3, message: expect.stringContaining(message) }),
  )
  expect(output).toEqual([])
})

test('only the applied program sets the replay timer requirement, which must agree with the trace', async () => {
  const draft = lessonSource.replace('READY', 'ledcAttach(4, 500, 8)') + '\n// ledcAttach(4, 1000, 8);'
  const p: Project = {
    schema: 2,
    key: 'pwm',
    lesson: 30,
    circuit: dimmer(),
    source: draft,
    image: pwmSource,
    end: 80000,
    events: [],
  }
  const file = await pack(p)
  const files = unzipSync(file)
  const lock = JSON.parse(strFromU8(files['part-lock.json']))
  expect(lock.execution.ledc).toBe('LEDC-1')
  const restored = await unpack(file)
  const lab = new Lab(restored.circuit, restored.image)
  lab.advance(restored.end)
  const data = JSON.parse(capture(lab.frame(), 'c3', await sha(restored.image)))
  expect(data.sourceSha256).toBe(lock.image)
  expect(data.ledc).toEqual({
    model: lock.execution.ledc,
    pin: 'IO4',
    frequencyHz: 1000,
    resolutionBits: 8,
    startTick: 0,
    periodTicks: 16000,
    duty: 128,
    activeSinceTick: 16000,
    highTicks: 8000,
  })
  for (const value of ['LEDC-2', undefined]) {
    lock.execution.ledc = value
    files['part-lock.json'] = strToU8(JSON.stringify(lock))
    await expect(unpack(zipSync(files))).rejects.toThrow('Incompatible replay')
  }
  const older = unzipSync(await pack({ ...p, image: draft, source: pwmSource }))
  expect(JSON.parse(strFromU8(older['part-lock.json'])).execution.ledc).toBeUndefined()
})
