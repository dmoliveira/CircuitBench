import { readFileSync } from 'node:fs'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import reference from '../evidence/c3-print.json'
import { TeachingC3 } from '../packages/board-c3'
import { capture } from '../packages/instruments'
import { completeLines, reconstruct, serialCsv } from '../packages/instruments/serial'
import { Lab } from '../packages/runtime'
import { replayEngine } from '../packages/runtime/replay'
import { pack, sha, unpack, type Project } from '../packages/schema/project'
import { example } from '../packages/topology/examples'

const source = readFileSync('fixtures/firmware/PrintC3/PrintC3.ino', 'utf8')
const sketch = (body: string) => `void setup() { Serial.begin(115200); }\nvoid loop() {\n ${body}\n}`
const circuit = () => example('pot', 'c3')
const bytes = (lab: Lab) => Buffer.from(lab.serial.map((e) => e.byte))

test('the teaching interpreter runs the compiled PrintC3 fixture source and matches its QEMU bytes', async () => {
  expect(await sha(source)).toBe(reference.sourceSha256)
  const lab = new Lab(circuit(), source)
  lab.advance(160000)
  expect(bytes(lab)).toEqual(Buffer.from(reference.hex.replaceAll(' ', ''), 'hex'))
  // Teaching schedule only. The reference has no timing observations.
  expect([...new Set(lab.serial.map((e) => e.cycle))]).toEqual([
    160, 19360, 22560, 28960, 32160, 44960, 67360, 68960, 72160, 73760, 75360, 76960, 78560, 80160,
    81760, 83360, 84960, 88160,
  ])
  const f = lab.frame(true)
  expect(f.baud).toBe(0)
  expect(f.serialFormats).toEqual([])
  expect(reconstruct(f, 0)).toBeUndefined()
  expect(lab.send('?')).toContain('output only')
  expect(completeLines(f, 7).map((r) => r.ending)).toEqual([
    '\r\n',
    '\r\n',
    '\r\n',
    '\n',
    '\r\n',
    '\r\n',
    '\r\n',
  ])
})

test('all byte values round trip without UTF-8 conversion, including controls and non-text data', () => {
  for (let i = 0; i < 256; i += 128) {
    const data = Array.from({ length: 128 }, (_, j) => i + j)
    const lab = new Lab(circuit(), sketch(data.map((b) => `Serial.write(${b});`).join('')))
    lab.advance(160 + 128 * 1600)
    expect(bytes(lab)).toEqual(Buffer.from(data))
  }
})

test('same-tick ADC input, timer rollover and clipped rapid writes replay identically across steps', () => {
  const program = `void setup() {
    ledcAttach(4, 1000, 8); ledcWrite(4, 128); Serial.begin(115200);
  }
  void loop() {
    Serial.print(analogRead(0)); Serial.print(" "); Serial.print(digitalRead(4));
    Serial.write(195); Serial.write(169); Serial.print("💡"); Serial.println(millis());
  }`
  const lab = new Lab(circuit(), program)
  lab.advance(639)
  expect(lab.serial).toEqual([])
  lab.advance(640)
  expect(bytes(lab).toString()).toBe('2703')
  lab.set('RV1', 75)
  lab.set('RV1', 76)
  lab.advance(48000)
  expect(bytes(lab).toString()).toMatch(/^2703 0é💡1\r\n4095 /)
  const end = 16000000
  for (let t = 48765; t < end; t += 23041) lab.advance(t)
  lab.advance(end)
  const f = lab.frame(true)
  expect(f.serialDropped).toBeGreaterThan(4096)
  expect(f.serial.length).toBeLessThanOrEqual(4096)
  expect(f.adcDropped).toBeGreaterThan(0)
  expect(completeLines(f, 4096).every((r) => /^4095 [01]é💡\d+$/.test(r.text))).toBe(true)
  const replay = new Lab(circuit(), program)
  replay.events = lab.log.slice()
  replay.advance(end)
  const restored = replay.frame(true)
  expect(serialCsv(restored)).toEqual(serialCsv(f))
  expect(capture(restored, 'c3', '')).toEqual(capture(f, 'c3', ''))
})

test('escaped punctuation is data; an empty print yields for one statement without adding a byte', () => {
  const body = String.raw`Serial.print("");
    Serial.print("\"; // } { ledcAttach(4, 500, 8); \\ \t"); // " ; }
    Serial.print("\r\n"); Serial.println(-2147483648); Serial.println(2147483647);
    delay(100);`
  const image = sketch(body).replace('Serial.begin', 'Serial // begin\n . begin')
  const lab = new Lab(circuit(), image)
  lab.advance(160000)
  expect(lab.serial[0].cycle).toBe(320)
  expect(bytes(lab).toString()).toBe(
    '"; // } { ledcAttach(4, 500, 8); \\ \t\r\n-2147483648\r\n2147483647\r\n',
  )
  expect(replayEngine({ circuit: circuit(), image }).ledc).toBeUndefined()
})

test('an old recording retains literal backslashes, UTF-16 waits and its original execution lock', () => {
  const image = String.raw`void setup() { // Serial.begin(115200);
    Serial.println("灯"); Serial.println("💡"); Serial.println("\n\t\");
    Serial.println("Serial.begin(115200);");
  } void loop() { delay(100); }`
  const lab = new Lab(circuit(), image)
  lab.advance(160000)
  expect(bytes(lab).toString()).toBe('灯\r\n💡\r\n\\n\\t\\\r\nSerial.begin(115200);\r\n')
  expect([...new Set(lab.serial.map((e) => e.cycle))]).toEqual([0, 4800, 11200, 22400])
  expect(replayEngine({ circuit: circuit(), image })).not.toHaveProperty('print')
  expect(JSON.parse(capture(lab.frame(), 'c3', '')).serialMeta).not.toHaveProperty('model')
})

test('an applied begin, not a draft, binds replay and the downloaded trace to Print-1', async () => {
  const p: Project = {
    schema: 2,
    key: 'pot',
    lesson: 29,
    circuit: circuit(),
    source: '// Draft',
    image: source.replace('Serial.begin', 'ledcAttach(4, 500, 8); Serial.begin'),
    end: 160000,
    events: [],
  }
  const file = await pack(p)
  const files = unzipSync(file)
  const lock = JSON.parse(strFromU8(files['part-lock.json']))
  expect(lock.execution).toMatchObject({ print: 'Print-1', ledc: 'LEDC-1', engineVersion: '2' })
  const restored = await unpack(file)
  const lab = new Lab(restored.circuit, restored.image)
  lab.advance(restored.end)
  expect(JSON.parse(capture(lab.frame(), 'c3', await sha(restored.image)))).toMatchObject({
    sourceSha256: lock.image,
    serialMeta: { timeUnit: 'teaching tick', source: 'teaching print', model: 'Print-1', formats: [] },
  })
  for (const execution of [
    { ...lock.execution, print: 'Print-2' },
    { ...lock.execution, print: undefined },
    undefined,
  ]) {
    files['part-lock.json'] = strToU8(JSON.stringify({ ...lock, execution }))
    await expect(unpack(zipSync(files))).rejects.toThrow('Incompatible replay')
  }
})

test.each([
  ['Serial.begin(115200)', 'once in setup'],
  ['Serial.begin(9600)', '115200'],
  ['Serial.write(256)', '0 to 255'],
  ['Serial.write(-1)', '0 to 255'],
  ['Serial.write(010)', 'decimal'],
  ['Serial.write(1, 2)', 'one decimal'],
  ['Serial.write("é")', 'decimal'],
  ['Serial.print(2147483648)', '32-bit'],
  ['Serial.print(-2147483649)', '32-bit'],
  ['Serial.print(1.2)', 'decimal'],
  ['Serial.print()', 'quoted'],
  ['Serial.println("x" + "y")', 'quoted'],
  [String.raw`Serial.print("\0")`, 'Serial.write'],
  [String.raw`Serial.print("\x41")`, 'Serial.write'],
  ['Serial.print(analogRead(4))', 'Only GPIO0'],
  ['Serial.print(digitalRead(12))', 'GPIO 12'],
  ['Serial.read()', 'Output only'],
])('reject %s before setup emits anything', (statement, message) => {
  const output: number[] = []
  const image = sketch(`Serial.println("ready");\n ${statement};`).replaceAll('\n', '\r\n')
  expect(() => new TeachingC3(image, (_, b) => output.push(b))).toThrow(
    expect.objectContaining({ line: 4, reason: expect.stringContaining(message) }),
  )
  expect(output).toEqual([])
})

test('new syntax requires a single begin before any output', () => {
  for (const body of [
    'Serial.write(10);',
    'Serial.print("abc");',
    'Serial.println();',
    'Serial.println("ready"); Serial.begin(115200);',
    'Serial.begin(115200); Serial.begin(115200);',
  ]) {
    expect(() => new Lab(circuit(), `void setup() { ${body} } void loop() { delay(10); }`)).toThrow(
      'before printing',
    )
  }
})
