import { expect, test } from 'vitest'
import { lessonSource, TeachingC3, TeachingError } from '../packages/board-c3'

test.each([
  [lessonSource.replace('delay(1)', 'analogRead(0)'), 10, 'analogRead'],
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
