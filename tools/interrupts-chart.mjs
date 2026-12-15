// Capture the actual lesson, check it against the two-emulator records and
// plot A:B at the D12 read markers, including the initial poll before motion.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const evidence = readFileSync('evidence/interrupts.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1080 }, deviceScaleFactor: 2 })
  page.setDefaultTimeout(15000)
  await page.goto(new URL('?lab=28#notebook', process.argv[2] ?? 'http://127.0.0.1:4197/').href)
  const runs = []
  let shot
  for (const [i, ref] of evidence.entries()) {
    if (i) await page.getByTitle('Open the six notebook replays').click()
    await page.getByRole('button', { name: `Replay ${ref.name}`, exact: true }).click()
    await page.locator('.power', { hasText: 'Paused' }).waitFor()
    if (!i) {
      await page.getByTitle('Camera view').click()
      await page.getByRole('button', { name: 'Breadboard', exact: true }).click()
      assert.equal(await page.locator('.fallback').count(), 0)
      await page.mouse.move(10, 30)
      const box = await page.locator('.rotor').boundingBox()
      shot = await page.screenshot({
        clip: {
          x: Math.round(box.x + box.width / 2) - 218,
          y: Math.round(box.y + box.height / 2) - 157,
          width: 690,
          height: 380,
        },
      })
    }
    async function load(title) {
      const file = page.waitForEvent('download')
      await page.getByTitle(title).click()
      return readFileSync(await (await file).path(), 'utf8')
    }
    const trace = JSON.parse(await load('Export trace JSON'))
    assert.equal(Number(trace.endPs) / 62500, ref.end)
    assert.deepEqual(
      trace.serial.map(({ cycle, byte }) => [cycle, byte]),
      ref.uart,
    )
    const { LED1, LED2 } = trace.signals.at(-1).values
    assert.deepEqual([LED1, LED2], [ref.LED1, ref.LED2])
    const levels = [[0, 1, 1]]
    const events = { D8: [], D9: [], D10: [], D11: [], D12: [] }
    for (const { tPs, bits } of trace.signals) {
      const tick = Number(tPs) / 62500
      for (const [pin, rows] of Object.entries(events)) {
        if (typeof bits[pin] === 'number' && bits[pin] !== rows.at(-1)?.[1]) rows.push([tick, bits[pin]])
      }
      if (typeof bits.D2 === 'number' && typeof bits.D3 === 'number') {
        if (!levels[0][0]) levels[0] = [tick, bits.D2, bits.D3]
        if (bits.D2 !== levels.at(-1)[1] || bits.D3 !== levels.at(-1)[2])
          levels.push([tick, bits.D2, bits.D3])
      }
    }
    assert.deepEqual(events, ref.signals)
    assert.deepEqual(levels.slice(1), ref.levels.slice(1))
    const csv = (await load('Export interrupt timing CSV'))
      .trim()
      .split('\n')
      .slice(1)
      .map((row) => row.split(','))
    assert.deepEqual(
      csv.map((r) => +r[0]),
      levels.slice(1).map(([t]) => t),
    )
    for (const [pin, col] of [
      ['D10', 7],
      ['D11', 10],
    ]) {
      assert.deepEqual(
        csv.filter((r) => r[col]).map((r) => +r[col]),
        events[pin].slice(1).map(([t]) => t),
      )
    }
    const reads = events.D12.slice(1).map(([tick]) => {
      const sample = levels.findLast(([t]) => t <= tick)
      return [tick, sample.slice(1).join('')]
    })
    const last = ref.text.trim().split('\n').at(-1)
    runs.push({ levels, reads, last, LED1, LED2, poll: events.D10.slice(1), isr: events.D11.slice(1) })
    console.log(ref.name, reads.length, 'reads;', last)
  }
  assert.deepEqual(
    runs[0].reads.map((r) => r[1]),
    ['11', '11'],
  )
  assert.deepEqual(
    runs[3].reads.map((r) => r[1]),
    ['11', '10', '00', '01', '11'],
  )
  const chart = await page.evaluate(
    async ({ runs: [slow, fast, , alias], shot }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${shot}`
      await image.decode()
      await document.fonts.ready
      const canvas = document.createElement('canvas')
      canvas.width = 2200
      canvas.height = 1140
      const g = canvas.getContext('2d')
      g.scale(2, 2)
      const gold = '#ffbf62',
        blue = '#89cfff',
        mint = '#89efc4',
        coral = '#ffa18f'
      const ink = '#101d20',
        cream = '#fff5e2',
        grey = '#b6cacb',
        line = '#415758'
      function rect(x, y, w, h, c, r = 0) {
        g.fillStyle = c
        g.beginPath()
        g.roundRect(x, y, w, h, r)
        g.fill()
      }
      function text(s, x, y, c = cream, size = 18, align = 'left', mono = true) {
        g.fillStyle = c
        g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `670 ${size}px "Inter Variable"`
        g.textAlign = align
        g.fillText(s, x, y)
      }
      rect(0, 0, 1100, 570, '#1c2b2e')
      text('LAB 28', 28, 44, gold, 20)
      text('The click the loop missed', 137, 46, cream, 31, 'left', false)
      text('UNO   /   POLLING VS INTERRUPTS', 1072, 44, mint, 17, 'right')
      rect(28, 72, 426, 235, ink, 11)
      g.save()
      g.clip()
      g.drawImage(image, 28, 72, 426, 235)
      g.restore()
      const ma = (amps) => `${(amps * 1000).toFixed(3)} mA`
      text(`D8  ${ma(slow.LED1)}`, 28, 339, coral, 19)
      text(`D9  ${ma(slow.LED2)}`, 454, 339, mint, 19, 'right')
      rect(474, 72, 598, 279, ink, 11)
      text('01  /  18 ms wait', 495, 106, cream, 19, 'left', false)
      text(slow.last, 1051, 106, gold, 19, 'right')
      const x = (tick) => 664 + (tick / 16000) * 18
      const end = 21 * 16000
      for (const [i, [t, a, b]] of slow.levels.entries()) {
        const next = slow.levels[i + 1]?.[0] ?? end
        if (i) rect(x(t), 123, 1, 210, line)
        text(`${a}${b}`, (x(t) + x(next)) / 2, 144, blue, 19, 'center')
      }
      text('D2:D3', 495, 144, blue)
      const lane = (label, y, rows, c) => {
        text(label, 495, y + 6, c, 17)
        rect(x(0), y, x(end) - x(0), 1, line)
        for (const [t] of rows) rect(x(t) - 3, y - 10, 6, 21, c, 3)
      }
      lane('D12  Read', 174, slow.reads, gold)
      lane('D10  Poll', 207, slow.poll, coral)
      lane('D11  ISR', 240, slow.isr, mint)
      rect(493, 265, 558, 1, line)
      text('02  /  1 ms wait', 495, 293, cream, 19, 'left', false)
      text(fast.last, 1051, 293, gold, 19, 'right')
      lane('D10  Poll', 320, fast.poll, coral)
      text('04  /  12 ms wait', 28, 394, gold, 19)
      text('Three clockwise clicks look like one backwards', 251, 394, cream, 23, 'left', false)
      text(alias.last, 1072, 394, mint, 19, 'right')
      // Show one equally spaced column per physical state. Each highlighted
      // column contains exactly one measured read in this recording.
      text('D2:D3', 28, 448, blue, 19)
      text('At D12', 28, 502, gold, 19)
      const step = 74
      let previous
      for (const [i, [t, a, b]] of alias.levels.entries()) {
        const centre = 146 + i * step
        const read = alias.reads.find(([u]) => t <= u && u < (alias.levels[i + 1]?.[0] ?? Infinity))
        rect(centre - 32, 417, 64, 42, read ? '#335457' : ink, 6)
        text(`${a}${b}`, centre, 446, blue, 21, 'center')
        if (!read) continue
        rect(centre, 459, 1, 14, gold)
        if (previous) {
          rect(previous + 29, 494, centre - previous - 58, 1, line)
          text('→', centre - 33, 502, grey, 23, 'right')
        }
        text(read[1], centre, 503, gold, 22, 'center')
        previous = centre
      }
      text(
        'Sampling every third change reverses the apparent direction.',
        28,
        548,
        grey,
        18,
        'left',
        false,
      )
      text('4 changes = 1 click', 1072, 548, cream, 18, 'right')
      return canvas.toDataURL('image/webp', 0.95).split(',')[1]
    },
    { runs, shot: shot.toString('base64') },
  )
  writeFileSync('docs/images/interrupts.webp', Buffer.from(chart, 'base64'))
} finally {
  await browser.close()
}
