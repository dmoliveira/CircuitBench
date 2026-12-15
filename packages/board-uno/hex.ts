export function parseHex(text: string) {
  if (typeof text !== 'string' || text.length > 150000)
    throw Error('Expected a small Intel HEX application')
  const bytes = new Uint8Array(32768).fill(255),
    written = new Set<number>()
  let base = 0,
    eof = false
  for (const line of text.trim().split(/\r?\n/)) {
    if (eof || !/^:(?:[0-9a-f]{2}){5,260}$/i.test(line))
      throw Error('Malformed record or data after EOF')
    const r = line
      .slice(1)
      .match(/../g)!
      .map((v) => parseInt(v, 16))
    const [n, h, l, type] = r,
      addr = h * 256 + l
    if (r.length !== n + 5 || r.reduce((a, b) => a + b, 0) % 256)
      throw Error('HEX length or checksum failed')
    if (type === 0) {
      if (addr + n > 65536 || base + addr + n > 32256)
        throw Error('Application exceeds Uno flash or includes bootloader')
      for (let i = 0; i < n; i++) {
        const offset = base + addr + i
        if (written.has(offset)) throw Error('Overlapping HEX records')
        written.add(offset)
        bytes[offset] = r[4 + i]
      }
    } else if (type === 1 && !n && !addr) eof = true
    else if ((type === 2 || type === 4) && n === 2 && !addr)
      base = (r[4] * 256 + r[5]) * (type === 2 ? 16 : 65536)
    else throw Error('Unsupported HEX record')
  }
  if (!eof || !written.has(0) || !written.has(1)) throw Error('Missing EOF or reset vector')
  const words = new Uint16Array(16384)
  for (let i = 0; i < words.length; i++) words[i] = bytes[i * 2] | (bytes[i * 2 + 1] << 8)
  return { words, bytes, size: written.size }
}
