// Capture the three Lab 16 measurements offline. Save the actual scope files
// for the Python worksheet and build the illustration from those same runs.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const site = process.argv[2] ?? 'http://127.0.0.1:4197/'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(20000)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const power = (hasText) => page.locator('.power', { hasText }).waitFor()
  await page.goto(new URL('?lab=1', site).href)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.locator('[data-graphics="3d"]').waitFor()
  mkdirSync('build/boards', { recursive: true })
  const readings = []
  for (const [name, ohms] of [
    ['uno-lamp', 1000],
    ['c3-lamp', 1000],
    ['c3-470', 470],
  ]) {
    const uno = name === 'uno-lamp'
    const [input, output, supply] = uno ? ['D2', 'D8', 5] : ['IO5', 'IO4', 3.3]
    if (name === 'c3-lamp') {
      await button('Compare boards').click()
      assert.ok(await page.getByLabel(/Use my Uno press/).isChecked())
      await button('Load C3 teaching model').click()
      await page.getByRole('group', { name: 'Uno reference' }).getByText('Measured').waitFor()
    }
    if (ohms === 470) {
      await page.getByTitle('Reset and power off').click()
      await power('Power off')
      await button('Set R1 to 470 Ω').click()
    }
    await button('Run').click()
    await power('Running')
    await page.keyboard.down('Space')
    const expected = (supply - 2) / (ohms + 25 + 10)
    const mA = `${(1000 * expected).toFixed(3)} mA`
    await page.locator('.lampHold', { hasText: mA }).waitFor()
    await page.mouse.move(12, 10)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    const box = await page.getByTestId('bench').boundingBox()
    const shot = await page.screenshot({
      clip: { x: box.x + 12, y: box.y + 62, width: 880, height: 440 },
    })
    await page.keyboard.up('Space')
    await page.locator('.lampHold', { hasText: '0.000 mA' }).waitFor()
    await button('Pause').click()
    await power('Paused')
    const file = page.waitForEvent('download')
    await page.getByTitle('Export trace JSON').click()
    const bytes = readFileSync(await (await file).path())
    const trace = JSON.parse(bytes)
    assert.equal(trace.board, uno ? 'uno' : 'c3')
    assert.equal(trace.signalGap, false)
    const held = trace.signals.filter(({ bits }) => bits[input] === 0 && bits[output] === 1)
    assert.ok(held.length)
    const v = held.at(-1).values
    const amps = v.LED1
    const resistor = v.b6 - v.b12
    const led = v.d12 - v.d14
    assert.ok(Math.abs(amps - expected) < 1e-12)
    assert.ok(Math.abs(amps - v.R1) < 1e-12)
    assert.ok(Math.abs(v[output] - led - resistor) < 1e-9)
    assert.ok(Math.abs(resistor / amps - ohms) < 1e-6)
    assert.equal(trace.signals.at(-1).values.LED1, 0)
    if (!uno) {
      const column = await page.getByRole('group', { name: 'C3 press' }).innerText()
      assert.ok(column.includes(mA) && column.includes(`IO4 ${v.IO4.toFixed(3)} V`))
    }
    writeFileSync(`build/boards/${name}.json`, bytes)
    console.log(name, trace.engine, mA, `${output} ${v[output].toFixed(6)} V`, bytes.length, 'bytes')
    readings.push({
      ohms,
      output,
      supply,
      pin: v[output],
      resistor,
      led,
      amps,
      shot: shot.toString('base64'),
    })
  }

  const image = await page.evaluate(async (cards) => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = 2240
    canvas.height = 1184
    const g = canvas.getContext('2d')
    g.scale(2, 2)
    const gold = '#ffc271',
      mint = '#93efce',
      white = '#fff6e6',
      grey = '#bfd0d0'
    const box = (x, y, w, h, colour, r = 0) => {
      g.fillStyle = colour
      g.beginPath()
      g.roundRect(x, y, w, h, r)
      g.fill()
    }
    const text = (s, x, y, size, colour, align = 'left', mono = false) => {
      g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `660 ${size}px "Inter Variable"`
      g.fillStyle = colour
      g.textAlign = align
      g.fillText(s, x, y)
    }
    box(0, 0, 1120, 592, '#1c2b2e')
    text('LAB 16', 27, 44, 20, gold, 'left', true)
    text('What changes at 3.3 volts?', 132, 46, 32, white)
    text('SIMULATION   /   SW1 HELD', 1092, 44, 17, mint, 'right', true)
    const volts = (n) => `${n.toFixed(3)} V`
    for (const [i, c] of cards.entries()) {
      const x = 26 + i * 360
      const accent = i ? mint : gold
      const shot = new Image()
      shot.src = 'data:image/png;base64,' + c.shot
      await shot.decode()
      box(x, 74, 348, 446, '#101d20', 12)
      text(i ? 'C3 · Teaching' : 'Uno · AVR8js', x + 16, 107, 20, white)
      text(`${c.supply} V`, x + 332, 107, 20, accent, 'right', true)
      g.drawImage(shot, x, 123, 348, 174)
      text(`R1 · ${c.ohms === 470 ? '470 Ω' : '1 kΩ'}`, x + 16, 335, 18, grey)
      text(`${(c.amps * 1000).toFixed(3)} mA`, x + 332, 336, 27, accent, 'right', true)
      // Common linear scale: 0–3 mA.
      box(x + 16, 353, 316, 10, '#354649', 5)
      box(x + 16, 353, (316 * c.amps) / 0.003, 10, accent, 5)
      for (const [j, [label, value]] of [
        [`${c.output} under load`, c.pin],
        ['Across R1', c.resistor],
        ['Across LED1', c.led],
      ].entries()) {
        text(label, x + 16, 403 + j * 39, 18, grey)
        text(volts(value), x + 332, 403 + j * 39, 19, white, 'right', true)
      }
    }
    text('LED current  ·  0 to 3 mA', 27, 562, 18, mint)
    text(
      'Model:  2 V knee  +  10 Ω LED slope  +  25 Ω output resistance',
      1092,
      562,
      17,
      grey,
      'right',
      true,
    )
    return canvas.toDataURL('image/webp', 0.94).split(',')[1]
  }, readings)
  writeFileSync('docs/images/boards.webp', Buffer.from(image, 'base64'))
} finally {
  await browser.close()
}
