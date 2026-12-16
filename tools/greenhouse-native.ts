import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import manifest from '../fixtures/firmware/manifest.json'
import { parseHex } from '../packages/board-uno/hex'

export const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
export function program(name: 'Greenhouse' | 'GreenhouseGap') {
  const base = `fixtures/firmware/${name}`
  const hex = readFileSync(base + '.hex', 'utf8')
  const image = parseHex(hex)
  const flash = image.bytes.subarray(0, image.size)
  const source = readFileSync(`${base}/${name}.ino`)
  assert.equal(sha(source), manifest[name].source)
  for (const ext of ['hex', 'elf'] as const)
    assert.equal(sha(readFileSync(`${base}.${ext}`)), manifest[name][ext])
  return { name, base, hex, flash, source: source.toString() }
}

export function observe(
  { base, flash }: ReturnType<typeof program>,
  inputs: number[][],
  end: number,
  fixture: 'ref' | 'stock' | 'ordered' = 'ref',
) {
  const log = execFileSync(`build/greenhouse-${fixture}`, [base + '.elf'], {
    input: [end, ...inputs.map((row) => row.join(' '))].join('\n') + '\n',
    timeout: 12000,
    encoding: 'utf8',
  })
  assert.ok(readFileSync('build/greenhouse.flash').equals(flash))
  function rows(key: string) {
    return [...log.matchAll(new RegExp(`^(\\d+) ${key} (\\d+)(?: (\\d+))?$`, 'gm'))].map((m) =>
      m
        .slice(1)
        .filter((s) => s !== undefined)
        .map(Number),
    )
  }
  const applied = rows('INPUT'),
    channel = rows('ADC'),
    done = rows('DONE')
  assert.equal(applied.length, inputs.length)
  applied.forEach(([tick, ...v], i) => {
    assert.deepEqual(v, inputs[i].slice(1))
    assert.ok(tick >= inputs[i][0] && tick <= inputs[i][0] + 4)
  })
  assert.equal(channel.length, done.length)
  const samples = channel.map(([tick, pin], i) => {
    assert.equal(pin, 4 + (i % 2))
    const input = applied.filter(([t]) => t < tick).at(-1)!
    const [ready, code] = done[i]
    // Preserve the pinned engine's same-tick completion as an observation.
    assert.equal(ready, tick)
    assert.equal(code, Math.floor((input[pin - 3] * 1023) / 5000))
    return [tick, ready, code]
  })
  const signals = { applied, samples, markers: rows('D8'), uart: rows('UART') }
  const queued = rows('QUEUED').map((r) => r[1])
  const [ring] = rows('RING')
  assert.equal(queued.length, (ring[1] - ring[2]) & 63)
  const serial = { queued, ring, status: rows('UCSR')[0], pending: rows('PENDING')[0] }
  return { signals, serial, interrupts: rows('ISR'), udre: rows('UDRE') }
}

// Reconstruct the expected reports from the conversion results and compare
// the GPIO latches and the text. Queued bytes are never counted as sent.
export function verify(
  { samples, markers, uart }: Omit<ReturnType<typeof observe>['signals'], 'applied'>,
  queued: number[] = [],
) {
  assert.deepEqual(markers[0].slice(1), [0, 0])
  assert.equal(samples.length, 2 * (markers.length - 1))
  const lines = String.fromCharCode(...uart.map(([, b]) => b), ...queued).split('\r\n')
  assert.equal(lines.pop(), '')
  assert.equal(lines.length, markers.length - 1)
  let valid = 0,
    hot = false
  const patterns = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111]
  return lines.map((line, i) => {
    const [a, b] = samples.slice(i * 2, i * 2 + 2)
    const [tick, level, mask] = markers[i + 1]
    assert.ok(markers[i][0] < a[0] && a[0] <= a[1] && a[1] < b[0] && b[0] <= b[1] && b[1] < tick)
    assert.equal(level, 1 - (i % 2))
    const light = a[2],
      heat = b[2]
    const faults = [light, heat].flatMap((code, j) => (code < 16 || code >= 1008 ? [` A${4 + j}`] : []))
    valid = faults.length ? 0 : valid + 1
    if (valid && (heat >= 620 || heat <= 567)) hot = heat >= 620
    const band = [250, 390, 512, 633, 773, 853, 911, 961, 984].filter((n) => n <= light).length
    const digit = valid === 0 ? 'E' : valid === 1 ? 'C' : String(band) + (hot ? '.' : '')
    assert.equal(mask, valid === 0 ? 121 : valid === 1 ? 57 : patterns[band] + (hot ? 128 : 0))
    assert.equal(line, `A4=${light} A5=${heat} ${digit}${faults.join('')}`)
    return mask
  })
}
