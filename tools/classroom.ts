// From the repository root: node_modules/.bin/tsx tools/classroom.ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { displayReading } from '../packages/electrical/display'
import { capture, windowAt } from '../packages/instruments'
import { lessons } from '../packages/lessons'
import { Lab } from '../packages/runtime'
import { pack, unpack, type Project } from '../packages/schema/project'
import { classroomFiles, hash, options } from './classroom-files'

const out = 'build/classroom-26/CircuitBench-Lab26'
const inputs = 'docs/classroom/display'
const lesson = lessons.findIndex((l) => l.key === 'hexDial')
const { key, classroom, scope } = lessons[lesson]
assert(classroom && scope?.probes && scope.msPerDiv)
const source = readFileSync('fixtures/firmware/HexDial/HexDial.ino', 'utf8')
const image = readFileSync('fixtures/firmware/HexDial.hex', 'utf8')
const files: Record<string, Uint8Array> = {
  'START HERE.txt': readFileSync(`${inputs}/start.txt`),
  'Instructor/Answer key.txt': readFileSync(`${inputs}/key.txt`),
  'Instructor/Display handout.webp': readFileSync('docs/images/display.webp'),
  'CircuitBench.ipynb': readFileSync('docs/CircuitBench.ipynb'),
  'NOTICE.md': readFileSync('NOTICE.md'),
  'HexDial/HexDial.ino': strToU8(source),
}

// Replay the actual locked projects. The conductor ordering and clock
// boundaries are the same as in an imported project on the web bench.
for (const [i, { name, build }] of classroom.experiments.entries()) {
  const project: Project = { schema: 2, name, key, lesson, ...build(), source, image }
  const archive = zipSync(unzipSync(await pack(project)), options)
  const reopened = await unpack(archive)
  assert.deepEqual(reopened, project)
  const lab = new Lab(reopened.circuit, reopened.image)
  lab.events = reopened.events.slice()
  lab.advance(reopened.end)
  const frame = lab.frame()
  // A polarity-dependent code path puts the first deadline inside an
  // instruction on the anode pair. Check the observed boundary explicitly.
  const expected = structuredClone(project.events)
  if (project.circuit.parts[0].kind === 'digitCA') expected[0].cycle++
  assert.deepEqual(frame.log, expected)
  assert.equal(frame.cycle, project.end)
  const digit = displayReading(project.circuit.parts[0], frame.reading)
  assert.equal(digit.name, i % 2 ? '0' : '8')
  const trace = capture(frame, project.circuit.board, hash(strToU8(image)), {
    probes: scope.probes.map(([pin, reference]) => ({ pin, reference })),
    window: windowAt(frame.cycle, 160000 * scope.msPerDiv),
    cursors: [],
  })
  files[`${name}.cbench`] = archive
  files[`traces/${name}.json`] = strToU8(trace)
  console.log(`${name}: ${digit.name}, ${(digit.sum * 1000).toFixed(3)} mA`)
}

await classroomFiles(out, files, `${inputs}/worksheet.html`, 2)
