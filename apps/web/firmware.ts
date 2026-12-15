import { lessonSource } from '../../packages/board-c3'
import type { Board } from '../../packages/topology'
import type { Example } from '../../packages/topology/examples'
import manifest from '../../fixtures/firmware/manifest.json'

const files = import.meta.glob<string>('../../fixtures/firmware/{*.hex,*/*.ino}', {
  query: '?raw',
  import: 'default',
  eager: true,
})
export type Program = { name: string; source: string; image: string; hash: string }
export function firmware(key: Example, board: Board): Program {
  if (board === 'c3')
    return { name: 'Teaching model', source: lessonSource, image: lessonSource, hash: 'interpreted' }
  const name =
    key === 'blink'
      ? 'Blink'
      : key === 'debounce'
        ? 'Debounce'
        : key === 'pwm'
          ? 'Dial'
          : key === 'serial'
            ? 'Echo'
            : ['pot', 'divider', 'loaded', 'heat', 'light', 'rc'].includes(key)
              ? 'ReadA0'
              : 'ButtonLamp'
  return {
    name,
    source: files[`../../fixtures/firmware/${name}/${name}.ino`],
    image: files[`../../fixtures/firmware/${name}.hex`],
    hash: manifest[name].hex,
  }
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
export async function sha(s: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('')
}
