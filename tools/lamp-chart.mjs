// Build the Lab 04 plate from the actual Three.js view and meter in each
// run. Check the exported states and callbacks against the reference file.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const { cases } = JSON.parse(readFileSync('evidence/lamp.json', 'utf8'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1560, height: 980 }, deviceScaleFactor: 2 })
  page.setDefaultTimeout(12000)
  await page.goto(new URL('?lab=4#notebook', process.argv[2] ?? 'http://127.0.0.1:4197/').href)
  const cards = []
  for (const [i, ref] of cases.entries()) {
    if (i) await page.getByTitle('Lab notebook').click()
    await page.getByRole('button', { name: `Replay ${ref.name}`, exact: true }).click()
    await page.locator('.power', { hasText: 'Paused' }).waitFor()
    const file = page.waitForEvent('download')
    await page.getByTitle('Export trace JSON').click()
    const trace = JSON.parse(readFileSync(await (await file).path(), 'utf8'))
    assert.equal(Number(trace.endPs) / 62500, ref.end)
    assert.deepEqual(
      trace.serial.map(({ cycle, byte }) => [cycle, byte]),
      ref.avr8js.uart,
    )
    const [a, k] = ref.leads
    const states = trace.signals.slice(-3).map(({ tPs, values: v }) => ({
      cycle: Number(tPs) / 62500,
      bench: { D2: v.D2, SW1: v.SW1, D8: v.D8, R1: v.R1, LED1: v.LED1, anode: v[a], cathode: v[k] },
    }))
    assert.deepEqual(
      states,
      ref.states.map(({ cycle, bench }) => ({ cycle, bench })),
    )
    const ticks = states[2].cycle - states[1].cycle
    assert.equal(ticks, 158)
    const v = states[2].bench
    await page.getByRole('button', { name: `Probe ${a} − ${k}` }).click()
    await page.getByText('265%', { exact: true }).waitFor()
    const reading = await page.locator('.lcd').innerText()
    assert.equal(reading, v.cathode == null ? 'Floating' : `${(v.anode - v.cathode).toFixed(3)} V`)
    await page.mouse.move(10, 20)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    assert.equal(await page.locator('.fallback').count(), 0)
    const box = await page.locator('[data-id="LED1"]').boundingBox()
    const shot = await page.screenshot({
      clip: {
        x: Math.round(box.x + box.width / 2) - 264,
        y: Math.round(box.y + box.height / 2) - 164,
        width: 418,
        height: 292,
      },
    })
    const mA = (n) => `${(Math.abs(n) * 1000).toFixed(3)} mA`
    cards.push({
      name: ref.name,
      reading,
      shot: shot.toString('base64'),
      ticks,
      led: mA(v.LED1),
      r: mA(v.R1),
      d8: `${v.D8.toFixed(3)} V`,
    })
    console.log(ref.name, reading, mA(v.LED1), mA(v.R1))
  }
  const url = await page.evaluate(async (cards) => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = 2240
    canvas.height = 1152
    const g = canvas.getContext('2d')
    g.scale(2, 2)
    const ink = '#101d20',
      gold = '#ffc271',
      white = '#fff6e6',
      mint = '#93efce',
      grey = '#bfd0d0'
    function box(x, y, w, h, c, r = 0) {
      g.fillStyle = c
      g.beginPath()
      g.roundRect(x, y, w, h, r)
      g.fill()
    }
    function text(s, x, y, colour = white, size = 18, align = 'left', mono = true) {
      g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `670 ${size}px "Inter Variable"`
      g.fillStyle = colour
      g.textAlign = align
      g.fillText(s, x, y)
    }
    box(0, 0, 1120, 576, '#1c2b2e')
    text('LAB 04', 28, 44, gold, 20)
    text('One press, four current paths', 134, 46, white, 31, 'left', false)
    text('UNO   /   BUTTONLAMP', 1092, 44, mint, 17, 'right')
    text(
      `D2 falls at 100 ms. D8 rises ${cards[0].ticks} ticks later in every run.`,
      28,
      82,
      grey,
      18,
      'left',
      false,
    )
    text('ANODE − CATHODE', 1092, 82, grey, 16, 'right')
    for (const [i, card] of cards.entries()) {
      const x = 28 + i * 269
      const image = new Image()
      image.src = 'data:image/png;base64,' + card.shot
      await image.decode()
      box(x, 104, 257, 444, ink, 12)
      text(card.name, x + 16, 134, gold, 18)
      g.drawImage(image, x, 149, 257, 180)
      box(x + 12, 341, 233, 52, '#cddabb', 7)
      text(card.reading, x + 232, 377, '#203531', 29, 'right')
      for (const [j, [label, value]] of [
        ['D8', card.d8],
        ['R1', card.r],
        ['LED1', card.led],
      ].entries()) {
        text(label, x + 17, 423 + 30 * j, grey, 17)
        text(value, x + 240, 423 + 30 * j, white, 18, 'right')
      }
      box(x + 16, 498, 225, 1, '#435657')
      text(
        ['Forward current', 'Reverse bias', 'Open return', 'Same strip'][i],
        x + 16,
        530,
        i ? '#ffac95' : mint,
        19,
        'left',
        false,
      )
    }
    return canvas.toDataURL('image/webp', 0.95).split(',')[1]
  }, cards)
  writeFileSync('docs/images/lamp.webp', Buffer.from(url, 'base64'))
} finally {
  await browser.close()
}
