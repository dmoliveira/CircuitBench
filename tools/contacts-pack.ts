// Generate editable schema 2 projects and replay each saved recording.
// Match the browser's applied ticks, including multicycle instructions.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { capture, windowAt } from '../packages/instruments'
import { contactCsv, debounce } from '../packages/instruments/debounce'
import { lessons } from '../packages/lessons'
import { Lab } from '../packages/runtime'
import { pack, unpack, type Project } from '../packages/schema/project'
import { classroomFiles, hash, options } from './classroom-files'

const dir = 'docs/classroom/contacts'
const inputs = JSON.parse(readFileSync('evidence/contacts.json', 'utf8'))
const files: Record<string, Uint8Array> = {
  'START HERE.txt': readFileSync(`${dir}/start.txt`),
  'Compare.ipynb': readFileSync(`${dir}/Compare.ipynb`),
  'CircuitBench.ipynb': readFileSync('docs/CircuitBench.ipynb'),
  'NOTICE.md': readFileSync('NOTICE.md'),
  'Instructor/Bounce.webp': readFileSync('docs/images/bounce.webp'),
  'Instructor/Phase test.webp': readFileSync('docs/images/debounce.webp'),
  'Instructor/contacts.json': readFileSync('evidence/contacts.json'),
}

for (const [key, program] of [
  ['bounce', 'ButtonLamp'],
  ['debounce', 'Debounce'],
] as const) {
  const lesson = lessons.findIndex((l) => l.key === key)
  const { classroom, scope } = lessons[lesson]
  assert(classroom && scope?.msPerDiv)
  const source = readFileSync(`fixtures/firmware/${program}/${program}.ino`, 'utf8')
  const image = readFileSync(`fixtures/firmware/${program}.hex`, 'utf8')
  const digest = hash(strToU8(image))
  assert.equal(digest, inputs.firmware[program].hex)
  assert.equal(hash(strToU8(source)), inputs.firmware[program].source)
  files[`${program}/${program}.ino`] = strToU8(source)
  for (const { name, build } of classroom.experiments) {
    const ref = inputs.runs.find(
      (r: { name: string; program: string }) => r.name === name && r.program === program,
    )
    const { circuit, events, end } = build()
    assert.deepEqual(
      events.map((e) => [e.cycle, 1 - e.value]),
      ref.nominal,
    )
    const first = new Lab(circuit, image)
    first.events = events.slice()
    first.advance(end)
    const project: Project = {
      schema: 2,
      name,
      key,
      lesson,
      circuit,
      end: first.cpu.cycles,
      events: first.log,
      source,
      image,
    }
    const archive = zipSync(unzipSync(await pack(project)), options)
    const p = await unpack(archive)
    assert.deepEqual(p, project)
    const lab = new Lab(p.circuit, p.image)
    lab.events = p.events.slice()
    lab.advance(p.end)
    assert.deepEqual(lab.trace, first.trace)
    assert.deepEqual(lab.serial, first.serial)
    assert.deepEqual(lab.log, first.log)
    const f = lab.frame()
    assert.equal(f.cycle, project.end)
    assert.equal(f.gap, false)
    const study = debounce(f.trace, f.cycle, 20)
    assert.equal(study.predicted, ref.ideal20)
    assert.deepEqual(
      study.intervals.map((e) => [e.cycle, e.input]),
      ref.avr8js.D2.slice(1),
    )
    assert.deepEqual(
      study.intervals.flatMap((e) => (e.response == null ? [] : [[e.response, 1 - e.input]])),
      ref.avr8js.D8.slice(1),
    )
    assert.deepEqual(
      f.serial.map((e) => [e.cycle, e.byte]),
      ref.avr8js.uart,
    )
    const trace = capture(f, 'uno', digest, {
      probes: ['D2', 'D8'].map((pin) => ({ pin, reference: 'GND' })),
      window: windowAt(f.cycle, 160000 * scope.msPerDiv),
      cursors: [],
    })
    const id = `0${lesson + 1}-${name.slice(0, 2)}`
    files[`Projects/${id} ${name.slice(3)}.cbench`] = archive
    files[`Data/${id}.json`] = strToU8(trace)
    files[`Data/${id}.csv`] = strToU8(contactCsv(study, false))
    console.log(id, program, study.intervals.length, 'D2', study.actual, 'D8', study.predicted, 'ideal')
  }
}
await classroomFiles('build/classroom-switches/CircuitBench-Switches', files, `${dir}/worksheet.html`, 3)
