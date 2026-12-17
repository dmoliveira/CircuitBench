import { completeLines, hexByte } from '../instruments/serial'
import type { Frame } from '../runtime/frame'

// One Print-1 statement emits its bytes together. Only count calls that
// contributed bytes to the line: a single call can also span several lines.
export function printLines(f: Frame) {
  if (!f.paused || !f.printModel || f.error) return []
  return completeLines(f, 2)
    .filter(({ start }) => f.serial[start].cycle > f.changeTick)
    .map(({ start, end, ending, text }) => {
      const first = f.serial[start].cycle
      const last = f.serial[end].cycle
      const bytes = f.serial.slice(start, end + 1)
      const calls = new Set(bytes.map((e) => e.cycle)).size
      const data = Uint8Array.from(bytes, (e) => e.byte)
      const payload = data.subarray(0, data.length - ending.length)
      // A malformed byte can display as U+FFFD, but U+FFFD itself is also
      // valid text. Count code points only for reversible decodings.
      const encoded = new TextEncoder().encode(text)
      const valid = sameBytes(payload, encoded)
      const points = valid ? [...text].length : undefined
      return {
        start,
        first,
        last,
        data,
        payload,
        points,
        calls,
        ending: ending.length === 2 ? 'CRLF' : 'LF',
        from: f.serialDropped + start + 1,
        to: f.serialDropped + end + 1,
      }
    })
}

export type PrintLine = ReturnType<typeof printLines>[number]

function sameBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

export function compareLines([a, b]: PrintLine[]) {
  if (!b) return
  if (!sameBytes(a.payload, b.payload)) return 'Different message bytes'
  return a.ending === b.ending ? 'Identical bytes' : 'Same message, different endings'
}

export function printResult(r: PrintLine) {
  const points = r.points == null ? 'Non-UTF-8' : `${r.points} code point${r.points === 1 ? '' : 's'}`
  const calls = `${r.calls} call${r.calls === 1 ? '' : 's'}`
  const count = `${r.data.length} byte${r.data.length === 1 ? '' : 's'}`
  const hex = Array.from(r.data.subarray(0, 12), hexByte).join(' ') + (r.data.length > 12 ? ' …' : '')
  return {
    source: `Print-1 · #${r.from}–${r.to}`,
    value: `${count} · ${calls}`,
    detail: `${points} + ${r.ending} · Δ ${r.last - r.first} ticks · ${hex}`,
    tick: r.last,
  }
}
