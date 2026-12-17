import { quoted, TeachingError } from './syntax'

// This is a scheduling rule for the interpreter. All bytes of a call
// arrive together. The argument to begin() does not set a UART clock.
export const c3Print = { model: 'Print-1', waitTicksPerByte: 1600 } as const
export const beginPattern = /^Serial\s*\.\s*begin\s*\(\s*115200\s*\)$/
const message = new RegExp(`^${quoted.source}$`)
const escapes: Record<string, string> = { r: '\r', n: '\n', t: '\t', '"': '"', '\\': '\\' }
const encoder = new TextEncoder()
const beginHint = 'Call Serial.begin(115200) once in setup() before printing.'

export function printByte(method: 'print' | 'println' | 'write', byte: number) {
  return method === 'write'
    ? Uint8Array.of(byte)
    : encoder.encode(String(byte) + (method === 'println' ? '\r\n' : ''))
}

function unescapeMessage(text: string, line: number) {
  if (text.includes('\0')) throw new TeachingError(line, 'Use Serial.write(0) for a zero byte.')
  return text.replace(/\\([^\n])/gu, (_, code) => {
    if (!Object.hasOwn(escapes, code))
      throw new TeachingError(
        line,
        String.raw`Use \n, \r, \t, \" or \\. For raw bytes use Serial.write(0–255).`,
      )
    return escapes[code]
  })
}

// Parse and encode constants once, before any statements can run.
export function parsePrint(raw: string, line: number, extended: boolean) {
  const call = raw.match(/^Serial\s*\.\s*(print|println|write)\s*\(([\s\S]*)\)$/)
  if (!call) {
    if (/^Serial\s*\.\s*begin\b/.test(raw)) throw new TeachingError(line, beginHint)
    throw new TeachingError(line, 'Output only. Use Serial.print, Serial.println or Serial.write.')
  }
  const [, method, value] = call
  const arg = value.trim()
  if (!extended && method !== 'println') throw new TeachingError(line, beginHint)
  if (method === 'write') {
    if (!/^(0|[1-9]\d{0,2})$/.test(arg) || Number(arg) > 255)
      throw new TeachingError(line, 'Use Serial.write with one decimal byte from 0 to 255.')
    return { kind: 'bytes' as const, bytes: Uint8Array.of(Number(arg)), units: 1 }
  }
  const end = method === 'println' ? '\r\n' : ''
  const encode = (text: string) => encoder.encode(text + end)
  if (/^analogRead\s*\(\s*0\s*\)$/.test(arg)) return { kind: 'adc' as const, encode }
  if (/^analogRead/.test(arg))
    throw new TeachingError(line, 'Use analogRead(0). Only GPIO0 raw codes are supported.')
  if (/^millis\s*\(\s*\)$/.test(arg)) return { kind: 'millis' as const, encode }
  const input = arg.match(/^digitalRead\s*\(\s*(\d+)\s*\)$/)
  if (input) return { kind: 'pin' as const, pin: input[1], encode }
  let text: string
  if (extended ? message.test(arg) : /^"[^"]*"$/.test(arg)) {
    text = arg.slice(1, -1)
    if (extended) text = unescapeMessage(text, line)
  } else if (!extended) throw new TeachingError(line, beginHint)
  else if (!arg && end) text = ''
  else if (/^-?(0|[1-9]\d*)$/.test(arg) && Number(arg) >= -2147483648 && Number(arg) <= 2147483647)
    text = String(Number(arg))
  else
    throw new TeachingError(
      line,
      'Print a quoted message, signed 32-bit decimal integer, millis(), digitalRead(pin) or analogRead(0).',
    )
  const bytes = encode(text)
  // Before Print-1, a print waited per UTF-16 code unit, including CRLF.
  // Keep those exact ticks for already recorded sketches.
  return { kind: 'bytes' as const, bytes, units: extended ? bytes.length : text.length + end.length }
}
