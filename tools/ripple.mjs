// Lab 23 handout. Plot two measured cycles at their actual time offsets
// from a D9 rise. Start the production preview and run node tools/ripple.mjs.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(12000)
  await page.goto(new URL('?lab=23', process.argv[2] ?? 'http://127.0.0.1:4197/').href, {
    waitUntil: 'networkidle',
  })
  await page.evaluate(() => document.fonts.ready)
  const runs = []
  for (const closed of [true, false]) {
    if (!closed) {
      await page.getByTitle('Clear cursors').click()
      await page.getByRole('switch', { name: 'S1 toggle on bench' }).click()
    }
    const start = parseFloat(await page.locator('.timer').innerText())
    await page.locator('.run').click()
    await page.waitForFunction(
      (t) => parseFloat(document.querySelector('.timer').textContent) > t + 0.15,
      start,
    )
    await page.locator('.run').click()
    await page.getByTitle('Mark one period').click()
    const download = page.waitForEvent('download')
    await page.getByTitle('Export trace JSON').click()
    const { signals, scope } = JSON.parse(readFileSync(await (await download).path()))
    const [a, b] = scope.cursorPs.map(Number)
    const { mean, peakToPeak, rms } = scope.interval.channels[1]
    assert.ok(Math.abs(mean - 2.51) < 0.0006 && Math.abs(peakToPeak - (closed ? 2.291 : 0.254)) < 0.001)
    const curve = signals
      .filter(({ tPs }) => tPs >= a && tPs <= b)
      .map(({ tPs, values }) => [(tPs - a) / 1e9, values.A1, values.D9])
    assert.equal(curve[0][0], 0)
    assert.equal(curve.at(-1)[0], (b - a) / 1e9)
    runs.push({ curve, mean, peakToPeak, rms })
  }
  const image = await page.evaluate((runs) => {
    const canvas = document.createElement('canvas')
    canvas.width = 2640
    canvas.height = 1080
    const g = canvas.getContext('2d')
    g.scale(2, 2)
    const mint = '#7ae5c1',
      blue = '#69caff',
      gold = '#ffc05e',
      white = '#f7f3ea',
      grey = '#b8caca'
    const text = (s, x, y, color, size = 20, align = 'left', mono = true) => {
      g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `650 ${size}px "Inter Variable"`
      g.fillStyle = color
      g.textAlign = align
      g.fillText(s, x, y)
    }
    const path = (color, width, ...points) => {
      g.beginPath()
      for (const [x, y] of points) g.lineTo(x, y)
      g.strokeStyle = color
      g.lineWidth = width
      g.stroke()
    }
    g.fillStyle = '#192124'
    g.fillRect(0, 0, 1320, 540)
    g.fillStyle = '#222d30'
    g.fillRect(780, 0, 540, 540)
    text('LAB 23', 32, 52, gold)
    text('How smooth is a filtered pulse?', 137, 54, white, 32, 'left', false)
    const X = (ms) => 76 + 319 * ms,
      Y = (volts) => 443 - 61 * volts
    g.fillStyle = '#131b1e'
    g.fillRect(66, 125, 672, 331)
    for (let v = 0; v <= 5; v++) {
      path('#37484c', 1, [66, Y(v)], [738, Y(v)])
      text(`${v} V`, 55, Y(v) + 6, grey, 17, 'right')
    }
    for (let i = 0; i <= 4; i++) {
      const t = i * 0.51
      path('#37484c', 1, [X(t), 125], [X(t), 456])
      text(t.toFixed(2), X(t), 481, grey, 17, 'center')
    }
    text('Time from D9 rising edge (ms)', 402, 517, grey, 18, 'center')
    for (const [x, color, label, curve, column] of [
      [64, gold, 'D9 · S1 open', runs[1].curve, 2],
      [283, blue, 'A1 · S1 closed', runs[0].curve, 1],
      [527, mint, 'A1 · S1 open', runs[1].curve, 1],
    ]) {
      path(color, 4, [x, 93], [x + 28, 93])
      text(label, x + 40, 99, color, 19)
      const steps = []
      for (let j = 1; j < curve.length; j++) {
        steps.push(
          [X(curve[j - 1][0]), Y(curve[j - 1][column])],
          [X(curve[j][0]), Y(curve[j - 1][column])],
        )
      }
      path(color, column === 1 ? 3.5 : 2.5, ...steps)
    }
    text('Switchable RC filter', 815, 54, white, 30, 'left', false)
    text('D9', 812, 181, gold, 23)
    text('A1', 1284, 181, blue, 23, 'right')
    path(grey, 3, [852, 174], [1244, 174])
    for (const [x, label] of [
      [910, '1 kΩ'],
      [1083, '9 kΩ'],
    ]) {
      g.fillStyle = '#273437'
      g.fillRect(x - 38, 160, 76, 28)
      g.strokeRect(x - 38, 160, 76, 28)
      text(label, x, 218, white, 20, 'center')
    }
    path(grey, 3, [994, 174], [994, 111], [1052, 111])
    path(grey, 3, [1114, 111], [1170, 111], [1170, 174])
    path(mint, 3, [1052, 111], [1102, 85])
    text('S1', 1027, 88, mint, 19, 'right')
    path(grey, 3, [1212, 174], [1212, 229])
    for (const y of [229, 241]) path(grey, 3, [1187, y], [1237, y])
    path(grey, 3, [1212, 241], [1212, 273])
    for (const w of [20, 12, 4]) path(grey, 3, [1212 - w, 293 - w], [1212 + w, 293 - w])
    text('1 µF', 1172, 245, white, 20, 'right')
    for (const [x, y] of [
      [994, 174],
      [1170, 174],
      [1212, 174],
      [1052, 111],
      [1114, 111],
    ]) {
      g.beginPath()
      g.arc(x, y, 4.8, 0, 2 * Math.PI)
      g.fillStyle = grey
      g.fill()
    }
    text('A1', 815, 338, grey)
    for (const [i, label] of ['Mean', 'Vpp', 'RMS'].entries())
      text(label, 1011 + 136 * i, 338, grey, 19, 'right')
    path('#435458', 1, [815, 353], [1284, 353])
    for (const [i, { mean, peakToPeak, rms }] of runs.entries()) {
      const y = 388 + 46 * i,
        color = i ? mint : blue
      text(i ? 'Open' : 'Closed', 815, y, color, 21)
      for (const [j, v] of [mean, peakToPeak, rms].entries())
        text(`${v.toFixed(3)} V`, 1011 + 136 * j, y, color, 21, 'right')
    }
    text(
      `${(runs[0].peakToPeak / runs[1].peakToPeak).toFixed(1)}× less ripple at the same mean`,
      815,
      502,
      white,
      25,
      'left',
      false,
    )
    return canvas.toDataURL('image/webp', 0.95).split(',')[1]
  }, runs)
  writeFileSync('docs/images/ripple.webp', Buffer.from(image, 'base64'))
} finally {
  await browser.close()
}
