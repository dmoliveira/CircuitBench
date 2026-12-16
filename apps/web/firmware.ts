import { lessonSource } from '../../packages/board-c3'
import type { Board } from '../../packages/topology'
import type { Example } from '../../packages/topology/examples'
import manifest from '../../fixtures/firmware/manifest.json'

// Only the timing experiment and projects made from it need the second build.
const files = import.meta.glob<string>(
  ['../../fixtures/firmware/{*.hex,*/*.ino}', '!../../fixtures/firmware/GreenhouseGap*{.hex,/*.ino}'],
  { query: '?raw', import: 'default', eager: true },
)
export type Program = { name: string; source: string; image: string; hash: string }
export function firmware(key: Example, board: Board): Program {
  if (board === 'c3')
    return { name: 'Teaching model', source: lessonSource, image: lessonSource, hash: 'interpreted' }
  const name = programs[key] ?? 'ButtonLamp'
  return {
    name,
    source: files[`../../fixtures/firmware/${name}/${name}.ino`],
    image: files[`../../fixtures/firmware/${name}.hex`],
    hash: manifest[name].hex,
  }
}
const programs: Partial<Record<Example, keyof typeof manifest>> = {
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
export { sha } from '../../packages/schema/project'
