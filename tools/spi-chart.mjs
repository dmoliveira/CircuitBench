// Lab 24 handout. Use measured wire transitions, including variable clock
// spacing, and the independently decoded sample ticks in evidence/spi.jsonl.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const run = readFileSync('evidence/spi.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((r) => r.mode === 0 && !r.lsb)
assert.deepEqual(run.observed, run.sigrok)
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(new URL('?lab=24', process.argv[2] ?? 'http://127.0.0.1:4197/').href, {
    waitUntil: 'networkidle',
    timeout: 12000,
  })
  const image = await page.evaluate(async ({ levels, sigrok, clockHz }) => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = 2640
    canvas.height = 1072
    const g = canvas.getContext('2d')
    g.scale(2, 2)
    const cream = '#f8f3e8',
      grey = '#b4c7c8',
      gold = '#ffc05e',
      mint = '#8be6c1',
      pink = '#f1a4ca',
      blue = '#61caff'
    function text(label, x, y, col = cream, size = 19, align = 'left', mono = true) {
      g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `650 ${size}px "Inter Variable"`
      g.textAlign = align
      g.fillStyle = col
      g.fillText(label, x, y)
    }
    function line(col, width, ...points) {
      g.beginPath()
      for (const [x, y] of points) g.lineTo(x, y)
      g.strokeStyle = col
      g.lineWidth = width
      g.stroke()
    }
    const [begin, end] = sigrok.select
    const x = (t) => 156 + (1090 * (t - begin)) / (end - begin)
    const hex = (v) => v.toString(16).toUpperCase().padStart(2, '0')
    const duration = ((end - begin) * 1e6) / clockHz
    g.fillStyle = '#1e292c'
    g.fillRect(0, 0, 1320, 536)
    text('LAB 24', 32, 50, gold, 21)
    text('Where does the first byte go?', 142, 52, cream, 34, 'left', false)
    text(`SPI mode 0  ·  MSB first  ·  ${duration} µs selected`, 1286, 51, grey, 19, 'right')
    g.fillStyle = '#131b1d'
    g.fillRect(24, 80, 1272, 264)
    const { ticks, words } = sigrok
    const cuts = [x(begin), (x(ticks[7]) + x(ticks[8])) / 2, (x(ticks[15]) + x(ticks[16])) / 2, x(end)]
    g.fillStyle = '#253334'
    g.fillRect(cuts[1], 80, cuts[2] - cuts[1], 264)
    for (const [i, t] of ticks.entries()) {
      line('#405253', 1, [x(t), 102], [x(t), 332])
      text(String(7 - (i % 8)), x(t), 100, grey, 16, 'center')
    }
    text('Bit', 40, 100, grey, 16)
    for (const [j, [col, name, pin, channel]] of [
      [blue, 'CS', 'D10', 4],
      [gold, 'SCK', 'D13', 1],
      [mint, 'MOSI', 'D11', 3],
      [pink, 'MISO', 'D12', 2],
    ].entries()) {
      const y = (b) => 149 + j * 58 - b * 29
      text(name, 40, y(0) - 14, col, 21)
      text(pin, 40, y(0) + 5, grey, 15)
      const steps = []
      let last = levels[0][channel]
      steps.push([117, y(last)])
      for (const row of levels) {
        if (row[0] < begin) {
          last = row[channel]
          continue
        }
        if (row[0] > end) break
        if (last !== row[channel]) {
          steps.push([x(row[0]), y(last)], [x(row[0]), y(row[channel])])
          last = row[channel]
        }
      }
      steps.push([1270, y(last)])
      line(col, 2.9, ...steps)
      if (j >= 2)
        for (const [i, t] of ticks.entries()) {
          const bit = (words[i >> 3][j - 2] >> (7 - (i % 8))) & 1
          g.beginPath()
          g.arc(x(t), y(bit), 4.6, 0, Math.PI * 2)
          g.fillStyle = col
          g.fill()
        }
    }
    text('Uno sends', 38, 393, mint, 21)
    text('Uno reads', 38, 450, pink, 21)
    const centres = words.map((_, i) => (cuts[i] + cuts[i + 1]) / 2)
    for (const [i, [tx, rx]] of words.entries()) {
      const cx = centres[i]
      text(hex(tx), cx, 395, mint, 31, 'center')
      text(hex(rx), cx, 454, pink, 31, 'center')
      if (i < 2) {
        const to = centres[i + 1] - 40
        line(cream, 2.5, [cx + 38, 386], [cx + 94, 386], [to - 62, 444], [to, 444])
        line(cream, 2.5, [to - 10, 436], [to, 444], [to - 10, 452])
      }
    }
    text('preload', centres[0] - 39, 449, grey, 17, 'right')
    line('#3e5459', 1, [32, 478], [1286, 478])
    text('Each rising edge samples both data wires.', 36, 514, grey, 20)
    text('Eight clocks later, the same byte comes back.', 1284, 515, cream, 23, 'right', false)
    return canvas.toDataURL('image/webp', 0.96).split(',')[1]
  }, run)
  writeFileSync('docs/images/spi.webp', Buffer.from(image, 'base64'))
} finally {
  await browser.close()
}
