import { compile, profiles, type Circuit, type Kind } from '../topology'
import { examples, type Example } from '../topology/examples'
import type { Stimulus } from '../runtime'
import { maxReplayEvents, maxReplayTicks, replayEngine } from '../runtime/replay'
import { parseHex } from '../board-uno/hex'
import { TeachingC3 } from '../board-c3'
import { lessons } from '../lessons'
import { positions } from '../topology/encoder'

export type Project = {
  schema: 1 | 2
  name?: string
  key: Example
  lesson: number
  circuit: Circuit
  source: string
  image: string
  end: number
  events: Stimulus[]
}
const utf8 = new TextEncoder()
export async function sha(s: string) {
  const digest = await crypto.subtle.digest('SHA-256', utf8.encode(s))
  return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('')
}
export const archiveLimit = 600000
const limits: Record<string, number> = {
  'project.json': 380000,
  'part-lock.json': 1024,
  'Sketch.ino': 180000,
  'application.hex': 150000,
  'teaching.txt': 16384,
}
const controls: Partial<Record<Kind, [number, number]>> = {
  button: [0, 1],
  toggle: [0, 1],
  dip: [0, 3],
  encoder: [0, positions - 1],
  pot: [0, 100],
  ntc: [-30, 110],
  cbt: [-30, 110],
  ldr: [1, 1200],
}
function validInput(kind: Kind, value: number) {
  const bounds = controls[kind]
  return bounds && Number.isInteger(value) && value >= bounds[0] && value <= bounds[1]
}
function fields(value: unknown, allowed: string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !allowed.includes(k))
  )
    throw Error('Unexpected field in project data')
}
export function validateCircuit(c: Circuit) {
  fields(c, ['board', 'layout', 'parts', 'wires'])
  if (
    typeof c.board !== 'string' ||
    !Array.isArray(c.parts) ||
    c.parts.length > 48 ||
    !Array.isArray(c.wires) ||
    c.wires.length > 128
  )
    throw Error('Invalid or oversized circuit')
  for (const part of c.parts) {
    fields(part, ['id', 'kind', 'pins', 'value', 'colour', 'setting'])
    if (
      typeof part.id !== 'string' ||
      typeof part.kind !== 'string' ||
      (part.colour !== undefined && typeof part.colour !== 'string') ||
      (part.setting !== undefined && !validInput(part.kind, part.setting))
    )
      throw Error('Invalid component or initial setting')
  }
  for (const wire of c.wires) {
    fields(wire, ['id', 'pins', 'colour', 'bends'])
    if (
      typeof wire.id !== 'string' ||
      typeof wire.colour !== 'string' ||
      (wire.bends !== undefined && !Array.isArray(wire.bends))
    )
      throw Error('Invalid jumper data')
  }
  return compile(c)
}

export function validateProject(p: Project) {
  fields(p, ['schema', 'key', 'lesson', 'circuit', 'end', 'events', 'name', 'source', 'image'])
  if (
    (p.schema !== 1 && p.schema !== 2) ||
    typeof p.key !== 'string' ||
    !Object.hasOwn(examples, p.key) ||
    !Number.isInteger(p.lesson) ||
    !lessons[p.lesson]
  )
    throw Error('Unsupported project version or lesson')
  if (
    p.name !== undefined &&
    (typeof p.name !== 'string' || p.name.length > 80 || /[\u0000-\u001f\u007f]/.test(p.name))
  )
    throw Error('Invalid project name')
  const topology = validateCircuit(p.circuit)
  if (
    typeof p.source !== 'string' ||
    p.source.includes('\0') ||
    utf8.encode(p.source).length > limits['Sketch.ino']
  )
    throw Error('Sketch must be text under 180 kB')
  if (typeof p.image !== 'string') throw Error('Missing firmware')
  if (p.circuit.board === 'uno') parseHex(p.image)
  else new TeachingC3(p.image, () => {})
  if (
    !Number.isSafeInteger(p.end) ||
    p.end < 0 ||
    p.end > maxReplayTicks ||
    !Array.isArray(p.events) ||
    (!p.end && p.events.length > 0) ||
    p.events.length > maxReplayEvents
  )
    throw Error('Invalid replay duration')
  const devices = new Map(p.circuit.parts.map((part) => [part.id, part.kind]))
  let at = 0
  for (const event of p.events) {
    fields(event, ['cycle', 'id', 'value'])
    const kind = devices.get(event.id)
    if (
      !Number.isSafeInteger(event.cycle) ||
      event.cycle < at ||
      event.cycle > p.end ||
      !kind ||
      !validInput(kind, event.value)
    )
      throw Error('Invalid stimulus')
    at = event.cycle
  }
  return topology
}

// Earlier releases did not specify a replay engine. When present the whole
// requirement must match: a board ID alone doesn't distinguish teaching
// events from a native CPU, nor does a tick number identify its time base.
export function validateExecution(project: Project, value?: Record<string, unknown>) {
  if (!project.end && value === undefined) return
  const expected = replayEngine(project)
  // These peripherals were introduced after execution locks. A recording
  // that uses them cannot be an unversioned legacy project.
  if (value === undefined) {
    if (!expected.print && !expected.ledc && !expected.spi) return
    throw Error('Incompatible replay settings. Missing teaching model versions.')
  }
  fields(value, Object.keys(expected))
  for (const [key, required] of Object.entries(expected)) {
    if (value[key] !== required) {
      const { short, engine, version } = profiles[project.circuit.board]
      const models = [expected.ledc, expected.print, expected.spi]
        .filter(Boolean)
        .map((name) => ` · ${name}`)
        .join('')
      throw Error(
        `Incompatible replay settings. This build uses ${short} · ${engine} v${version}${models}.`,
      )
    }
  }
}

// A v1 lock protected only the resolved nets, parts and firmware. Keep reading
// those benches; v2 also covers layout, wire routing, replay and the source draft.
async function lock(p: Project, document: string) {
  const t = validateProject(p)
  const c = p.circuit
  const pads = Object.keys(t.holes)
    .sort()
    .map((k) => [k, t.net(k)])
  const [topology, image, source, manifest] = await Promise.all([
    sha(JSON.stringify([pads, c.parts])),
    sha(p.image),
    sha(p.source),
    sha(document),
  ])
  return {
    schema: p.schema,
    profile: c.board,
    parts: 'cb01',
    topology,
    image,
    ...(p.schema === 2 ? { source, manifest } : {}),
  }
}
export async function pack(p: Project) {
  const project = { ...p, schema: 2 as const }
  const { source, image, ...main } = project
  const document = JSON.stringify(main)
  const [partLock, { zipFiles }] = await Promise.all([lock(project, document), import('./zip')])
  const files = {
    'project.json': utf8.encode(document),
    'part-lock.json': utf8.encode(
      JSON.stringify(project.end ? { ...partLock, execution: replayEngine(p) } : partLock),
    ),
    'Sketch.ino': utf8.encode(source),
    [p.circuit.board === 'uno' ? 'application.hex' : 'teaching.txt']: utf8.encode(image),
  }
  for (const [name, data] of Object.entries(files))
    if (data.length > limits[name]) throw Error(`${name} exceeds the project size limit`)
  const archive = zipFiles(files)
  if (archive.length > archiveLimit) throw Error('Bench archive too large')
  return archive
}
export async function unpack(data: Uint8Array): Promise<Project> {
  if (data.length > archiveLimit) throw Error('Bench archive too large')
  const { unzipSync } = await import('./zip')
  const sizes = new Map<string, number>()
  const files = unzipSync(data, {
    filter: (file) => {
      if (
        !Object.hasOwn(limits, file.name) ||
        sizes.has(file.name) ||
        sizes.size >= 4 ||
        !Number.isSafeInteger(file.originalSize) ||
        file.originalSize < 0 ||
        file.originalSize > limits[file.name] ||
        (file.compression !== 0 && file.compression !== 8) ||
        (file.compression === 0 && file.size !== file.originalSize)
      )
        throw Error('Invalid archive entry')
      sizes.set(file.name, file.originalSize)
      return true
    },
  })
  const item = (k: string) => {
    if (!files[k] || files[k].length !== sizes.get(k)) throw Error(`Invalid ${k}`)
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(files[k])
  }
  const document = item('project.json')
  const main = JSON.parse(document)
  fields(main, ['schema', 'key', 'lesson', 'circuit', 'end', 'events', 'name'])
  const p: Project = {
    ...main,
    source: item('Sketch.ino'),
    image: item(main.circuit?.board === 'uno' ? 'application.hex' : 'teaching.txt'),
  }
  const expected = await lock(p, document)
  const recorded = JSON.parse(item('part-lock.json'))
  const allowed = Object.keys(expected)
  if (p.schema === 2 && p.end) allowed.push('execution')
  fields(recorded, allowed)
  validateExecution(p, recorded.execution)
  for (const [key, value] of Object.entries(expected))
    if (recorded[key] !== value)
      throw Error('Project lock mismatch; check the circuit, sketch and firmware')
  return p
}
