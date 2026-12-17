import type { Byte, Frame } from '../runtime'

const control = [
  'NUL',
  'SOH',
  'STX',
  'ETX',
  'EOT',
  'ENQ',
  'ACK',
  'BEL',
  'BS',
  'TAB',
  'LF',
  'VT',
  'FF',
  'CR',
  'SO',
  'SI',
  'DLE',
  'DC1',
  'DC2',
  'DC3',
  'DC4',
  'NAK',
  'SYN',
  'ETB',
  'CAN',
  'EM',
  'SUB',
  'ESC',
  'FS',
  'GS',
  'RS',
  'US',
  'SP',
]
export const hexByte = (value: number) => value.toString(16).padStart(2, '0')

// Only label single-byte ASCII. Multi-byte UTF-8 needs the text decoder
// applied to the whole buffer, rather than one isolated byte at a time.
export const byteLabel = (value: number) =>
  control[value] ?? (value === 127 ? 'DEL' : value < 127 ? String.fromCharCode(value) : '—')

// The serial stream is data, not a text file. U+FEFF is a real code point,
// even when it happens to be the first thing left in the history.
export const serialDecoder = new TextDecoder('utf-8', { ignoreBOM: true })
const strict = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true })

// Look around an arbitrary byte, including a continuation byte. Decode at
// most four bytes and never invent a character across a retention boundary.
export function utf8At(serial: Byte[], index: number) {
  if (!serial[index]) return
  let start = index
  while (start && index - start < 3 && (serial[start].byte & 0xc0) === 0x80) start--
  const lead = serial[start].byte
  const length = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4
  if (start + length <= index || start + length > serial.length) return
  let char: string
  try {
    char = strict.decode(Uint8Array.from(serial.slice(start, start + length), (b) => b.byte))
  } catch {
    return
  }
  const code = char.codePointAt(0)!
  const point = 'U+' + code.toString(16).toUpperCase().padStart(4, '0')
  const label =
    length === 1
      ? byteLabel(lead)
      : /[\p{C}\p{Z}]/u.test(char)
        ? point
        : /\p{M}/u.test(char)
          ? `◌${char}`
          : char
  return { start, length, label, point }
}

export function serialEvent(bytes: Byte[], index: number) {
  const { cycle, byte } = bytes[index]
  return {
    cycle,
    ms: cycle / 16000,
    deltaUs: index ? (cycle - bytes[index - 1].cycle) / 16 : undefined,
    byte,
    hex: hexByte(byte),
    label: byteLabel(byte),
  }
}

// This is a model of one frame relative to its own start bit. A transmit
// callback only gives the time of a register write, not the start edge.
export function reconstruct(f: Frame, index: number) {
  const event = f.serial[index]
  if (!event) return
  for (let i = f.serialFormats.length - 1; i >= 0; i--) {
    const { firstEvent, format, frameCycles } = f.serialFormats[i]
    if (firstEvent > f.serialDropped + index + 1) continue
    if (!frameCycles) return
    const [width, parity, stops] = format
    const symbols = [{ label: 'Start', value: 0 }]
    let odd = 0
    for (let j = 0; j < Number(width); j++) {
      const value = (event.byte >> j) & 1
      odd ^= value
      symbols.push({ label: `D${j}`, value })
    }
    if (parity !== 'N')
      symbols.push({ label: parity === 'E' ? 'Even' : 'Odd', value: odd ^ Number(parity === 'O') })
    for (let j = 0; j < Number(stops); j++) symbols.push({ label: 'Stop', value: 1 })
    return {
      format,
      frameUs: frameCycles / 16,
      bitUs: frameCycles / 16 / symbols.length,
      symbols,
      hex: hexByte(event.byte),
    }
  }
}

// Index is absolute so that retaining the last 3–4 KiB never silently
// changes the meaning of a selected row.
export function serialNote(f: Frame, selected?: number) {
  const i = selected == null ? f.serial.length - 1 : selected - f.serialDropped
  if (!f.serial[i]) return
  const e = serialEvent(f.serial, i)
  const delta = e.deltaUs === undefined ? '' : ` · Δ ${e.deltaUs} µs`
  const source = f.serialPort ? 'TX' : 'Teaching print'
  const u = e.byte >= 128 && utf8At(f.serial, i)
  const label = u ? `${u.point} · byte ${i - u.start + 1} of ${u.length}` : e.label
  return `[${e.ms} ms] ${source} #${f.serialDropped + i + 1} · 0x${e.hex} (${e.byte}) ${label}${delta}`
}

export function completeLines(f: Frame, limit: number) {
  const { serial } = f
  const rows: { start: number; end: number; text: string; ending: string }[] = []
  let end = serial.length - 1
  while (end >= 0 && serial[end].byte !== 10) end--
  while (end >= 0 && rows.length < limit) {
    let start = end
    while (start > 0 && serial[start - 1].byte !== 10) start--
    // Without the previous LF we cannot tell where a clipped first line began.
    if (!start && f.serialDropped) break
    const cr = end > start && serial[end - 1].byte === 13
    const text = serialDecoder.decode(
      Uint8Array.from(serial.slice(start, end - Number(cr)), (b) => b.byte),
    )
    rows.push({ start, end, text, ending: cr ? '\r\n' : '\n' })
    end = start - 1
  }
  return rows.reverse()
}

export function lineNote(f: Frame) {
  const row = completeLines(f, 1)[0]
  if (!row) return
  return `[${f.serial[row.end].cycle / 16000} ms] ${f.serialPort ? 'TX' : 'Teaching'} line · ${JSON.stringify(row.text)} · ${row.ending === '\r\n' ? 'CRLF' : 'LF'}`
}

export function serialCsv(f: Frame) {
  const lines = ['event,cycle,time_ms,delta_us,decimal,hex']
  f.serial.forEach((_, i) => {
    const e = serialEvent(f.serial, i)
    lines.push([f.serialDropped + i + 1, e.cycle, e.ms, e.deltaUs, e.byte, `0x${e.hex}`].join(','))
  })
  return lines.join('\r\n') + '\r\n'
}
