// Compare the same command before and after removing only the g jumper.
// Both panels are WebGL captures. Values come from the downloaded signals.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

const refs = readFileSync('evidence/display.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 1600, height: 1080 }, deviceScaleFactor: 2 })
  p.setDefaultTimeout(12500)
  await p.goto(new URL('?lab=26', process.argv[2] ?? 'http://127.0.0.1:4197/').href, {
    waitUntil: 'networkidle',
  })
  await p.getByTitle('Camera view').click()
  await p.getByRole('button', { name: 'Breadboard', exact: true }).click()
  await p.locator('.run').click()
  await p.locator('.terminal pre', { hasText: 'CC 8 mask 7F' }).waitFor()
  await p.locator('.run').click()
  await p.locator('.power', { hasText: 'Paused' }).waitFor()
  assert.equal(await p.locator('.fallback').count(), 0)
  const panels = []
  for (const plugged of [true, false]) {
    if (!plugged) {
      await p.getByRole('button', { name: /Inspect W7/ }).click()
      await p.getByRole('button', { name: 'Disconnect wire' }).click()
      await p.locator('.displayFace', { hasText: 'Measured 0' }).waitFor()
    }
    const command = (await p.locator('.terminal pre').innerText()).trim()
    assert.equal(command, 'CC 8 mask 7F')
    const download = p.waitForEvent('download')
    await p.getByTitle('Export trace JSON').click()
    const trace = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
    const values = trace.signals.at(-1).values
    const ref = refs.find((r) => r.serial === command && !r.ca && r.W7 === plugged && r.R7 === 1000)
    const total = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'].reduce(
      (sum, k) => sum + values['DIS1' + k],
      0,
    )
    assert.ok(Math.abs(total - ref.spiceI.reduce((a, b) => a + b)) < 1e-12)
    assert.ok(Math.abs(values.DIS1G - ref.spiceI[6]) < 1e-12)
    assert.ok(Math.abs(values.D5 - ref.spiceV[6]) < 1e-9)
    await p.mouse.move(4, 12)
    const box = await p.locator('rect[data-id=DIS1]').boundingBox()
    const clip = {
      x: Math.round(box.x + box.width / 2) - 226,
      y: Math.round(box.y + box.height / 2) - 142,
      width: 452,
      height: 284,
    }
    const shot = await p.screenshot({ clip })
    panels.push({
      shot: shot.toString('base64'),
      command,
      plugged,
      g: values.DIS1G,
      d5: values.D5,
      total,
    })
  }
  const result = await p.evaluate(async (panels) => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = 1984
    canvas.height = 1076
    const g = canvas.getContext('2d')
    g.scale(2, 2)
    const cream = '#fbf3dd',
      gold = '#ffbd5d',
      mint = '#85e4bf',
      red = '#ff9d85',
      grey = '#c7d2d3'
    function text(value, x, y, col = cream, size = 19, mono = true, align = 'left') {
      g.fillStyle = col
      g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `660 ${size}px "Inter Variable"`
      g.textAlign = align
      g.fillText(value, x, y)
    }
    g.fillStyle = '#1d292c'
    g.fillRect(0, 0, 992, 538)
    text('LAB 26', 31, 46, gold, 19)
    text('Same command, different digit', 139, 48, cream, 28, false)
    text(`Serial: ${panels[0].command}`, 960, 46, grey, 18, true, 'right')
    for (const [i, p] of panels.entries()) {
      const pic = new Image()
      pic.src = `data:image/png;base64,${p.shot}`
      await pic.decode()
      const x = 32 + i * 476
      g.save()
      g.beginPath()
      g.roundRect(x, 74, 452, 284, 9)
      g.clip()
      g.drawImage(pic, x, 74, 452, 284)
      g.restore()
      const tint = p.plugged ? mint : red
      text(p.plugged ? 'W7 connected' : 'W7 removed', x, 399, tint, 22, false)
      text(`D5  ${p.d5.toFixed(3)} V`, x + 452, 398, grey, 18, true, 'right')
      text(`Bar g   ${(p.g * 1000).toFixed(3)} mA`, x, 438, cream, 19)
      text(`Total  ${(p.total * 1000).toFixed(3)} mA`, x + 452, 438, cream, 19, true, 'right')
    }
    g.fillStyle = '#435354'
    g.fillRect(32, 465, 928, 1)
    text('The Uno still drives D5 high. Can current reach the middle LED?', 32, 510, gold, 23, false)
    return canvas.toDataURL('image/webp', 0.95).split(',')[1]
  }, panels)
  writeFileSync('docs/images/display.webp', Buffer.from(result, 'base64'))
} finally {
  await browser.close()
}
