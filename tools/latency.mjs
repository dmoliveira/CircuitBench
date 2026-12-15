// Render the two lab 21 runs from the actual monitor, bench and scope.
// Start the production preview on port 4197, then node tools/latency.mjs.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const desktop = { width: 1440, height: 900 }
  const context = await browser.newContext({ viewport: desktop, deviceScaleFactor: 2 })
  context.setDefaultTimeout(10000)
  const scopes = []
  let board, frame, page
  for (const delay of [1, 12]) {
    page = await context.newPage()
    const shot = async (clip) => (await page.screenshot({ clip })).toString('base64')
    await page.goto(new URL('?lab=21', process.argv[2] ?? 'http://127.0.0.1:4197/').href, {
      waitUntil: 'networkidle',
    })
    await page.evaluate(() => document.fonts.ready)
    const step = page.getByTitle('Step 1 ms')
    const toggle = page.getByRole('switch', { name: 'S1', exact: true })
    for (let i = 0; i < delay; i++) await step.click()
    await toggle.click()
    await step.click()
    if (delay === 1) {
      await page.getByTitle('Camera view').click()
      await page.getByText('Oblique', { exact: true }).click()
      await page.mouse.move(0, 0)
      await page.locator('.readouts').filter({ hasText: '2.899' }).waitFor()
      const { x, y } = await page.locator('.workspace').boundingBox()
      board = await shot({ x: x + 44, y: y + 60, width: 830, height: 456 })
    }
    await toggle.click()
    await page.locator('.run').click()
    await page.waitForFunction(() =>
      document.querySelector('.terminal pre')?.textContent?.endsWith('DOWN\r\nUP\r\n'),
    )
    await page.locator('.run').click()
    await page.locator('.terminal pre').getByRole('button', { name: 'DOWN' }).click()
    await page.getByTitle('Expand instruments').click()
    await page.setViewportSize({ width: 1024, height: 900 })
    const diagram = page.getByRole('group', { name: 'Reconstructed 8N1 frame for 0x44' })
    await diagram.getByRole('button', { name: /D6 1,/ }).click()
    await page.mouse.move(0, 0)
    if (delay === 1) frame = (await diagram.screenshot()).toString('base64')
    await page.getByTitle('Mark selected byte on scope').click()
    await page.getByTitle('Measure from previous rising edge of D8').click()
    if (delay === 12) await page.getByTitle('Zoom to cursors').click()
    await page.setViewportSize({ width: 456, height: 612 })
    await page.mouse.move(0, 0)
    assert.equal(await page.locator('.toast').count(), 0)
    const cursor = await page.locator('.cursor strong').innerText()
    assert.equal(cursor, delay === 1 ? 'Δt 10.592 ms' : 'Δt 9.00 µs')
    const scale = await page.getByLabel('Time per division').locator('option:checked').innerText()
    const { x, y, width, height } = await page.locator('.screen').boundingBox()
    scopes.push({
      image: await shot({ x: x - 33, y: y - 6, width: width + 39, height: height + 10 }),
      scale,
    })
  }
  const data = await page.evaluate(
    async ({ board, scopes, frame }) => {
      const canvas = document.createElement('canvas')
      const g = canvas.getContext('2d')
      canvas.width = 2100
      canvas.height = 960
      g.scale(1.5, 1.5)
      const photo = async (png, x, y, width, radius = 0) => {
        const image = new Image()
        image.src = `data:image/png;base64,${png}`
        await image.decode()
        const height = (width * image.height) / image.width
        g.save()
        g.beginPath()
        g.roundRect(x, y, width, height, radius)
        g.clip()
        g.drawImage(image, x, y, width, height)
        g.restore()
      }
      function text(label, x, y, colour, size, mono = false) {
        g.fillStyle = colour
        g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `650 ${size}px "Inter Variable"`
        g.fillText(label, x, y)
      }
      const gold = '#ffbd61',
        mint = '#7ae5c1',
        ivory = '#f8f4e6'
      g.fillStyle = getComputedStyle(document.querySelector('.tray')).backgroundColor
      g.fillRect(0, 0, 1400, 640)
      g.fillStyle = '#222c2e'
      g.fillRect(0, 0, 704, 640)
      text('LAB 21', 26, 47, gold, 21, true)
      text('When does the Uno print?', 133, 48, ivory, 30)
      await photo(board, 20, 70, 664, 14)
      text('First byte of DOWN', 26, 478, ivory, 23)
      text('D  =  64 + 4  =  0x44', 398, 478, mint, 21, true)
      await photo(frame, 20, 499, 664, 7)
      text('A   D8 rises', 741, 44, '#61caff', 21, true)
      text('B   Uno writes D', 949, 44, ivory, 21, true)
      text('D2 input', 1260, 44, gold, 20, true)
      for (const [i, { image, scale }] of scopes.entries()) {
        const y = 94 + 280 * i
        text(i ? 'After startup' : 'During startup', 741, y, ivory, 24)
        text(scale, 1260, y, mint, 20, true)
        await photo(image, 728, y + 13, 648)
      }
      return canvas.toDataURL('image/webp', 0.94).split(',')[1]
    },
    { board, scopes, frame },
  )
  writeFileSync('docs/images/latency.webp', Buffer.from(data, 'base64'))
} finally {
  await browser.close()
}
