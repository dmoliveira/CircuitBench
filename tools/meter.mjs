// Compose a side-by-side lab handout from the real bench and three
// consecutive measurements. Requires the production preview on port 4197.
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 })
  page.setDefaultTimeout(10000)
  await page.goto(new URL('?lab=20', process.argv[2] ?? 'http://127.0.0.1:4197/').href, {
    waitUntil: 'networkidle',
  })
  await page.getByTitle('Camera view').click()
  await page.getByText('Breadboard', { exact: true }).click()
  await page.evaluate(() => document.fonts.ready)
  const panels = []
  const shot = async (clip) => (await page.screenshot({ clip })).toString('base64')
  async function measure(label, value) {
    await page.locator('.lcd').filter({ hasText: value }).waitFor()
    await page.mouse.move(0, 0)
    const { x, y, width, height } = await page.locator('.meterFace').boundingBox()
    const image = await shot({ x: x - 12, y: y - 6, width: width + 24, height: height + 18 })
    panels.push({ label, image })
  }
  await measure('Power off  ·  S1 open', '500.00 Ω')
  await page.getByTitle('Step 1 ms').click()
  await measure('Balanced  ·  S1 open', '0.000 V')
  await page.getByRole('switch', { name: 'S1 toggle on bench' }).click()
  await page.getByRole('button', { name: 'Branch current' }).click()
  await measure('Unbalanced  ·  S1 closed', '454.51 µA')
  const box = await page.locator('[data-board=breadboard]').boundingBox()
  const board = await shot({ x: box.x - 20, y: box.y - 10, width: 684, height: 452 })
  const data = await page.evaluate(
    async ({ board, panels }) => {
      const canvas = document.createElement('canvas')
      const g = canvas.getContext('2d')
      canvas.width = 1400 * 1.5
      canvas.height = 556 * 1.5
      g.scale(1.5, 1.5)
      const photo = async (png, ...rect) => {
        const image = new Image()
        image.src = `data:image/png;base64,${png}`
        await image.decode()
        g.drawImage(image, ...rect)
      }
      g.fillStyle = getComputedStyle(document.querySelector('.tray')).backgroundColor
      g.fillRect(0, 0, 1400, 556)
      g.fillStyle = '#222c2e'
      g.fillRect(0, 0, 724, 556)
      g.fillStyle = '#ffbd61'
      g.font = '500 20px "IBM Plex Mono"'
      g.fillText('LAB 20', 30, 51)
      g.fillStyle = '#f8f4e6'
      g.font = '700 29px "Inter Variable"'
      g.fillText('Wheatstone bridge', 137, 51)
      g.save()
      g.beginPath()
      g.roundRect(20, 78, 684, 452, 14)
      g.clip()
      await photo(board, 20, 78, 684, 452)
      g.restore()
      for (const [i, { label, image }] of panels.entries()) {
        const y = 43 + 178 * i
        g.font = '500 19px "IBM Plex Mono"'
        g.fillStyle = '#7ae5c1'
        g.fillText(`0${i + 1}`, 758, y)
        g.font = '650 21px "Inter Variable"'
        g.fillStyle = '#f8f4e6'
        g.fillText(label, 805, y)
        await photo(image, 743, y + 6, 639, 132)
      }
      return canvas.toDataURL('image/webp', 0.93).split(',')[1]
    },
    { board, panels },
  )
  writeFileSync('docs/images/meter.webp', Buffer.from(data, 'base64'))
} finally {
  await browser.close()
}
