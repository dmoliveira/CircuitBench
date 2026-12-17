export class TeachingError extends Error {
  constructor(
    readonly line: number,
    readonly reason: string,
  ) {
    super(`Line ${line} · ${reason}`)
  }
}

// Existing sketches use literal backslashes. A real Serial.begin before
// the first print opts into escapes. Ignore quoted text and // comments
// when looking for the opt-in, including examples pasted into comments.
export const quoted = /"(?:\\[^\n]|[^"\\\n])*"/
const literal = /"[^"\n]*"/
const legacyTokens = /"[^"\n]*"|\/\/[^\n]*/g

// Keep source coordinates through blank lines, // comments and statements
// sharing a line. Quoted text is data, never another statement or comment.
export function blocks(source: string) {
  const lines = source.replace(/\r\n?/g, '\n')
  const escapes =
    lines.includes('begin') && /\bSerial\s*\.\s*begin\b/.test(lines.replace(legacyTokens, ' '))
  const message = escapes ? quoted : literal
  const comments = escapes ? new RegExp(`${message.source}|//[^\\n]*`, 'g') : legacyTokens
  const text = lines.replace(comments, (s) => (s[0] === '/' ? '' : s))
  let pos = 0
  let lineNumber = 1
  function skipSpace() {
    while (pos < text.length && /\s/.test(text[pos])) {
      if (text[pos++] === '\n') lineNumber++
    }
    return lineNumber
  }
  function body(name: 'setup' | 'loop') {
    const line = skipSpace()
    const header = text.slice(pos).match(/^void\s+(setup|loop)\s*\(\s*\)\s*\{/)
    if (!header || header[1] !== name) throw new TeachingError(line, `Expected void ${name}() { … }.`)
    lineNumber += header[0].split('\n').length - 1
    pos += header[0].length
    const statements: { raw: string; line: number }[] = []
    const tokens = new RegExp(`${message.source}|[;{}"]`, 'g')
    while (pos < text.length) {
      const start = skipSpace()
      tokens.lastIndex = pos
      let next = tokens.exec(text)
      while (next && next[0].length > 1) next = tokens.exec(text)
      if (!next) break
      const raw = text.slice(pos, next.index)
      lineNumber += raw.split('\n').length - 1
      if (next[0] === '"') throw new TeachingError(start, 'Close the quoted message on this line.')
      if (next[0] === '{') throw new TeachingError(start, 'Use simple statements without nested blocks.')
      if (next[0] === '}') {
        if (raw) throw new TeachingError(start, 'Missing semicolon at the end of the statement.')
        pos = tokens.lastIndex
        if (name === 'loop' && !statements.length)
          throw new TeachingError(line, 'Add a statement to loop().')
        return statements
      }
      if (raw) statements.push({ raw: raw.trimEnd(), line: start })
      pos = tokens.lastIndex
    }
    throw new TeachingError(line, `Close ${name}() with a }.`)
  }
  // An optional, literal Arduino header keeps SPI examples usable in an
  // external editor. No files are read and no preprocessor is invoked.
  skipSpace()
  const header = text.slice(pos).match(/^#[ \t]*include[ \t]*<SPI\.h>[ \t]*(?=\n|$)/)
  if (header) pos += header[0].length
  const result = [body('setup'), body('loop')]
  const extra = skipSpace()
  if (pos < text.length) throw new TeachingError(extra, 'Put statements inside setup() or loop().')
  return result
}
