// Record a real pointer gesture against the production bench for the README.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(7500)
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:4197/', { waitUntil: 'networkidle' })
  await page.getByTitle('Camera view').click()
  await page.getByText('Breadboard', { exact: true }).click()
  // Browser screenshots omit the OS cursor. Mark its real position with a ring.
  await page.evaluate(() => {
    const ring = document.createElement('div')
    ring.style.cssText =
      'position:fixed;z-index:100;pointer-events:none;border-radius:50%;width:29px;height:29px;border:2px solid #ffb639;box-shadow:0 0 0 1px #291e0d8c;transform:translate(-50%,-50%)'
    document.body.append(ring)
    for (const event of ['pointermove', 'pointerdown', 'pointerup'])
      window.addEventListener(event, (e) => {
        ring.style.left = `${e.clientX}px`
        ring.style.top = `${e.clientY}px`
        ring.style.background = e.buttons ? '#ffb63954' : 'none'
      })
  })
  const box = await page.locator('[data-board=breadboard]').boundingBox()
  const clip = { x: Math.round(box.x) - 19, y: Math.round(box.y) - 10, width: 684, height: 442 }
  const path = 'build/movement'
  mkdirSync(path, { recursive: true })
  const options = ['-loop', '0', '-lossy', '-q', '84', '-m', '4']
  let index = 0
  const capture = async (duration = 80) => {
    const file = `${path}/${index++}.png`
    await page.screenshot({ clip, path: file })
    options.push('-d', String(duration), file)
  }
  const centre = async (selector) => {
    const rect = await page.locator(selector).boundingBox()
    return [rect.x + rect.width / 2, rect.y + rect.height / 2]
  }
  const sw = 'circle[data-id=SW1]'
  const [x, y] = await centre(sw)
  const [plug] = await centre('circle[data-id=W3][data-end="1"]')
  const [ground] = await centre('circle[data-id=W4][data-end="1"]')
  await page.mouse.move(x, y)
  await capture(750)
  await page.mouse.down()
  for (let i = 1; i <= 20; i++) {
    const t = i / 20
    await page.mouse.move(x - 2 * (ground - plug) * t, y - 4 * Math.sin(t * Math.PI))
    await page.locator('.carried').waitFor()
    await capture(i === 6 ? 850 : 70)
    if (i === 6) {
      await page.keyboard.down('Shift')
      await page
        .locator('.carried')
        .getByText(/Moving W3, W4/)
        .waitFor()
      await capture(650)
    }
  }
  await capture(450)
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await page.locator('.run').click()
  await page.locator('.readouts').getByText('5.00', { exact: false }).waitFor()
  await page.mouse.move(...(await centre(sw)))
  await capture(550)
  await page.mouse.down()
  await page.locator('.readouts').getByText('2.899', { exact: false }).waitFor()
  await capture(1450)
  await page.mouse.up()
  await page.locator('.readouts').getByText('0.000 mA', { exact: true }).waitFor()
  await capture(650)
  execFileSync('img2webp', [...options, '-o', 'docs/images/move.webp'], { timeout: 45000 })
} finally {
  await browser.close()
}
