// Lab 22 handout. Both curves come from scope exports of the running sketch.
// Start the production preview and run node tools/acquisition.mjs.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 810 }, deviceScaleFactor: 2 })
  page.setDefaultTimeout(12000)
  await page.goto(new URL('?lab=22', process.argv[2] ?? 'http://127.0.0.1:4197/').href, {
    waitUntil: 'networkidle',
  })
  await page.evaluate(() => document.fonts.ready)
  const runs = []
  for (const uf of [1, 2]) {
    if (uf === 2) {
      await page.getByRole('button', { name: 'Schematic' }).click()
      await page.locator('.schematic').getByText('C1 · 1 µF').click()
      const field = page.getByLabel(/Capacitance/)
      await field.fill('2')
      await field.press('Enter')
      await page.getByTitle('Hide inspector').click()
      await page.getByTitle('Reset and power off').click()
      await page.locator('.adcIdle').waitFor()
      await page.getByRole('button', { name: 'Bench', exact: true }).click()
    }
    await page.getByTitle('Step 1 ms').click()
    await page.locator('.adcWord').waitFor()
    await page.mouse.move(0, 0)
    const word = (await page.locator('.adcWord').screenshot()).toString('base64')
    const event = page.waitForEvent('download')
    await page.getByTitle('Export trace JSON').click()
    const { signals, adc, clockHz } = JSON.parse(readFileSync(await (await event).path()))
    const [sample] = adc
    const curve = signals.map(({ tPs, values }) => [Number(tPs) / 1e6, values.A0])
    const hold = (sample.cycle * 1e6) / clockHz
    const ready = (sample.ready * 1e6) / clockHz
    assert.equal(curve.find(([t]) => t === hold)[1], sample.voltage)
    assert.equal(curve.at(-1)[0], 1000)
    assert.equal(sample.code, uf === 1 ? 187 : 98)
    runs.push({ uf, word, curve, hold, ready, code: sample.code, voltage: sample.voltage })
  }
  assert.equal(runs[0].hold, runs[1].hold)
  assert.equal(runs[0].ready, runs[1].ready)
  const data = await page.evaluate(async (runs) => {
    const canvas = document.createElement('canvas')
    canvas.width = 2640
    canvas.height = 1100
    const g = canvas.getContext('2d')
    g.scale(2, 2)
    const mint = '#7ae5c1',
      gold = '#ffbf61',
      ivory = '#f7f2e3',
      grey = '#bbcbcc'
    const text = (label, x, y, colour, size, mono = false, align = 'left') => {
      g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `650 ${size}px "Inter Variable"`
      g.fillStyle = colour
      g.textAlign = align
      g.fillText(label, x, y)
    }
    const line = (a, b, c, d, colour, width = 1) => {
      g.beginPath()
      g.moveTo(a, b)
      g.lineTo(c, d)
      g.strokeStyle = colour
      g.lineWidth = width
      g.stroke()
    }
    g.fillStyle = '#192124'
    g.fillRect(0, 0, 1320, 550)
    g.fillStyle = '#222d30'
    g.fillRect(767, 0, 553, 550)
    text('LAB 22', 32, 53, gold, 20, true)
    text('Which voltage did the Uno hold?', 135, 55, ivory, 32)
    text('R1 = 1 kΩ   ·   5 V step   ·   A0', 34, 98, grey, 20, true)
    const X = (us) => 80 + 0.638 * us,
      Y = (v) => 470 - 86 * v
    const { hold, ready } = runs[0]
    g.fillStyle = '#141c1f'
    g.fillRect(X(0), Y(4), 638, 344)
    for (let i = 0; i <= 4; i++) {
      line(X(0), Y(i), X(1000), Y(i), '#364449')
      line(X(i * 250), Y(0), X(i * 250), Y(4), '#364449')
      text(`${i} V`, X(0) - 10, Y(i) + 6, grey, 17, true, 'right')
      text(`${i * 250}`, X(i * 250), Y(0) + 29, grey, 17, true, 'center')
    }
    text('Time (µs)', 400, 533, grey, 17, true, 'center')
    g.fillStyle = '#ffffff0d'
    g.fillRect(X(hold), Y(4), X(ready) - X(hold), 344)
    for (const t of [hold, ready]) {
      g.setLineDash([5, 6])
      line(X(t), Y(4), X(t), Y(0), grey, 1.5)
      g.setLineDash([])
    }
    text('Hold', X(hold) - 10, 157, ivory, 18, false, 'right')
    text('Ready', X(ready) + 10, 157, ivory, 18)
    text('10-bit ADC', 800, 54, ivory, 30)
    text(`${hold} µs`, 1287, 53, gold, 24, true, 'right')
    for (const [index, run] of runs.entries()) {
      const colour = index ? mint : gold
      const { curve, word, uf, code, voltage } = run
      g.strokeStyle = colour
      g.lineWidth = 3
      g.beginPath()
      for (let i = 1; i < curve.length; i++) {
        const [t, v] = curve[i]
        const [pt, pv] = curve[i - 1]
        g.moveTo(X(pt), Y(pv))
        g.lineTo(X(t), Y(pv))
        g.lineTo(X(t), Y(v))
      }
      g.stroke()
      g.beginPath()
      g.arc(X(hold), Y(voltage), 7, 0, 2 * Math.PI)
      g.fillStyle = colour
      g.fill()
      text(`${uf} µF`, X(1000) - 10, Y(curve.at(-1)[1]) - 14, colour, 19, true, 'right')
      const top = 105 + index * 218
      text(`C1 = ${uf} µF`, 800, top, colour, 23, true)
      text(`Code ${code}`, 1287, top, ivory, 22, false, 'right')
      const img = new Image()
      img.src = 'data:image/png;base64,' + word
      await img.decode()
      g.drawImage(img, 800, top + 15, 487, (487 * img.height) / img.width)
    }
    return canvas.toDataURL('image/webp', 0.94).split(',')[1]
  }, runs)
  writeFileSync('docs/images/acquisition.webp', Buffer.from(data, 'base64'))
} finally {
  await browser.close()
}
