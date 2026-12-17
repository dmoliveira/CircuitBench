import { expect, test } from 'vitest'
import { completeLines, lineNote, serialNote, utf8At } from '../packages/instruments/serial'
import { compareLines, printLines, printResult } from '../packages/lessons/print'
import { emptyFrame } from '../packages/runtime/frame'

function frame(...parts: (string | number[])[]) {
  const serial = parts.flatMap((part, i) => {
    const data = typeof part === 'string' ? new TextEncoder().encode(part) : part
    return Array.from(data, (byte) => ({ byte, cycle: 160 + 3200 * i }))
  })
  return { ...emptyFrame, printModel: 'Print-1' as const, paused: true, cycle: 16000, serial }
}

test('the selected byte resolves to a strict code point across separate raw writes', () => {
  const f = frame([0xef], [0xbb, 0xbf, 0xf0], [0x9f, 0x92], [0xa1], '\n')
  expect(completeLines(f, 1)[0].text).toBe('\ufeff💡')
  expect(lineNote(f)).toContain('\ufeff💡')
  expect(utf8At(f.serial, 2)).toMatchObject({ point: 'U+FEFF', length: 3, start: 0 })
  for (let i = 3; i <= 6; i++) {
    expect(utf8At(f.serial, i)).toEqual({ point: 'U+1F4A1', length: 4, start: 3, label: '💡' })
    expect(serialNote(f, i)).toContain(`byte ${i - 2} of 4`)
  }
  expect(printLines(f)[0]).toMatchObject({ points: 2, calls: 5, first: 160, last: 12960 })
  expect(utf8At(f.serial.slice(4), 1)).toBeUndefined()
  expect(utf8At(f.serial.slice(0, 6), 3)).toBeUndefined()
})

test('a replacement character, malformed byte and two identical messages with different endings', () => {
  const f = frame('�\n', [255, 10])
  const rows = printLines(f)
  expect(completeLines(f, 2).map((l) => l.text)).toEqual(['�', '�'])
  expect(rows.map((r) => r.points)).toEqual([1, undefined])
  expect(compareLines(rows)).toBe('Different message bytes')
  expect(printResult(rows[1]).detail).toContain('Non-UTF-8')
  expect(utf8At(f.serial, 4)).toBeUndefined()
  const lines = printLines(frame('é\n', 'é\r', '\n'))
  expect(compareLines(lines)).toBe('Same message, different endings')
  expect(lines[1]).toMatchObject({ points: 2, calls: 2, ending: 'CRLF' })
  const empty = printLines(frame('\r\n\r\n'))
  expect(empty.map((r) => r.points)).toEqual([0, 0])
  expect(compareLines(empty)).toBe('Identical bytes')
})

test('line comparisons never join broken histories, a changed circuit or an unfinished message', () => {
  const f = { ...frame('end\n', 'é', '💡', '\r\n', 'partial\r'), serialDropped: 1024 }
  const rows = printLines(f)
  expect(rows).toHaveLength(1)
  expect(compareLines(rows)).toBeUndefined()
  expect(printResult(rows[0])).toEqual({
    source: 'Print-1 · #1029–1036',
    value: '8 bytes · 3 calls',
    detail: '2 code points + CRLF · Δ 6400 ticks · c3 a9 f0 9f 92 a1 0d 0a',
    tick: 9760,
  })
  expect(printLines({ ...f, changeTick: 3360 })).toEqual([])
  expect(printLines({ ...f, printModel: undefined })).toEqual([])
  expect(printLines({ ...f, paused: false })).toEqual([])
  expect(printLines({ ...f, error: 'stopped' })).toEqual([])
})
