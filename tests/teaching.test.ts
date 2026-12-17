import { expect, test } from 'vitest'
import capabilities from '../capabilities.json'
import { lessonSource, TeachingC3, TeachingError, teachingPins } from '../packages/board-c3'
import { sketches } from '../packages/board-c3/examples'
import { completeLines, reconstruct } from '../packages/instruments/serial'
import { Lab } from '../packages/runtime'
import { profiles, sockets } from '../packages/topology'
import { example } from '../packages/topology/examples'

test('hosted engines match the published targets and every teaching GPIO has a distinct header', () => {
  for (const profile of Object.values(profiles)) {
    const target = capabilities.targets.find((t) => t.id === profile.target)
    expect(target?.engine).toContain(profile.version)
    expect(target?.time).toBe(profile.teaching ? 'ordered' : 'instruction')
  }
  const pins = teachingPins.map((n) => `IO${n}`)
  expect(
    Object.keys(sockets.c3)
      .filter((pin) => /^IO\d+$/.test(pin))
      .sort(),
  ).toEqual([...pins].sort())
  const cpu = new TeachingC3(lessonSource, () => {})
  expect(Object.keys(cpu.drivers())).toEqual(pins)
  expect(pins.map((id) => sockets.c3[id].strip)).toEqual(pins)
})

test.each(sketches)('$name runs on the Lab 16 circuit and replays from reset', ({ name, source }) => {
  const c = example('button', 'c3')
  const lab = new Lab(c, source)
  lab.events = [
    { id: 'SW1', cycle: 10 * 16000, value: 1 },
    { id: 'SW1', cycle: 172 * 16000, value: 0 },
  ]
  const states = [4, 115, 220].map((ms) => {
    lab.advance(ms * 16000)
    const { logic, amps } = lab.reading
    expect(amps.LED1).toBeCloseTo(logic.IO4 === 1 ? 1.3 / 1035 : 0, 10)
    return [logic.IO5, logic.IO4]
  })
  if (name === 'Constant output')
    expect(states).toEqual([
      ['Z', 1],
      [0, 1],
      ['Z', 1],
    ])
  else if (name === 'Inverted button')
    expect(states).toEqual([
      [1, 1],
      [0, 0],
      [1, 1],
    ])
  else {
    expect(name).toBe('Serial messages')
    expect(states).toEqual([
      [1, 0],
      [0, 1],
      [1, 0],
    ])
    const frame = lab.frame(true)
    const lines = completeLines(frame, 5)
    expect(lines.map((line) => line.text)).toEqual(['IO5 · 1 up / 0 down', '1', '0', '1'])
    for (const { start, end, ending } of lines) {
      expect(ending).toBe('\r\n')
      expect(frame.serial[start].cycle).toBe(frame.serial[end].cycle)
      expect(reconstruct(frame, start)).toBeUndefined()
    }
  }
  const replay = new Lab(c, source)
  replay.events = lab.log.slice()
  replay.advance(lab.cpu.cycles)
  expect(replay.trace).toEqual(lab.trace)
  expect(replay.serial).toEqual(lab.serial)
})

test('back-to-back teaching prints retain UTF-8, CRLF and event order across truncation and reset', () => {
  const source = `void setup() { Serial.println("début"); }
    void loop() { Serial.println("Ω💡"); Serial.println("灯"); }`
  const c = example('button', 'c3')
  const lab = new Lab(c, source)
  expect(lab.send('RX')).toMatch(/output only/)
  lab.advance(16000 * 2.1)
  const start = lab.frame(true)
  const lines = completeLines(start, 8)
  expect(lines.map((line) => line.text)).toEqual(['début', 'Ω💡', '灯', 'Ω💡', '灯'])
  let previous = -1
  for (const { start: first, end, ending } of lines) {
    expect(ending).toBe('\r\n')
    const tick = start.serial[first].cycle
    expect(tick).toBeGreaterThan(previous)
    expect(start.serial.slice(first, end + 1).every((e) => e.cycle === tick)).toBe(true)
    previous = tick
  }
  lab.advance(16000 * 500)
  const frame = lab.frame(true)
  expect(frame.serialDropped).toBeGreaterThan(0)
  expect(frame.serial.length).toBeLessThanOrEqual(4096)
  expect(frame.serialFormats).toEqual([])
  expect(completeLines(frame, 4096).every((line) => ['Ω💡', '灯'].includes(line.text))).toBe(true)
  const reset = new Lab(c, source)
  reset.advance(frame.cycle)
  expect(reset.serialDropped).toBe(frame.serialDropped)
  expect(reset.serial).toEqual(frame.serial)
})

test.each([
  [lessonSource.replace('delay(1)', 'analogRead(1)'), 10, 'Only GPIO0'],
  [lessonSource.replace('delay(1)', 'Serial.println(analogRead(A0))'), 10, 'Only GPIO0'],
  [lessonSource.replace('delay(1)', 'analogReadMilliVolts(0)'), 10, 'raw codes'],
  [lessonSource.replace('delay(1)', 'analogReadResolution(10)'), 10, 'raw codes'],
  [lessonSource.replace('pinMode(4', 'pinMode(12'), 4, 'GPIO 12'],
  [lessonSource.replace('OUTPUT', 'INPUT'), 9, 'pinMode(4, OUTPUT)'],
  [lessonSource.replace('delay(1);', 'pinMode(4, INPUT);'), 9, 'every pass'],
  [lessonSource.replace('delay(1);', 'delay(1)'), 10, 'semicolon'],
  [lessonSource.replace('OUTPUT);', 'OUTPUT)'), 4, 'semicolon'],
  [lessonSource.replace('void loop()', 'void forever()'), 8, 'void loop()'],
  [lessonSource.replace('delay(1);', 'if (digitalRead(5)) { delay(1); }'), 10, 'nested blocks'],
  ['void setup() {}\nvoid loop() {\n // no work\n}', 2, 'Add a statement'],
  ['void setup() {}\nvoid loop() {\n delay(1);\n', 2, 'Close loop()'],
  ['void setup() {}\nvoid loop() {\n delay(1); delay(2); pinMode(1 0, OUTPUT);\n}', 3, 'pinMode'],
  ['void setup() {}\nvoid loop() {\n Serial.println("unfinished);\n}', 3, 'quoted message'],
] as const)('rejects an invalid teaching program before execution (%#)', (source, line, why) => {
  const sent: number[] = []
  let error: unknown
  try {
    new TeachingC3(source.replaceAll('\n', '\r\n'), (_, byte) => sent.push(byte))
  } catch (e) {
    error = e
  }
  expect(error).toBeInstanceOf(TeachingError)
  expect(error).toMatchObject({ line, reason: expect.stringContaining(why) })
  expect(sent).toEqual([])
})

test('print punctuation is literal data, and comments do not affect execution or line numbers', () => {
  const source = `void setup() { // Serial.println("not sent");
  Serial.println("a;// } digitalWrite(4,HIGH); {");
}
void loop() {
  // arbitrary comment ; }
  delay(10);
}`
  const bytes: number[] = []
  const cpu = new TeachingC3(source, (_, byte) => bytes.push(byte))
  cpu.drivers()
  cpu.advance(100000)
  expect(String.fromCharCode(...bytes)).toBe('a;// } digitalWrite(4,HIGH); {\r\n')
  expect(cpu.drivers().IO4).toBe('Z')
  expect(() => new TeachingC3(source.replace('delay(10)', 'nope()'), () => {})).toThrow('Line 6')
})
