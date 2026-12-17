import {
  dialSource,
  dutyPresets,
  lessonSource,
  printSource,
  spiSource,
  teachingStarters,
} from '../../packages/board-c3'
import { profiles, type Board } from '../../packages/topology'
import type { Example } from '../../packages/topology/examples'
import manifest from '../../fixtures/firmware/manifest.json'
import image from '../../fixtures/firmware/ButtonLamp.hex?raw'
import source from '../../fixtures/firmware/ButtonLamp/ButtonLamp.ino?raw'
import { sha, type Project } from '../../packages/schema/project'

// The first lesson needs no extra request. All other pairs are ordinary
// content-hashed files, available to the offline installer and repair tool.
const files = import.meta.glob<string>(
  [
    '../../fixtures/firmware/{*.hex,*/*.ino}',
    '!../../fixtures/firmware/{ButtonLamp,GreenhouseGap}*{.hex,/*.ino}',
    '!../../fixtures/firmware/{toggle.hex,*C3/*.ino}',
  ],
  { query: '?url&no-inline', import: 'default', eager: true },
)
export type Program = {
  name: string
  source: string
  image: string
  hash: string
  origin?: 'compiled' | 'applied' | 'file' | 'project'
}
export const importedSource = '// Imported HEX · source association unverified.\n'
const projectSource = '// Project HEX · source association unverified.\n'
export function executable(program: Program) {
  return program.hash === 'interpreted' || program.origin === 'file' || program.origin === 'project'
    ? program.name
    : `${program.name}.hex`
}
export function codeMode(board: Board, compiler: boolean) {
  return profiles[board].teaching
    ? 'Editable teaching sketch'
    : compiler
      ? 'Local Uno compiler'
      : 'Runs supplied firmware'
}
type Name = keyof typeof manifest
const firstProgram = { name: 'ButtonLamp', image, source, hash: manifest.ButtonLamp.hex }
export const buttonLampHash = firstProgram.hash
// A renamed HEX or a reopened project can run the other lesson's program.
// Identify the actual bytes instead of trusting the filename or lab number.
export function contactFirmware(hash: string) {
  if (hash === buttonLampHash) return 'ButtonLamp.hex'
  if (hash === manifest.Debounce.hex) return 'Debounce.hex'
  return `HEX ${hash.slice(0, 8)}`
}
export const readA0Hash = manifest.ReadA0.hex
export const dialHash = manifest.Dial.hex
const loaded = new Map<Name, Program>([['ButtonLamp', firstProgram]])
const transfers = new Map<string, Promise<string>>()

async function checkedText(path: string, hash: string) {
  const response = await fetch(files[`../../fixtures/firmware/${path}`], {
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error('Sketch unavailable')
  const value = await response.text()
  if ((await sha(value)) !== hash) throw Error('Sketch checksum mismatch')
  return value
}

async function text(path: string, hash: string, saved?: string) {
  // A complete local draft already contains both files. Check the bytes
  // against this release before reusing it as an original sketch.
  if (saved && (await sha(saved)) === hash) return saved
  // A retry can arrive while the other half of the pair is still in flight.
  // Only failed downloads need a second request.
  let pending = transfers.get(hash)
  if (!pending) {
    pending = checkedText(path, hash).catch((err) => {
      transfers.delete(hash)
      throw err
    })
    transfers.set(hash, pending)
  }
  return pending
}

export function teachingProgram(source = lessonSource): Program {
  const pwm = dutyPresets.find((preset) => preset.source === source)
  return {
    name: pwm
      ? `IO4 · ${pwm.code}`
      : source === dialSource
        ? 'IO0 dial'
        : source === printSource
          ? 'Serial bytes'
          : source === spiSource
            ? 'SPI bit order'
            : profiles.c3.engine,
    source,
    image: source,
    hash: 'interpreted',
    origin: pwm || Object.values(teachingStarters).includes(source) ? undefined : 'applied',
  }
}

export function firmware(
  key: Example,
  board: Board,
  saved?: Pick<Program, 'source' | 'image'>,
): Program | Promise<Program> {
  if (profiles[board].teaching) return teachingProgram(teachingStarters[key] ?? lessonSource)
  const name = programs[key] ?? 'ButtonLamp'
  const cached = loaded.get(name)
  if (cached) return cached
  const hashes = manifest[name]
  return Promise.all([
    text(`${name}/${name}.ino`, hashes.source, saved?.source),
    text(`${name}.hex`, hashes.hex, saved?.image),
  ]).then(([source, image]) => {
    const result = { name, source, image, hash: hashes.hex }
    loaded.set(name, result)
    return result
  })
}

// An imported application must not depend on a download of the original
// lesson. Only use a bundled source if the application matches this release.
export async function projectProgram(p: Project): Promise<Program> {
  const { source, image } = p
  if (profiles[p.circuit.board].teaching) return teachingProgram(image)
  const hash = await sha(image)
  // These are the two placeholders written by the editor when there is no
  // associated source. Reopening a bare HEX must not invent a pending edit.
  if (source === importedSource || source === projectSource)
    return { name: 'Project HEX', origin: 'project', hash, image, source }
  const name = programs[p.key] ?? 'ButtonLamp'
  if (hash === manifest[name].hex) {
    const original = await Promise.resolve(firmware(p.key, 'uno', p)).catch(() => undefined)
    if (original?.image === image) return original
  } else if (p.key === 'greenhouse' && hash === manifest.GreenhouseGap.hex) {
    if ((await sha(source)) === manifest.GreenhouseGap.source)
      return { name: 'GreenhouseGap', source, image, hash }
    const bundle = await import('./greenhouseGap').catch(() => undefined)
    if (bundle?.delayed.image === image) return bundle.delayed
  }
  return {
    name: 'Project HEX',
    origin: 'project',
    hash,
    image,
    source: projectSource,
  }
}
const programs: Partial<Record<Example, Name>> = {
  blink: 'Blink',
  debounce: 'Debounce',
  pwm: 'Dial',
  filter: 'Dial',
  shift: 'ShiftLab',
  thermometer: 'ThermoBus',
  hexDial: 'HexDial',
  turns: 'CountTurns',
  busy: 'BusyTurns',
  greenhouse: 'Greenhouse',
  serial: 'Echo',
  mixer: 'ColourMixer',
  driver: 'ColourMixer',
  bridge: 'ReadA0',
  pot: 'ReadA0',
  divider: 'ReadA0',
  loaded: 'ReadA0',
  heat: 'ReadA0',
  light: 'ReadA0',
  rc: 'ReadA0',
  sample: 'ReadA0',
  switches: 'ReadA0',
}
export function download(name: string, content: string | Uint8Array, mime = 'text/plain') {
  const url = URL.createObjectURL(
    new Blob([typeof content === 'string' ? content : new Uint8Array(content)], { type: mime }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
export { sha }
